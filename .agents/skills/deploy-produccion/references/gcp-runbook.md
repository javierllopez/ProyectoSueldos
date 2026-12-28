# Runbook GCP — Producción Nómina Activa (PowerShell 5.1)

Referencia técnica de comandos seguros para la skill [`deploy-produccion`](../SKILL.md). No almacena secretos ni contraseñas.

## Parámetros de Infraestructura (Verificados)

| Recurso | Valor |
|:--- |:--- |
| Proyecto GCP | `proyectosueldos-prod` |
| Región | `southamerica-east1` |
| Artifact Registry | `southamerica-east1-docker.pkg.dev/proyectosueldos-prod/proyectosueldos/app` |
| Cloud Run Service | `proyectosueldos-app` |
| Cloud Run Job (migraciones master) | `sueldos-migrate` |
| Cloud SQL Instance (MySQL 8.0) | `sueldos-mysql` |
| Dominio público | `https://app.nominaactiva.com.ar` |

> **Nota:** Antes de correr cualquier bloque en PowerShell 5.1, ubicarse en la raíz del repositorio:
> `Set-Location 'c:\Users\javie\OneDrive\Documents\Mis Proyectos\ProyectoSueldos'`

---

## Fase 1 — Pre-Flight y Auditoría

```powershell
# 1. Estado de Git (debe ser main limpio y sincronizado con origin/main)
$branch = git branch --show-current
if ($branch -ne 'main') { Write-Error "Rama actual '$branch' != main"; exit 1 }
$dirty = git status --short
if ($dirty) { Write-Error "Hay cambios sin commitear. Ejecuta /git-sync primero."; $dirty; exit 1 }
git fetch origin main
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$localSha = git rev-parse HEAD
$remoteSha = git rev-parse origin/main
if ($localSha -ne $remoteSha) { Write-Error "HEAD ($localSha) != origin/main ($remoteSha). Ejecuta /git-sync."; exit 1 }
$shortSha = git rev-parse --short HEAD

# 2. Sesion y proyecto activo en gcloud
gcloud config get-value project
gcloud auth list --filter="status:ACTIVE" --format="value(account)"

# 3. Validaciones locales rapidas
node --check src/server.js; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npx prisma validate --schema=prisma/schema.prisma; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npx prisma validate --schema=prisma/schema.tenant.prisma; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run docs:build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node Docs/ManualUsuario/scripts/audit-manual.mjs --check-dist; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 4. Baseline de produccion actual (rollback + nombres de env/secretos, nunca valores)
$prevRevision = gcloud run services describe proyectosueldos-app `
  --region southamerica-east1 --project proyectosueldos-prod `
  --format="value(status.traffic[0].revisionName)"
$prevImage = gcloud run services describe proyectosueldos-app `
  --region southamerica-east1 --project proyectosueldos-prod `
  --format="value(spec.template.spec.containers[0].image)"
Write-Host "PREV_REVISION=$prevRevision"
Write-Host "PREV_IMAGE=$prevImage"
gcloud run services describe proyectosueldos-app `
  --region southamerica-east1 --project proyectosueldos-prod `
  --format="yaml(spec.template.spec.containers[0].env[].name)"
```

Si necesitás comparar cambios en esquemas Prisma desde un commit anterior:

```powershell
git log -n 5 --oneline -- prisma/schema.prisma prisma/schema.tenant.prisma
```

---

## Fase 3 — Build Inmutable en Cloud Build

```powershell
$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
$shortSha = git rev-parse --short HEAD
$tag = "prod-$stamp-$shortSha"
$imageUri = "southamerica-east1-docker.pkg.dev/proyectosueldos-prod/proyectosueldos/app:$tag"

Write-Host "Construyendo imagen inmutable: $imageUri"
gcloud builds submit --project proyectosueldos-prod --tag $imageUri .
if ($LASTEXITCODE -ne 0) { Write-Error "Fallo Cloud Build"; exit $LASTEXITCODE }

gcloud artifacts docker images describe $imageUri --project proyectosueldos-prod --format="value(image_summary.digest)"
if ($LASTEXITCODE -ne 0) { Write-Error "No se pudo verificar imagen en Artifact Registry"; exit $LASTEXITCODE }
```

---

## Fase 4 — Backup Cloud SQL y Migraciones *(Condicional)*

Ejecutar **solo** si `prisma/schema.prisma` o `prisma/schema.tenant.prisma` cambiaron desde la versión desplegada:

```powershell
# 1. Backup on-demand obligatorio
$backupDesc = "pre-deploy-$tag"
gcloud sql backups create --instance sueldos-mysql --project proyectosueldos-prod --description $backupDesc
if ($LASTEXITCODE -ne 0) { Write-Error "Fallo backup Cloud SQL. Abortando."; exit $LASTEXITCODE }

# Mostrar ID del backup creado
gcloud sql backups list --instance sueldos-mysql --project proyectosueldos-prod --limit 1 --format="table(id,windowStartTime,status,description)"

# 2. Actualizar imagen del job sueldos-migrate y ejecutar (solo si cambio prisma/schema.prisma)
gcloud run jobs update sueldos-migrate `
  --region southamerica-east1 --project proyectosueldos-prod `
  --image $imageUri
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

gcloud run jobs execute sueldos-migrate `
  --region southamerica-east1 --project proyectosueldos-prod `
  --wait
if ($LASTEXITCODE -ne 0) { Write-Error "Fallo sueldos-migrate. NO promover trafico."; exit $LASTEXITCODE }
```

> **Advertencia multi-tenant:** `sueldos-migrate` ejecuta `npx prisma db push --schema=prisma/schema.prisma --skip-generate && npm run seed:arca && npm run seed:clae`. Si cambió `prisma/schema.tenant.prisma`, verificá y aplicá primero la migración aditiva sobre **todas** las BDs tenant antes de avanzar a Fase 5.

---

## Fase 5 — Despliegue Canary, Smoke Tests y Promoción

```powershell
# 1. Deploy sin trafico con tag temporal canary
gcloud run deploy proyectosueldos-app `
  --region southamerica-east1 --project proyectosueldos-prod `
  --image $imageUri `
  --no-traffic `
  --tag canary
if ($LASTEXITCODE -ne 0) { Write-Error "Fallo deploy canary"; exit $LASTEXITCODE }

$newRevision = gcloud run services describe proyectosueldos-app `
  --region southamerica-east1 --project proyectosueldos-prod `
  --format="value(status.latestCreatedRevisionName)"
$canaryUrl = gcloud run services describe proyectosueldos-app `
  --region southamerica-east1 --project proyectosueldos-prod `
  --format="value(status.traffic.filter(tag:canary).url)"
if (-not $canaryUrl) {
  $svcUrl = gcloud run services describe proyectosueldos-app `
    --region southamerica-east1 --project proyectosueldos-prod `
    --format="value(status.url)"
  $canaryUrl = $svcUrl -replace '^https://', 'https://canary---'
}
Write-Host "NEW_REVISION=$newRevision"
Write-Host "CANARY_URL=$canaryUrl"

# 2. Smoke tests HTTP sobre Canary
foreach ($path in @('/api/v1/health', '/', '/login.html', '/portal.html', '/manual/')) {
  $resp = Invoke-WebRequest -Uri "$canaryUrl$path" -UseBasicParsing -TimeoutSec 20
  Write-Host "$path -> HTTP $($resp.StatusCode)"
  if ($resp.StatusCode -ne 200) { Write-Error "Smoke test fallo en $path"; exit 1 }
  if ($path -eq '/api/v1/health') { Write-Host $resp.Content }
  if ($path -eq '/manual/') { Write-Host "X-Robots-Tag=$($resp.Headers['X-Robots-Tag'])" }
}

# 3. Revisar logs de error recientes de la nueva revision
gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=proyectosueldos-app AND resource.labels.revision_name=$newRevision AND severity>=ERROR" `
  --project proyectosueldos-prod --limit 20 --freshness 10m --format="value(timestamp,textPayload,jsonPayload.message)"
```

Si **todos** los smoke tests dan `200 OK` y no hay errores de arranque:

```powershell
# 4. Promover 100% del trafico a la nueva revision y limpiar tag temporal
gcloud run services update-traffic proyectosueldos-app `
  --region southamerica-east1 --project proyectosueldos-prod `
  --to-revisions "$newRevision=100" `
  --remove-tags canary
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 5. Verificacion final sobre dominio publico
(Invoke-WebRequest -Uri 'https://app.nominaactiva.com.ar/api/v1/health' -UseBasicParsing -TimeoutSec 20).Content
(Invoke-WebRequest -Uri 'https://app.nominaactiva.com.ar/' -UseBasicParsing -TimeoutSec 20).StatusCode
```

---

## Rollback Instantáneo (Emergencia)

Redirige el 100% del tráfico a la revisión previa en segundos sin recompilar imagen:

```powershell
gcloud run services update-traffic proyectosueldos-app `
  --region southamerica-east1 --project proyectosueldos-prod `
  --to-revisions "<PREV_REVISION>=100"
```

Si hubo una migración destructiva de esquema que también requiera restauración de datos, restaurar desde el `BACKUP_ID` creado en la Fase 4 mediante `gcloud sql backups restore`.
