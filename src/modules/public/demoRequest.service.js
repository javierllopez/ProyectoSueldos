import env from '../../config/env.js';
import { sendMail } from '../../services/mailer.service.js';

const PROFILE_LABELS = {
  PYME_RRHH: 'PyME / Equipo de RR. HH.',
  ESTUDIO_CONTABLE: 'Estudio contable',
};

function stripHeaderControls(value) {
  return String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildDemoRequestEmail(data) {
  const fullName = stripHeaderControls(data.fullName);
  const email = stripHeaderControls(data.email);
  const organization = stripHeaderControls(data.organization);
  const profileLabel = PROFILE_LABELS[data.profile] || data.profile;
  const phone = stripHeaderControls(data.phone) || 'No informado';
  const message = String(data.message || '').trim() || 'Sin comentarios adicionales.';

  const subject = `Nueva solicitud de demo — ${organization} (${profileLabel})`;
  const html = `<!DOCTYPE html>
<html lang="es">
<body style="margin:0;padding:24px;background:#F4F7F6;font-family:Inter,Arial,sans-serif;color:#2D3748;">
  <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
    <div style="background:#0F1E36;color:#FFFFFF;padding:24px;">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#42B883;font-weight:700;">Nómina Activa · Landing Page</div>
      <h1 style="margin:8px 0 0 0;font-size:20px;font-weight:700;color:#FFFFFF;">Nueva solicitud de demo</h1>
    </div>
    <div style="padding:24px;">
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <tr><td style="padding:8px 0;color:#4A5568;width:160px;"><strong>Nombre:</strong></td><td style="padding:8px 0;color:#0F1E36;">${escapeHtml(fullName)}</td></tr>
        <tr><td style="padding:8px 0;color:#4A5568;"><strong>Email laboral:</strong></td><td style="padding:8px 0;color:#14854E;">${escapeHtml(email)}</td></tr>
        <tr><td style="padding:8px 0;color:#4A5568;"><strong>Empresa / Estudio:</strong></td><td style="padding:8px 0;color:#0F1E36;">${escapeHtml(organization)}</td></tr>
        <tr><td style="padding:8px 0;color:#4A5568;"><strong>Perfil:</strong></td><td style="padding:8px 0;color:#0F1E36;">${escapeHtml(profileLabel)}</td></tr>
        <tr><td style="padding:8px 0;color:#4A5568;"><strong>Teléfono:</strong></td><td style="padding:8px 0;color:#0F1E36;">${escapeHtml(phone)}</td></tr>
      </table>
      <div style="margin-top:16px;padding:16px;background:#F4F7F6;border:1px solid #E2E8F0;border-radius:8px;">
        <div style="font-size:12px;font-weight:700;color:#4A5568;text-transform:uppercase;margin-bottom:8px;">Comentario</div>
        <div style="font-size:14px;color:#2D3748;white-space:pre-wrap;line-height:1.5;">${escapeHtml(message)}</div>
      </div>
    </div>
    <div style="padding:16px 24px;background:#F4F7F6;border-top:1px solid #E2E8F0;font-size:12px;color:#4A5568;">
      Enviado desde el formulario público de solicitud de demo de Nómina Activa. Respondé directamente a este correo para contactar al solicitante.
    </div>
  </div>
</body>
</html>`;

  const text = [
    'Nueva solicitud de demo — Nómina Activa',
    `Nombre: ${fullName}`,
    `Email laboral: ${email}`,
    `Empresa / Estudio: ${organization}`,
    `Perfil: ${profileLabel}`,
    `Teléfono: ${phone}`,
    `Comentario: ${message}`,
  ].join('\n');

  return { subject, html, text, replyTo: email };
}

export function buildDemoRequestConfirmationEmail(data) {
  const fullName = stripHeaderControls(data.fullName);
  const organization = stripHeaderControls(data.organization);
  const profileLabel = PROFILE_LABELS[data.profile] || data.profile;
  const contactEmail = stripHeaderControls(env.DEMO_REQUEST_EMAIL);

  const subject = 'Recibimos tu solicitud de demo — Nómina Activa';
  const html = `<!DOCTYPE html>
<html lang="es">
<body style="margin:0;padding:24px;background:#F4F7F6;font-family:Inter,Arial,sans-serif;color:#2D3748;">
  <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
    <div style="background:#0F1E36;color:#FFFFFF;padding:24px;">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#42B883;font-weight:700;">Nómina Activa</div>
      <h1 style="margin:8px 0 0 0;font-size:20px;font-weight:700;color:#FFFFFF;">Recibimos tu solicitud de demo</h1>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;color:#2D3748;">
      <p style="margin:0 0 12px 0;">Hola <strong style="color:#0F1E36;">${escapeHtml(fullName)}</strong>,</p>
      <p style="margin:0 0 12px 0;">Gracias por escribirnos. Confirmamos que recibimos correctamente tu solicitud de demo para <strong style="color:#0F1E36;">${escapeHtml(organization)}</strong> (${escapeHtml(profileLabel)}).</p>
      <p style="margin:0 0 16px 0;">Nuestro equipo se va a poner en contacto con vos a la brevedad para coordinar una demostración de 20 minutos adaptada a la operación de tu empresa o estudio.</p>
      <div style="padding:14px 16px;background:#F4F7F6;border:1px solid #E2E8F0;border-left:4px solid #14854E;border-radius:8px;font-size:13px;color:#4A5568;">
        Si necesitás sumar algún detalle o preferís escribirnos directamente, podés responder a este correo o contactarnos en <a href="mailto:${escapeHtml(contactEmail)}" style="color:#14854E;font-weight:600;text-decoration:none;">${escapeHtml(contactEmail)}</a>.
      </div>
      <p style="margin:16px 0 0 0;">Saludos,<br><strong style="color:#0F1E36;">Equipo Nómina Activa</strong></p>
    </div>
    <div style="padding:16px 24px;background:#F4F7F6;border-top:1px solid #E2E8F0;font-size:12px;color:#4A5568;">
      Si no realizaste esta solicitud, podés ignorar este correo.
    </div>
  </div>
</body>
</html>`;

  const text = [
    `Hola ${fullName},`,
    '',
    `Gracias por escribirnos. Confirmamos que recibimos correctamente tu solicitud de demo para ${organization} (${profileLabel}).`,
    'Nuestro equipo se va a poner en contacto con vos a la brevedad para coordinar una demostración de 20 minutos adaptada a la operación de tu empresa o estudio.',
    '',
    `Si necesitás sumar algún detalle, podés responder a este correo o escribirnos a ${contactEmail}.`,
    '',
    'Saludos,',
    'Equipo Nómina Activa',
    '',
    'Si no realizaste esta solicitud, podés ignorar este correo.',
  ].join('\n');

  return { subject, html, text, replyTo: contactEmail };
}

export async function submitDemoRequest(payload) {
  if (payload.website && String(payload.website).trim().length > 0) {
    return { status: 'HONEYPOT_IGNORED', confirmationStatus: 'HONEYPOT_IGNORED' };
  }

  const internalBcc =
    env.SMTP_USER &&
    env.SMTP_USER.includes('@') &&
    env.SMTP_USER.trim().toLowerCase() !== env.DEMO_REQUEST_EMAIL.trim().toLowerCase()
      ? env.SMTP_USER.trim()
      : null;

  const mail = buildDemoRequestEmail(payload);
  const result = await sendMail({
    to: env.DEMO_REQUEST_EMAIL,
    replyTo: mail.replyTo,
    bcc: internalBcc,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
  });

  if (env.NODE_ENV === 'production' && result.status === 'FAILED') {
    const err = new Error(
      `En este momento no pudimos procesar tu solicitud. Escribinos directamente a ${env.DEMO_REQUEST_EMAIL}.`
    );
    err.status = 503;
    err.expose = true;
    throw err;
  }

  let confirmationStatus = 'SKIPPED';
  try {
    const confirmMail = buildDemoRequestConfirmationEmail(payload);
    const confirmRes = await sendMail({
      to: stripHeaderControls(payload.email),
      replyTo: confirmMail.replyTo,
      subject: confirmMail.subject,
      html: confirmMail.html,
      text: confirmMail.text,
    });
    confirmationStatus = confirmRes.status;
  } catch (err) {
    confirmationStatus = 'FAILED';
    console.warn('No se pudo enviar correo de confirmación de demo al solicitante:', err?.message || err);
  }

  return { status: result.status, confirmationStatus };
}
