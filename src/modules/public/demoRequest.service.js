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

function buildDemoRequestEmail(data) {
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

export async function submitDemoRequest(payload) {
  if (payload.website && String(payload.website).trim().length > 0) {
    return { status: 'HONEYPOT_IGNORED' };
  }

  const mail = buildDemoRequestEmail(payload);
  const result = await sendMail({
    to: env.DEMO_REQUEST_EMAIL,
    replyTo: mail.replyTo,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
  });

  if (env.NODE_ENV === 'production' && result.status === 'FAILED') {
    const err = new Error(
      `En este momento no pudimos procesar tu solicitud. Escribinos directamente a ${env.DEMO_REQUEST_EMAIL}.`
    );
    err.status = 503;
    throw err;
  }

  return { status: result.status };
}
