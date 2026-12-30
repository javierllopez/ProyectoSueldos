import { submitDemoRequest } from './demoRequest.service.js';

export async function createDemoRequest(req, res) {
  await submitDemoRequest(req.body);
  return res.status(202).json({
    status: 'ok',
    message: 'Recibimos tu solicitud y te enviamos un correo de confirmación. Te vamos a contactar a la brevedad para coordinar la demo.',
  });
}
