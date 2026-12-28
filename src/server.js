import app from './app.js';
import env from './config/env.js';
import prisma from './config/prisma.js';
import tenantConnectionManager from './services/tenantConnectionManager.js';
import { getManualStatus } from './routes/manual.routes.js';

async function bootstrap() {
  try {
    // 1. Probar conectividad con la base MASTER
    await prisma.$connect();
    console.log('✅ Conexión establecida exitosamente con la base MASTER');

    // 2. Levantar el servidor HTTP
    const server = app.listen(env.PORT, () => {
      console.log(`🚀 Servidor ejecutándose en http://localhost:${env.PORT}`);
      console.log(`📡 Endpoints disponibles bajo http://localhost:${env.PORT}/api/v1`);
      const manualStatus = getManualStatus();
      if (manualStatus.externalUrl) {
        console.log(`📘 Manual de Usuario redirigido a ${manualStatus.externalUrl}`);
      } else if (manualStatus.exists) {
        console.log(`📘 Manual de Usuario disponible en http://localhost:${env.PORT}/manual/`);
      } else {
        console.warn('⚠️  Manual de Usuario aún no compilado (.vitepress/dist inexistente). Ejecutá: npm run docs:build');
      }
      console.log(`🌍 Entorno: ${env.NODE_ENV}`);
    });

    // Timeouts HTTP compatibles con Load Balancer / Cloud Run (idle timeout = 60s)
    server.keepAliveTimeout = 65_000;
    server.headersTimeout = 66_000;

    // 3. Graceful shutdown idempotente con cierre de keep-alive y timeout
    let isShuttingDown = false;
    const shutdown = async (signal, exitCode = 0) => {
      if (isShuttingDown) return;
      isShuttingDown = true;
      console.log(`\n🛑 Recibida señal ${signal}. Cerrando servidor limpiamente...`);

      const forceTimer = setTimeout(() => {
        console.error('⏱️ Timeout durante el cierre. Forzando terminación de conexiones...');
        server.closeAllConnections?.();
        process.exit(1);
      }, 10000);
      forceTimer.unref();

      server.closeIdleConnections?.();
      server.close(async () => {
        try {
          await tenantConnectionManager.disconnectAll();
          await prisma.$disconnect();
          clearTimeout(forceTimer);
          console.log('🔌 Conexiones de base de datos cerradas con éxito.');
          process.exit(exitCode);
        } catch (err) {
          clearTimeout(forceTimer);
          console.error('Error durante el cierre:', err);
          process.exit(1);
        }
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT', 0));
    process.on('SIGTERM', () => shutdown('SIGTERM', 0));

    // 4. Manejadores globales para resiliencia del proceso Node.js
    process.on('unhandledRejection', (reason, promise) => {
      console.error('💥 Promesa rechazada no capturada (unhandledRejection):', promise, 'Motivo:', reason);
      shutdown('unhandledRejection', 1);
    });

    process.on('uncaughtException', (error) => {
      console.error('💥 Excepción no capturada crítica (uncaughtException):', error);
      process.exit(1);
    });
  } catch (error) {
    console.error('❌ Error al iniciar el servidor:', error);
    process.exit(1);
  }
}

bootstrap();
