import crypto from 'crypto';
import fsSync from 'fs';
import fs from 'fs/promises';
import path from 'path';
import env from '../config/env.js';

export const MAX_PORTAL_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_PORTAL_FILES_PER_SUBMISSION = 5;

const SIGNATURES = [
  {
    mime: 'application/pdf',
    ext: 'pdf',
    match: (buf) => buf.length >= 5 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46 && buf[4] === 0x2d, // %PDF-
  },
  {
    mime: 'image/png',
    ext: 'png',
    match: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a,
  },
  {
    mime: 'image/jpeg',
    ext: 'jpg',
    match: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  {
    mime: 'image/webp',
    ext: 'webp',
    match: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP',
  },
];

export const MAX_NOTIFICATION_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_BRANDING_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
const NOTIFICATION_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function sanitizeSegment(segment, fallback = 'default') {
  const cleaned = String(segment || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned || fallback;
}

export function sanitizeDisplayFileName(originalName) {
  const base = path.basename(String(originalName || 'archivo'));
  return base.replace(/[\r\n\0"<>|:*?\\/]+/g, '_').slice(0, 200) || 'archivo';
}

export function detectAllowedFileSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null;
  for (const sig of SIGNATURES) {
    if (sig.match(buffer)) {
      return { mimeType: sig.mime, ext: sig.ext };
    }
  }
  return null;
}

export function getPortalStorageRoot() {
  return path.resolve(process.cwd(), env.PORTAL_STORAGE_DIR || './storage/portal');
}

function assertInsideRoot(rootDir, targetPath) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(targetPath);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    const err = new Error('Ruta de archivo inválida');
    err.status = 400;
    throw err;
  }
  return resolvedTarget;
}

export function validatePortalUploadBatch(files) {
  if (!Array.isArray(files) || files.length === 0) {
    const err = new Error('Debe adjuntar al menos un archivo (PDF, PNG o JPG).');
    err.status = 400;
    throw err;
  }
  if (files.length > MAX_PORTAL_FILES_PER_SUBMISSION) {
    const err = new Error(`Se admiten como máximo ${MAX_PORTAL_FILES_PER_SUBMISSION} archivos por envío.`);
    err.status = 400;
    throw err;
  }

  const validated = [];
  for (const file of files) {
    if (!file || !Buffer.isBuffer(file.buffer)) {
      const err = new Error('Archivo inválido en la solicitud.');
      err.status = 400;
      throw err;
    }
    if (file.size > MAX_PORTAL_FILE_SIZE_BYTES || file.buffer.length > MAX_PORTAL_FILE_SIZE_BYTES) {
      const err = new Error(`El archivo "${sanitizeDisplayFileName(file.originalname)}" supera el máximo de 10 MB.`);
      err.status = 413;
      throw err;
    }
    const detected = detectAllowedFileSignature(file.buffer);
    if (!detected) {
      const err = new Error(
        `El archivo "${sanitizeDisplayFileName(file.originalname)}" no tiene un formato válido. Solo se permiten documentos PDF reales o imágenes PNG/JPG.`
      );
      err.status = 400;
      throw err;
    }
    validated.push({
      originalFileName: sanitizeDisplayFileName(file.originalname),
      buffer: file.buffer,
      mimeType: detected.mimeType,
      ext: detected.ext,
      sizeBytes: file.buffer.length,
      fileHashSha256: crypto.createHash('sha256').update(file.buffer).digest('hex'),
    });
  }
  return validated;
}

export async function persistPortalSubmissionFiles({ dbName, submissionId, validatedFiles }) {
  const root = getPortalStorageRoot();
  const safeDb = sanitizeSegment(dbName, 'tenant');
  const safeSub = sanitizeSegment(submissionId, crypto.randomUUID());
  const targetDir = assertInsideRoot(root, path.join(root, safeDb, safeSub));

  await fs.mkdir(targetDir, { recursive: true });

  const persisted = [];
  const writtenPaths = [];
  try {
    for (const f of validatedFiles) {
      const fileName = `${crypto.randomUUID()}.${f.ext}`;
      const absPath = assertInsideRoot(targetDir, path.join(targetDir, fileName));
      await fs.writeFile(absPath, f.buffer);
      writtenPaths.push(absPath);
      const relPath = path.relative(root, absPath).split(path.sep).join('/');
      persisted.push({
        originalFileName: f.originalFileName,
        storedPath: relPath,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
        fileHashSha256: f.fileHashSha256,
      });
    }
    return persisted;
  } catch (err) {
    // Limpieza compensatoria si falla la escritura de alguno de los archivos
    await Promise.allSettled(writtenPaths.map((p) => fs.unlink(p)));
    throw err;
  }
}

export async function removePersistedPortalFiles(persistedFiles) {
  const root = getPortalStorageRoot();
  await Promise.allSettled(
    (persistedFiles || []).map((f) => {
      const absPath = assertInsideRoot(root, path.join(root, f.storedPath));
      return fs.unlink(absPath);
    })
  );
}

export async function openPortalStoredFileStream(storedPath) {
  const root = getPortalStorageRoot();
  const absPath = assertInsideRoot(root, path.join(root, String(storedPath || '')));
  try {
    const stat = await fs.stat(absPath);
    if (!stat.isFile()) {
      const notFound = new Error('El archivo solicitado no se encuentra disponible en el almacenamiento.');
      notFound.status = 404;
      throw notFound;
    }
    return {
      stream: fsSync.createReadStream(absPath),
      sizeBytes: stat.size,
      absPath,
    };
  } catch (err) {
    if (err.code === 'ENOENT') {
      const notFound = new Error('El archivo solicitado no se encuentra disponible en el almacenamiento.');
      notFound.status = 404;
      throw notFound;
    }
    throw err;
  }
}

export async function readPortalStoredFile(storedPath) {
  const root = getPortalStorageRoot();
  const absPath = assertInsideRoot(root, path.join(root, String(storedPath || '')));
  try {
    return await fs.readFile(absPath);
  } catch (err) {
    if (err.code === 'ENOENT') {
      const notFound = new Error('El archivo solicitado no se encuentra disponible en el almacenamiento.');
      notFound.status = 404;
      throw notFound;
    }
    throw err;
  }
}

/**
 * Valida magic bytes (PNG/JPG/WebP, prohibido SVG/HTML) y persiste una imagen de notificación
 * fuera de public/ bajo storage/portal/<dbName>/notifications/.
 */
export async function validateAndPersistNotificationImage({ dbName, file }) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    const err = new Error('No se recibió ninguna imagen válida.');
    err.status = 400;
    throw err;
  }
  if (file.size > MAX_NOTIFICATION_IMAGE_BYTES || file.buffer.length > MAX_NOTIFICATION_IMAGE_BYTES) {
    const err = new Error('La imagen supera el máximo permitido de 8 MB.');
    err.status = 413;
    throw err;
  }
  const detected = detectAllowedFileSignature(file.buffer);
  if (!detected || !NOTIFICATION_IMAGE_MIMES.has(detected.mimeType)) {
    const err = new Error('Formato de imagen inválido. Solo se admiten imágenes reales PNG, JPG o WebP (no SVG ni HTML).');
    err.status = 400;
    throw err;
  }

  const root = getPortalStorageRoot();
  const safeDb = sanitizeSegment(dbName, 'tenant');
  const targetDir = assertInsideRoot(root, path.join(root, safeDb, 'notifications'));
  await fs.mkdir(targetDir, { recursive: true });

  const fileName = `${crypto.randomUUID()}.${detected.ext}`;
  const absPath = assertInsideRoot(targetDir, path.join(targetDir, fileName));
  await fs.writeFile(absPath, file.buffer);
  const relPath = path.relative(root, absPath).split(path.sep).join('/');

  return {
    originalFileName: sanitizeDisplayFileName(file.originalname),
    storedPath: relPath,
    mimeType: detected.mimeType,
    sizeBytes: file.buffer.length,
    fileHashSha256: crypto.createHash('sha256').update(file.buffer).digest('hex'),
  };
}

/**
 * Valida magic bytes (PNG/JPG/WebP, prohibido SVG/HTML) y persiste el logo institucional
 * fuera de public/ bajo storage/portal/<dbName>/branding/.
 */
export async function validateAndPersistBrandingLogo({ dbName, file }) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    const err = new Error('No se recibió ningún archivo de logo válido.');
    err.status = 400;
    throw err;
  }
  if (file.size > MAX_BRANDING_LOGO_BYTES || file.buffer.length > MAX_BRANDING_LOGO_BYTES) {
    const err = new Error('El logo supera el máximo permitido de 2 MB.');
    err.status = 413;
    throw err;
  }
  const detected = detectAllowedFileSignature(file.buffer);
  if (!detected || !NOTIFICATION_IMAGE_MIMES.has(detected.mimeType)) {
    const err = new Error('Formato de logo inválido. Solo se admiten imágenes reales PNG, JPG o WebP (no SVG ni HTML).');
    err.status = 400;
    throw err;
  }

  const root = getPortalStorageRoot();
  const safeDb = sanitizeSegment(dbName, 'tenant');
  const targetDir = assertInsideRoot(root, path.join(root, safeDb, 'branding'));
  await fs.mkdir(targetDir, { recursive: true });

  const fileName = `${crypto.randomUUID()}.${detected.ext}`;
  const absPath = assertInsideRoot(targetDir, path.join(targetDir, fileName));
  await fs.writeFile(absPath, file.buffer);
  const relPath = path.relative(root, absPath).split(path.sep).join('/');

  return {
    originalFileName: sanitizeDisplayFileName(file.originalname),
    storedPath: relPath,
    mimeType: detected.mimeType,
    sizeBytes: file.buffer.length,
    fileHashSha256: crypto.createHash('sha256').update(file.buffer).digest('hex'),
  };
}

/**
 * Elimina de forma segura un archivo previamente almacenado dentro de PORTAL_STORAGE_DIR.
 * Ignora ENOENT para permitir operaciones idempotentes.
 */
export async function removeStoredPortalFile(storedPath) {
  if (!storedPath) return;
  try {
    const root = getPortalStorageRoot();
    const absPath = assertInsideRoot(root, path.join(root, String(storedPath)));
    await fs.unlink(absPath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn('No se pudo eliminar archivo previo del portal:', err.message);
    }
  }
}

/**
 * Valida magic bytes (PDF/PNG/JPG/WebP, prohibido SVG/HTML) y persiste una copia digital
 * de documentación requerida por puesto bajo storage/portal/<dbName>/employee-docs/<employeeId>/.
 */
export async function persistEmployeeDocumentFile({ dbName, employeeId, file }) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    const err = new Error('No se recibió ningún archivo válido.');
    err.status = 400;
    throw err;
  }
  if (file.size > MAX_PORTAL_FILE_SIZE_BYTES || file.buffer.length > MAX_PORTAL_FILE_SIZE_BYTES) {
    const err = new Error(
      `El archivo "${sanitizeDisplayFileName(file.originalname)}" supera el máximo de 10 MB.`
    );
    err.status = 413;
    throw err;
  }
  const detected = detectAllowedFileSignature(file.buffer);
  if (!detected) {
    const err = new Error(
      `El archivo "${sanitizeDisplayFileName(file.originalname)}" no tiene un formato válido. Solo se permiten PDF reales o imágenes PNG/JPG/WebP.`
    );
    err.status = 400;
    throw err;
  }

  const root = getPortalStorageRoot();
  const safeDb = sanitizeSegment(dbName, 'tenant');
  const safeEmp = sanitizeSegment(employeeId, 'emp');
  const targetDir = assertInsideRoot(root, path.join(root, safeDb, 'employee-docs', safeEmp));
  await fs.mkdir(targetDir, { recursive: true });

  const fileName = `${crypto.randomUUID()}.${detected.ext}`;
  const absPath = assertInsideRoot(targetDir, path.join(targetDir, fileName));
  await fs.writeFile(absPath, file.buffer);
  const relPath = path.relative(root, absPath).split(path.sep).join('/');

  return {
    originalFileName: sanitizeDisplayFileName(file.originalname),
    storedPath: relPath,
    mimeType: detected.mimeType,
    sizeBytes: file.buffer.length,
    fileHashSha256: crypto.createHash('sha256').update(file.buffer).digest('hex'),
  };
}
