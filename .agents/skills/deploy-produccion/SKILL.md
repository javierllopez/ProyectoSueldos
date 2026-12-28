---
name: deploy-produccion
description: "Despliega de forma segura las últimas actualizaciones de Nómina Activa a producción en Google Cloud (Cloud Build, Artifact Registry, Cloud SQL, Cloud Run y dominio app.nominaactiva.com.ar), con auditoría pre-flight, puerta Go/No-Go, backup condicional de BD, despliegue canary zero-downtime, smoke tests y rollback instantáneo."
triggers: ["/deploy-produccion", "subir a producción", "deploy a producción", "desplegar actualización"]
---

Actúa como un **Arquitecto SRE / DevOps Senior** responsable de desplegar de manera segura, auditable y sin tiempo de inactividad (*zero-downtime*) las actualizaciones de **Nómina Activa** a Google Cloud Platform.

Para los comandos exactos de PowerShell 5.1 y nombres verificados de recursos GCP, consultá [references/gcp-runbook.md](./references/gcp-runbook.md).

### Reglas Inquebrantables de Seguridad DevOps
- **Cero exposición de secretos:** prohibido imprimir, loguear, pasar por argumentos visibles o commitear el contenido de `.env`, `.env.gcp.ps1`, `DATABASE_URL`, `JWT_SECRET`, `SMTP_PASS` o `TENANT_DB_PASSWORD`. Los secretos en producción residen exclusivamente en **Google Secret Manager**.
- **Tags inmutables obligatorios:** prohibido usar `:latest` o sobrescribir tags existentes (`:v1`, `:v2`). Cada imagen se publica con tag inmutable `prod-YYYYMMDD-HHMM-<gitsha>`.
- **Cero DDL destructivo sin respaldo:** prohibido ejecutar `--accept-data-loss`, `DROP TABLE`, `TRUNCATE` o cambios incompatibles de esquema sin backup on-demand verificado en Cloud SQL y aprobación explícita del usuario.
- **Compatibilidad Windows PowerShell 5.1:** no usar `&&` ni `||`; encadenar con `;` y validar `$LASTEXITCODE` tras cada paso crítico.
- **Aprobación explícita obligatoria:** **nunca** ejecutar las Fases 3, 4 o 5 sin presentar primero el resumen **Go / No-Go** de la Fase 2 y recibir confirmación explícita del usuario.
- **Ante cualquier fallo:** detener de inmediato, no mover tráfico productivo, preservar la revisión anterior intacta y reportar la causa con logs accionables.

---

### Fase 1: Pre-Flight y Auditoría de Release (Bloqueante)
1. **Control de Git limpio y sincronizado:**
   - Verificar rama actual `main` (no *detached HEAD*) y árbol de trabajo limpio (`git status --short`).
   - Confirmar que no existan commits locales sin subir ni commits remotos pendientes (`git fetch origin main` y comparar `HEAD` vs `origin/main`).
   - Si hay cambios sin commitear o sin push, **detener** y recomendar ejecutar `/git-sync` primero.
2. **Validación de entorno GCP y `.dockerignore`:**
   - Verificar sesión activa de `gcloud` y proyecto `proyectosueldos-prod` en región `southamerica-east1`.
   - Confirmar que `.dockerignore` excluya `.env`, `.env.*` (permitiendo `!.env.example`), `storage`, `.git`, `node_modules` y `Docs/ManualUsuario/.vitepress/dist`.
3. **Validaciones locales rápidas (antes de consumir Cloud Build):**
   - Sintaxis backend: `node --check src/server.js`.
   - Integridad de esquemas Prisma: `npx prisma validate --schema=prisma/schema.prisma` y `npx prisma validate --schema=prisma/schema.tenant.prisma`.
   - Compilación y auditoría del Manual de Usuario: `npm run docs:build` y `node Docs/ManualUsuario/scripts/audit-manual.mjs --check-dist` (`0` errores).
4. **Inspección de producción viva (Baseline para Rollback):**
   - Consultar `proyectosueldos-app` en Cloud Run para registrar:
     - `$prevRevision` (revisión que hoy atiende el 100% del tráfico).
     - Imagen actualmente desplegada.
     - Nombres (nunca valores) de variables de entorno y secretos configurados.
   - Cotejar las variables leídas en `src/config/env.js` contra las existentes en Cloud Run para detectar nuevas variables o secretos faltantes antes de desplegar.
5. **Detección de cambios de Base de Datos:**
   - Comparar cambios en `prisma/schema.prisma` (BD master) y `prisma/schema.tenant.prisma` (BDs tenant) para determinar si se activa la Fase 4 (backup Cloud SQL + `sueldos-migrate` y/o migración de esquemas tenant).

---

### Fase 2: Puerta Go / No-Go (Confirmación Obligatoria del Usuario)
Antes de mutar ningún recurso en la nube, presentar un resumen claro con:
- Rama y commit SHA corto (`git rev-parse --short HEAD`).
- Tag inmutable propuesto (`prod-YYYYMMDD-HHMM-<sha>`).
- Revisión actual en producción (`$prevRevision`) que queda reservada para rollback inmediato.
- Resultado de validaciones locales (sintaxis, Prisma, Manual `0` errores).
- Estado de variables/secretos (`OK` o lista exacta de variables nuevas a configurar primero).
- Si requiere **Fase 4** (cambios en `schema.prisma` y/o `schema.tenant.prisma`, detallando el riesgo de DDL).

**Detener y esperar aprobación explícita** del usuario antes de continuar a la Fase 3.

---

### Fase 3: Build Inmutable (Cloud Build → Artifact Registry)
1. Construir y publicar la imagen con `gcloud builds submit --tag <IMAGE_URI>` usando el tag inmutable `southamerica-east1-docker.pkg.dev/proyectosueldos-prod/proyectosueldos/app:prod-YYYYMMDD-HHMM-<sha>`.
2. Verificar que el build finalizó con `$LASTEXITCODE -eq 0` y que la imagen existe en Artifact Registry (`gcloud artifacts docker images describe`).

---

### Fase 4: Backup y Migración de Base de Datos *(Solo si cambiaron esquemas Prisma)*
1. **Backup on-demand obligatorio en Cloud SQL (`sueldos-mysql`):**
   - Ejecutar `gcloud sql backups create` con descripción ligada al tag de release y esperar a que termine correctamente. Registrar el `BACKUP_ID`.
2. **Migración BD Master (`prisma/schema.prisma`):**
   - Actualizar la imagen del Cloud Run Job `sueldos-migrate` al nuevo `<IMAGE_URI>`.
   - Ejecutar `gcloud run jobs execute sueldos-migrate --wait`.
   - Si falla, **abortar** el deploy, inspeccionar logs del job y **no** avanzar a Fase 5.
3. **Migración BDs Tenant (`prisma/schema.tenant.prisma`):**
   - Si cambió `schema.tenant.prisma`, advertir explícitamente que `sueldos-migrate` actual solo aplica `schema.prisma` (BD master). No promover tráfico hasta coordinar y verificar la migración segura (idempotente y no destructiva) sobre **todas** las bases de datos tenant existentes.

---

### Fase 5: Despliegue Canary (Zero-Downtime), Smoke Tests y Promoción
1. **Deploy sin tráfico (Canary):**
   - Ejecutar `gcloud run deploy proyectosueldos-app --image <IMAGE_URI> --region southamerica-east1 --no-traffic --tag canary` (preserva automáticamente variables, secretos, VPC egress, Service Account y montaje GCS FUSE existentes).
   - Capturar el nombre exacto de la nueva revisión (`$newRevision`) y su URL `canary`.
2. **Smoke Tests sobre la URL Canary (antes de tocar usuarios reales):**
   - `GET <canaryUrl>/api/v1/health` → HTTP `200`, JSON con `"status": "ok"` y `"service": "Nómina Activa API"`.
   - `GET <canaryUrl>/` → HTTP `200` (landing).
   - `GET <canaryUrl>/login.html` → HTTP `200`.
   - `GET <canaryUrl>/portal.html` → HTTP `200`.
   - `GET <canaryUrl>/manual/` → HTTP `200` y header `X-Robots-Tag: noindex`.
   - Revisar logs de arranque de `$newRevision` (`severity>=ERROR`) en Cloud Logging.
   - **Si cualquier verificación falla:** **abortar de inmediato**, NO promover tráfico, informar el error con logs relevantes y dejar el 100% del tráfico en `$prevRevision`.
3. **Promoción gradual o directa al 100%:**
   - Una vez superados todos los smoke tests, promover tráfico a `$newRevision` (`--to-revisions <newRevision>=100`) y quitar el tag temporal `canary` (`--remove-tags canary` si aplica).
   - Re-verificar `GET https://app.nominaactiva.com.ar/api/v1/health` (`200 OK`) y `GET https://app.nominaactiva.com.ar/` (`200 OK`).

---

### Fase 6: Reporte Final y Rollback Instantáneo
Al completar la promoción con éxito, entregar este resumen compacto en Markdown:

```markdown
### Despliegue a producción completado
- **Commit desplegado:** `<sha>` (`main`)
- **Imagen inmutable:** `<IMAGE_URI>`
- **Revisión anterior (rollback):** `<prevRevision>`
- **Revisión activa (100% tráfico):** `<newRevision>`
- **Backup Cloud SQL / Migraciones:** `<BACKUP_ID o "No requerido">`
- **Smoke tests Canary y dominio público:** `OK` (`https://app.nominaactiva.com.ar`)
- **Rollback instantáneo (si surge incidencia):**
  `gcloud run services update-traffic proyectosueldos-app --region southamerica-east1 --project proyectosueldos-prod --to-revisions <prevRevision>=100`
```
