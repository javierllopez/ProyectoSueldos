import crypto from 'crypto';
import nodemailer from 'nodemailer';
import env from '../config/env.js';

let cachedTransporter = null;

function isSmtpConfigured() {
  return Boolean(env.SMTP_HOST && env.SMTP_HOST.trim());
}

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  if (cachedTransporter) return cachedTransporter;

  const opts = {
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT) || 587,
    secure: Boolean(env.SMTP_SECURE),
    pool: true,
    maxConnections: 5,
    maxMessages: 100,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  };
  if (env.SMTP_USER) {
    opts.auth = {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS || '',
    };
  }
  cachedTransporter = nodemailer.createTransport(opts);
  return cachedTransporter;
}

function escapeMailHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolvePublicBaseUrl(req = null) {
  if (env.APP_PUBLIC_URL) {
    return env.APP_PUBLIC_URL.replace(/\/+$/, '');
  }
  if (env.NODE_ENV === 'production') {
    const err = new Error('APP_PUBLIC_URL es obligatoria en producción para generar enlaces seguros.');
    err.status = 500;
    throw err;
  }
  if (req && typeof req.get === 'function') {
    const host = req.get('host');
    const proto = req.protocol || 'http';
    if (host) return `${proto}://${host}`;
  }
  return `http://localhost:${env.PORT}`;
}

function wrapEmailLayout({ companyName, heading, bodyHtml, ctaLabel = null, ctaUrl = null, footerNote = '' }) {
  const safeCompany = escapeMailHtml(companyName || 'Nómina Activa');
  const safeHeading = escapeMailHtml(heading);
  const safeFooter = escapeMailHtml(
    footerNote || 'Este correo fue enviado automáticamente por el Portal del Personal de Nómina Activa.'
  );
  const ctaBlock =
    ctaLabel && ctaUrl
      ? `<div style="margin:24px 0;text-align:center;">
           <a href="${escapeMailHtml(ctaUrl)}" style="display:inline-block;background:#b45309;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:8px;font-size:15px;">
             ${escapeMailHtml(ctaLabel)}
           </a>
         </div>
         <p style="font-size:12px;color:#64748b;word-break:break-all;">Si el botón no funciona, copiá y pegá este enlace en tu navegador:<br>${escapeMailHtml(ctaUrl)}</p>`
      : '';

  return `<!DOCTYPE html>
<html lang="es">
<body style="margin:0;padding:24px;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:linear-gradient(135deg,#2c1508 0%,#5b260b 55%,#7c3210 100%);color:#ffffff;padding:20px 24px;">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#fed7aa;font-weight:600;">Portal del Personal</div>
      <div style="font-size:20px;font-weight:700;margin-top:4px;">${safeCompany}</div>
    </div>
    <div style="padding:24px;">
      <h1 style="margin:0 0 12px 0;font-size:18px;color:#0f172a;">${safeHeading}</h1>
      <div style="font-size:14px;line-height:1.55;color:#334155;">${bodyHtml}</div>
      ${ctaBlock}
    </div>
    <div style="padding:16px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;line-height:1.45;">
      ${safeFooter}
    </div>
  </div>
</body>
</html>`;
}

export function buildOnboardingEmail({ companyName, employeeName, activateUrl, expiresHours = 72, welcomeNote = '' }) {
  const safeName = escapeMailHtml(employeeName);
  const safeNote = welcomeNote ? `<p style="margin:12px 0;padding:12px;background:#fff7ed;border-left:4px solid #b45309;color:#7c2d12;">${escapeMailHtml(welcomeNote)}</p>` : '';
  const subject = `Bienvenido/a al Portal del Personal — ${companyName}`;
  const html = wrapEmailLayout({
    companyName,
    heading: `¡Hola ${safeName}! Activá tu acceso al Portal`,
    bodyHtml: `
      <p>Tu empleador <strong>${escapeMailHtml(companyName)}</strong> te dio de alta en el <strong>Portal del Personal</strong>.</p>
      ${safeNote}
      <p>Desde esta plataforma vas a poder:</p>
      <ul style="padding-left:20px;margin:12px 0;">
        <li>Ver, descargar y firmar electrónicamente tus <strong>recibos de sueldo</strong> (en conformidad o disconformidad).</li>
        <li>Recibir <strong>notificaciones</strong> importantes de la empresa y confirmar su lectura.</li>
        <li>Enviar <strong>documentación fehaciente</strong> (ej. certificados médicos, constancias) con comprobante PDF inmediato.</li>
      </ul>
      <p>Para empezar, hacé clic en el botón de abajo y creá tu primera contraseña. El enlace vence en <strong>${expiresHours} horas</strong> y es de un solo uso.</p>
    `,
    ctaLabel: 'Activar mi cuenta y crear contraseña',
    ctaUrl: activateUrl,
  });
  const text = `Hola ${employeeName}, tu empleador ${companyName} te habilitó el acceso al Portal del Personal. Para activar tu cuenta y crear tu primera contraseña (enlace válido por ${expiresHours} horas), ingresá a: ${activateUrl}`;
  return { subject, html, text };
}

export function buildPasswordResetEmail({ companyName, employeeName, resetUrl, expiresMinutes = 60 }) {
  const safeName = escapeMailHtml(employeeName);
  const subject = `Recuperación de contraseña — Portal del Personal (${companyName})`;
  const html = wrapEmailLayout({
    companyName,
    heading: 'Restablecé tu contraseña',
    bodyHtml: `
      <p>Hola <strong>${safeName}</strong>,</p>
      <p>Recibimos una solicitud para restablecer la contraseña de tu cuenta en el Portal del Personal de <strong>${escapeMailHtml(companyName)}</strong>.</p>
      <p>El siguiente enlace es de un solo uso y vence en <strong>${expiresMinutes} minutos</strong>. Si no realizaste esta solicitud, podés ignorar este correo de forma segura.</p>
    `,
    ctaLabel: 'Crear nueva contraseña',
    ctaUrl: resetUrl,
  });
  const text = `Hola ${employeeName}, para restablecer tu contraseña en el Portal del Personal de ${companyName} (válido por ${expiresMinutes} minutos), ingresá a: ${resetUrl}`;
  return { subject, html, text };
}

export function buildPayslipPublishedEmail({ companyName, employeeName, periodLabel, portalUrl }) {
  const subject = `Nuevo recibo disponible: ${periodLabel} — ${companyName}`;
  const html = wrapEmailLayout({
    companyName,
    heading: `Ya podés consultar tu recibo (${periodLabel})`,
    bodyHtml: `
      <p>Hola <strong>${escapeMailHtml(employeeName)}</strong>,</p>
      <p>Tu recibo correspondiente al período <strong>${escapeMailHtml(periodLabel)}</strong> ya se encuentra disponible para consulta, descarga en PDF y firma electrónica (en conformidad o disconformidad).</p>
    `,
    ctaLabel: 'Ir al Portal del Personal',
    ctaUrl: portalUrl,
    footerNote: 'Por razones de confidencialidad no se adjunta el recibo ni importes en este correo. La firma electrónica acredita la entrega conforme Arts. 138–140 LCT y Res. MTEySS 346/2019.',
  });
  const text = `Hola ${employeeName}, tu recibo de ${periodLabel} en ${companyName} está disponible en: ${portalUrl}`;
  return { subject, html, text };
}

export function buildNotificationEmail({ companyName, employeeName, title, portalUrl }) {
  const subject = `Nueva notificación en el Portal: ${title}`;
  const html = wrapEmailLayout({
    companyName,
    heading: title,
    bodyHtml: `
      <p>Hola <strong>${escapeMailHtml(employeeName)}</strong>,</p>
      <p>Tenés una nueva comunicación en tu bandeja del Portal del Personal de <strong>${escapeMailHtml(companyName)}</strong>.</p>
      <p>Ingresá para leer el contenido completo y registrar tu acuse de lectura si corresponde.</p>
    `,
    ctaLabel: 'Ver notificación',
    ctaUrl: portalUrl,
    footerNote: 'Las comunicaciones de este portal tienen carácter informativo interno y no sustituyen telegrama colacionado ni carta documento para actos extintivos o sanciones impugnables.',
  });
  const text = `Hola ${employeeName}, tenés una nueva notificación ("${title}") en el Portal del Personal de ${companyName}: ${portalUrl}`;
  return { subject, html, text };
}

export function buildDocumentReceiptEmail({ companyName, employeeName, trackingCode, documentTypeLabel, portalUrl }) {
  const subject = `Constancia de recepción ${trackingCode} — ${companyName}`;
  const html = wrapEmailLayout({
    companyName,
    heading: `Recibimos tu documentación (${trackingCode})`,
    bodyHtml: `
      <p>Hola <strong>${escapeMailHtml(employeeName)}</strong>,</p>
      <p>Confirmamos la recepción fehaciente de tu envío de tipo <strong>${escapeMailHtml(documentTypeLabel)}</strong> con código de seguimiento <strong>${escapeMailHtml(trackingCode)}</strong>.</p>
      <p>Podés descargar tu constancia PDF en cualquier momento desde el portal.</p>
    `,
    ctaLabel: 'Ver mis envíos',
    ctaUrl: portalUrl,
    footerNote: 'Por protección de datos personales y sensibles (Ley N° 25.326), no se incluyen archivos adjuntos ni diagnósticos en este correo.',
  });
  const text = `Hola ${employeeName}, recibimos tu documentación (${documentTypeLabel}) con código ${trackingCode} en ${companyName}. Podés ver la constancia en: ${portalUrl}`;
  return { subject, html, text };
}

export function buildDocumentReviewedEmail({ companyName, employeeName, trackingCode, statusLabel, portalUrl }) {
  const subject = `Actualización de tu envío ${trackingCode}: ${statusLabel}`;
  const html = wrapEmailLayout({
    companyName,
    heading: `Tu envío ${trackingCode} fue actualizado`,
    bodyHtml: `
      <p>Hola <strong>${escapeMailHtml(employeeName)}</strong>,</p>
      <p>El estado de tu trámite <strong>${escapeMailHtml(trackingCode)}</strong> cambió a <strong>${escapeMailHtml(statusLabel)}</strong>.</p>
      <p>Ingresá al Portal del Personal para consultar el detalle o la devolución de Recursos Humanos.</p>
    `,
    ctaLabel: 'Consultar estado en el Portal',
    ctaUrl: portalUrl,
    footerNote: 'Por protección de datos personales y sensibles (Ley N° 25.326), el detalle completo solo está visible dentro del portal autenticado.',
  });
  const text = `Hola ${employeeName}, tu envío ${trackingCode} cambió a estado "${statusLabel}". Consultá el detalle en: ${portalUrl}`;
  return { subject, html, text };
}

export function buildRequiredDocumentReminderEmail({
  companyName,
  employeeName,
  expiredCount = 0,
  missingCount = 0,
  expiringCount = 0,
  portalUrl,
}) {
  const parts = [];
  if (expiredCount > 0) parts.push(`${expiredCount} documento(s) vencido(s)`);
  if (missingCount > 0) parts.push(`${missingCount} documento(s) obligatorio(s) pendiente(s) de presentación`);
  if (expiringCount > 0) parts.push(`${expiringCount} documento(s) próximo(s) a vencer`);
  const summary = parts.length > 0 ? parts.join(', ') : 'documentación pendiente de revisión';

  const subject = `Recordatorio de documentación requerida — ${companyName}`;
  const html = wrapEmailLayout({
    companyName,
    heading: 'Tenés documentación requerida para regularizar',
    bodyHtml: `
      <p>Hola <strong>${escapeMailHtml(employeeName)}</strong>,</p>
      <p>Te informamos que en tu legajo digital se registra: <strong>${escapeMailHtml(summary)}</strong>.</p>
      <p>Ingresá al Portal del Personal para consultar qué documentación corresponde presentar o renovar y enviarla de manera fehaciente.</p>
    `,
    ctaLabel: 'Ir a Documentación en el Portal',
    ctaUrl: portalUrl,
    footerNote:
      'Aviso preventivo de actualización de legajo (Art. 63 LCT). Por protección de datos personales y sensibles (Ley N° 25.326), el detalle completo solo está visible dentro del portal autenticado.',
  });
  const text = `Hola ${employeeName}, se registra ${summary} en ${companyName}. Ingresá al Portal del Personal para regularizarla: ${portalUrl}`;
  return { subject, html, text };
}

export async function recordPortalEmailLog(tenantPrisma, { employeeId = null, recipientEmail, template, subject = null, status, errorMessage = null }) {
  if (!tenantPrisma?.portalEmailLog) return null;
  try {
    return await tenantPrisma.portalEmailLog.create({
      data: {
        id: crypto.randomUUID(),
        employeeId: employeeId || null,
        recipientEmail: String(recipientEmail || '').slice(0, 191),
        template: String(template || 'GENERIC').slice(0, 40),
        subject: subject ? String(subject).slice(0, 255) : null,
        status: String(status || 'FAILED').slice(0, 20),
        errorMessage: errorMessage ? String(errorMessage).slice(0, 1000) : null,
      },
    });
  } catch (err) {
    console.warn('No se pudo registrar PortalEmailLog:', err.message);
    return null;
  }
}

export async function recordPortalEmailLogsBatch(tenantPrisma, logs = []) {
  if (!tenantPrisma?.portalEmailLog || !Array.isArray(logs) || logs.length === 0) return 0;
  const rows = logs.map((l) => ({
    id: crypto.randomUUID(),
    employeeId: l.employeeId || null,
    recipientEmail: String(l.recipientEmail || '').slice(0, 191),
    template: String(l.template || 'GENERIC').slice(0, 40),
    subject: l.subject ? String(l.subject).slice(0, 255) : null,
    status: String(l.status || 'FAILED').slice(0, 20),
    errorMessage: l.errorMessage ? String(l.errorMessage).slice(0, 1000) : null,
  }));
  const CHUNK = 200;
  let total = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const slice = rows.slice(i, i + CHUNK);
    try {
      if (typeof tenantPrisma.portalEmailLog.createMany === 'function') {
        const res = await tenantPrisma.portalEmailLog.createMany({ data: slice });
        total += Number(res?.count ?? slice.length);
      } else {
        for (const r of slice) {
          await tenantPrisma.portalEmailLog.create({ data: r });
          total += 1;
        }
      }
    } catch (err) {
      console.warn('No se pudo registrar lote PortalEmailLog:', err?.message || err);
    }
  }
  return total;
}

/**
 * Ejecuta un conjunto de tareas SMTP/async con concurrencia acotada (workers).
 * Nunca aborta todo el lote si una tarea individual falla.
 */
export async function sendMailBatch(tasks = [], { concurrency = 5 } = {}) {
  const list = Array.isArray(tasks) ? tasks : [];
  if (list.length === 0) return [];
  const limit = Math.max(1, Math.min(Number(concurrency) || 5, list.length));
  const results = new Array(list.length);
  let cursor = 0;

  const worker = async () => {
    while (cursor < list.length) {
      const idx = cursor;
      cursor += 1;
      try {
        results[idx] = await list[idx]();
      } catch (err) {
        results[idx] = { status: 'FAILED', errorMessage: err?.message || 'Error inesperado en envío' };
      }
    }
  };

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}

/**
 * Envía un correo electrónico vía SMTP (nodemailer) o aplica fallback seguro DEV_LOGGED fuera de producción.
 * Nunca lanza excepciones si falla SMTP: devuelve { status: 'SENT' | 'DEV_LOGGED' | 'FAILED', errorMessage }.
 */
export async function sendMail({ to, subject, html, text, replyTo = null, bcc = null }) {
  if (!to || !String(to).includes('@')) {
    return { status: 'FAILED', errorMessage: 'Dirección de correo destinatario inválida' };
  }

  const transporter = getTransporter();
  if (!transporter) {
    if (env.NODE_ENV !== 'production') {
      console.info(`[MAIL DEV_LOGGED] To: ${to} | Subject: ${subject}`);
      return { status: 'DEV_LOGGED', errorMessage: 'SMTP no configurado (registrado en modo desarrollo)' };
    }
    return { status: 'FAILED', errorMessage: 'Servidor SMTP no configurado en producción' };
  }

  try {
    await transporter.sendMail({
      from: env.SMTP_FROM,
      to,
      subject,
      html,
      text,
      ...(replyTo ? { replyTo } : {}),
      ...(bcc ? { bcc } : {}),
    });
    return { status: 'SENT', errorMessage: null };
  } catch (err) {
    console.warn('Error al enviar correo SMTP:', err.message);
    return { status: 'FAILED', errorMessage: err.message || 'Error desconocido al enviar SMTP' };
  }
}
