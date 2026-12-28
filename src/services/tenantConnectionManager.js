import { PrismaClient as TenantPrismaClient } from '../generated/tenant-client/index.js';
import env from '../config/env.js';

const DRAIN_FORCE_MS = 30 * 1000;

class TenantConnectionManager {
  constructor(maxClients = env.TENANT_POOL_MAX_CLIENTS || 10) {
    this.maxClients = maxClients;
    /** @type {Map<string, { dbName: string, client: TenantPrismaClient, lastAccessed: number, inUseCount: number, disposing: boolean }>} */
    this.pool = new Map();
    /** @type {Set<{ dbName: string, client: TenantPrismaClient, lastAccessed: number, inUseCount: number, disposing: boolean, drainTimer?: any }>} */
    this.drainingEntries = new Set();
    /** @type {WeakMap<object, { dbName: string, client: TenantPrismaClient, lastAccessed: number, inUseCount: number, disposing: boolean, drainTimer?: any }>} */
    this.clientToEntry = new WeakMap();
    /** @type {Map<string, Promise<TenantPrismaClient>>} */
    this.pendingConnections = new Map();
  }

  /**
   * Construye la URL de conexión a la base de datos del tenant en runtime,
   * preservando parámetros de Unix Socket (/cloudsql/...) y SSL de DATABASE_URL.
   * @param {object} company - Datos de la empresa (dbName, dbHost, dbPort).
   * @returns {string} Connection string para MySQL.
   */
  buildConnectionString(company) {
    const dbName = company.dbName;
    const connLimit = env.TENANT_DB_CONNECTION_LIMIT || 5;

    try {
      const baseUrl = new URL(env.DATABASE_URL);
      const hasSocket = baseUrl.searchParams.has('socket');

      baseUrl.username = env.TENANT_DB_USER || decodeURIComponent(baseUrl.username);
      baseUrl.password = env.TENANT_DB_PASSWORD !== undefined
        ? env.TENANT_DB_PASSWORD
        : decodeURIComponent(baseUrl.password);
      baseUrl.pathname = `/${dbName}`;

      if (!hasSocket) {
        const host = env.TENANT_DB_HOST || company.dbHost || baseUrl.hostname || 'localhost';
        const port = env.TENANT_DB_PORT || company.dbPort || (baseUrl.port ? Number(baseUrl.port) : 3306);
        baseUrl.hostname = host;
        baseUrl.port = String(port);
      } else if (env.TENANT_DB_HOST) {
        baseUrl.hostname = env.TENANT_DB_HOST;
      }

      baseUrl.searchParams.set('connection_limit', String(connLimit));
      baseUrl.searchParams.set('pool_timeout', '15');
      return baseUrl.toString();
    } catch {
      const user = encodeURIComponent(env.TENANT_DB_USER);
      const password = encodeURIComponent(env.TENANT_DB_PASSWORD);
      const host = env.TENANT_DB_HOST || company.dbHost || 'localhost';
      const port = env.TENANT_DB_PORT || company.dbPort || 3306;
      return `mysql://${user}:${password}@${host}:${port}/${dbName}?connection_limit=${connLimit}&pool_timeout=15`;
    }
  }

  /**
   * Obtiene o inicializa una instancia de PrismaClient para la empresa solicitada.
   * Propaga el error compartido si pendingConnections falla (sin recursión).
   * @param {object} company - Registro de la empresa desde CompanyRegistry.
   * @returns {Promise<TenantPrismaClient>} Instancia de PrismaClient para el tenant.
   */
  async getTenantClient(company) {
    const { dbName } = company;

    // 1. Si ya existe en el pool activo, refrescar timestamp, incrementar uso y retornar
    if (this.pool.has(dbName)) {
      const entry = this.pool.get(dbName);
      if (!entry.disposing) {
        entry.lastAccessed = Date.now();
        entry.inUseCount++;
        return entry.client;
      }
      // Si por alguna razón quedó marcado como disposing, aislarlo del mapa activo
      this.pool.delete(dbName);
      this.drainingEntries.add(entry);
    }

    // 2. Si ya hay una inicialización en curso, esperar la misma promesa y propagar su error si falla
    if (this.pendingConnections.has(dbName)) {
      const client = await this.pendingConnections.get(dbName);
      const entry = this.clientToEntry.get(client);
      if (entry && !entry.disposing && this.pool.get(dbName) === entry) {
        entry.lastAccessed = Date.now();
        entry.inUseCount++;
        return entry.client;
      }
      const busyError = new Error('La conexión del tenant fue desalojada durante la inicialización. Reintente.');
      busyError.status = 503;
      throw busyError;
    }

    // 3. Crear promesa atómica de inicialización
    const connectionPromise = (async () => {
      if (this.pool.size + this.pendingConnections.size >= this.maxClients) {
        const evicted = await this.evictOldestIdle();
        if (!evicted && this.pool.size + this.pendingConnections.size >= this.maxClients) {
          const busyError = new Error(
            'Capacidad máxima de conexiones multi-empresa alcanzada temporalmente. Reintente en unos segundos.'
          );
          busyError.status = 503;
          throw busyError;
        }
      }

      const connectionUrl = this.buildConnectionString(company);
      const client = new TenantPrismaClient({
        datasources: {
          db: {
            url: connectionUrl,
          },
        },
        log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
      });

      try {
        await client.$connect();
      } catch (connErr) {
        await client.$disconnect().catch(() => {});
        throw connErr;
      }

      const entry = {
        dbName,
        client,
        lastAccessed: Date.now(),
        inUseCount: 1,
        disposing: false,
      };
      this.pool.set(dbName, entry);
      this.clientToEntry.set(client, entry);

      return client;
    })();

    this.pendingConnections.set(dbName, connectionPromise);

    try {
      return await connectionPromise;
    } finally {
      if (this.pendingConnections.get(dbName) === connectionPromise) {
        this.pendingConnections.delete(dbName);
      }
    }
  }

  /**
   * Libera una referencia de uso del cliente tenant cuando termina una petición HTTP.
   * Prioriza el mapa exacto por instancia (WeakMap) para nunca corromper inUseCount tras evicción.
   * @param {string|object} dbNameOrCompany - Nombre de la base de datos o metadata de la empresa.
   * @param {TenantPrismaClient|null} client - Instancia exacta del cliente (recomendado).
   */
  releaseClient(dbNameOrCompany, client = null) {
    const dbName = typeof dbNameOrCompany === 'string' ? dbNameOrCompany : dbNameOrCompany?.dbName;
    const entry = (client && this.clientToEntry.get(client)) || (dbName ? this.pool.get(dbName) : null);
    if (!entry) return;

    entry.inUseCount = Math.max(0, entry.inUseCount - 1);
    entry.lastAccessed = Date.now();

    if (entry.disposing && entry.inUseCount === 0) {
      if (entry.drainTimer) {
        clearTimeout(entry.drainTimer);
        entry.drainTimer = null;
      }
      this.drainingEntries.delete(entry);
      if (this.pool.get(entry.dbName) === entry) {
        this.pool.delete(entry.dbName);
      }
      entry.client.$disconnect().catch((err) => {
        console.error(`Error al desconectar cliente tenant diferido para ${entry.dbName}:`, err);
      });
    }
  }

  /**
   * Ejecuta una operación puntual contra el cliente Prisma del tenant y garantiza
   * la liberación exacta de la referencia en el pool al finalizar (incluso ante errores).
   */
  async withTenantClient(company, fn) {
    const client = await this.getTenantClient(company);
    try {
      return await fn(client);
    } finally {
      this.releaseClient(company, client);
    }
  }

  /**
   * Desconecta y remueve un cliente tenant específico del pool (ej. al eliminar empresa).
   * Si tiene consultas en vuelo, lo traslada inmediatamente a drainingEntries sin bloquear
   * nuevas entradas limpias en this.pool.
   */
  async disposeClient(dbNameOrCompany) {
    const dbName = typeof dbNameOrCompany === 'string' ? dbNameOrCompany : dbNameOrCompany?.dbName;
    if (!dbName) return;

    const pending = this.pendingConnections.get(dbName);
    if (pending) {
      await pending.catch(() => null);
    }
    const entry = this.pool.get(dbName);
    if (!entry) return;

    this.pool.delete(dbName);
    entry.disposing = true;

    if (entry.inUseCount > 0) {
      this.drainingEntries.add(entry);
      entry.drainTimer = setTimeout(() => {
        if (this.drainingEntries.delete(entry)) {
          entry.client.$disconnect().catch((err) => {
            console.error(`Error al forzar desconexión drenada de ${dbName}:`, err);
          });
        }
      }, DRAIN_FORCE_MS);
      entry.drainTimer.unref?.();
      return;
    }

    try {
      await entry.client.$disconnect();
    } catch (err) {
      console.error(`Error al desconectar cliente tenant para ${dbName}:`, err);
    }
  }

  /**
   * Desaloja únicamente el cliente tenant más antiguo que esté INACTIVO (inUseCount === 0).
   */
  async evictOldestIdle() {
    let oldestKey = null;
    let oldestTime = Infinity;

    for (const [key, value] of this.pool.entries()) {
      if (!value.disposing && value.inUseCount === 0 && value.lastAccessed < oldestTime) {
        oldestTime = value.lastAccessed;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      const entry = this.pool.get(oldestKey);
      this.pool.delete(oldestKey);
      entry.disposing = true;
      try {
        await entry.client.$disconnect();
      } catch (err) {
        console.error(`Error al desconectar cliente tenant inactivo para ${oldestKey}:`, err);
      }
      return true;
    }
    return false;
  }

  /**
   * Desconecta todas las conexiones pendientes, activas y en drenaje (para graceful shutdown).
   */
  async disconnectAll() {
    const pendingList = [...this.pendingConnections.values()];
    if (pendingList.length > 0) {
      await Promise.allSettled(pendingList);
    }

    const toDisconnect = [...this.pool.values(), ...this.drainingEntries.values()];
    this.pool.clear();
    this.drainingEntries.clear();
    this.pendingConnections.clear();

    await Promise.allSettled(
      toDisconnect.map(async (entry) => {
        if (entry.drainTimer) {
          clearTimeout(entry.drainTimer);
          entry.drainTimer = null;
        }
        try {
          await entry.client.$disconnect();
        } catch (err) {
          console.error(`Error cerrando conexión de tenant ${entry.dbName}:`, err);
        }
      })
    );
  }
}

const tenantConnectionManager = new TenantConnectionManager();
export default tenantConnectionManager;
