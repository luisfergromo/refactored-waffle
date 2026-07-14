/**
 * Vercel Serverless Function — Proxy seguro para YOURLS
 * Ruta desplegada: POST /api/generar-enlace
 *
 * ¿Por qué un proxy?
 *   El token de autenticación (signature) de YOURLS jamás debe exponerse
 *   en el frontend. Esta función lo inyecta server-side desde las
 *   variables de entorno de Vercel (process.env.YOURLS_SECRET).
 *
 * CORS:
 *   Vercel maneja automáticamente las cabeceras CORS para peticiones
 *   del mismo dominio (same-origin). Si en el futuro la extensión de
 *   Chrome necesita llamar a este endpoint desde un origen distinto,
 *   bastará con agregar las cabeceras Access-Control-Allow-Origin aquí.
 */

// Tiempo máximo de espera para la respuesta de YOURLS (ms)
const YOURLS_TIMEOUT_MS = 10_000;

module.exports = async function handler(req, res) {
  // ─── 1. Sólo aceptamos POST ──────────────────────────────────
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido. Usa POST.' });
  }

  // ─── 2. Validación del cuerpo de la petición ─────────────────
  const { urlLarga, keyword } = req.body ?? {};

  if (!urlLarga || typeof urlLarga !== 'string') {
    return res.status(400).json({ error: 'Falta el parámetro "urlLarga" o no es válido.' });
  }

  // Validación básica de formato URL
  try {
    new URL(urlLarga);
  } catch {
    return res.status(400).json({ error: 'La URL proporcionada no tiene un formato válido.' });
  }

  // ─── 3. Verificar que el secret esté configurado ─────────────
  const secret = process.env.YOURLS_SECRET;
  if (!secret) {
    // Log interno para el desarrollador, no exponer detalles al cliente
    console.error('[generar-enlace] YOURLS_SECRET no está configurada en las variables de entorno.');
    return res.status(503).json({
      error: 'El servicio de acortador no está configurado. Contacta al administrador.',
    });
  }

  // ─── 4. Construir la URL de consulta a YOURLS ────────────────
  const yourlsUrl = new URL('https://ite.so/yourls-api.php');
  yourlsUrl.searchParams.set('signature', secret);
  yourlsUrl.searchParams.set('action', 'shorturl');
  yourlsUrl.searchParams.set('format', 'json');
  yourlsUrl.searchParams.set('url', urlLarga);

  if (keyword && typeof keyword === 'string' && keyword.trim().length > 0) {
    yourlsUrl.searchParams.set('keyword', keyword.trim());
  }

  // ─── 5. Llamada a YOURLS con timeout de protección ───────────
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), YOURLS_TIMEOUT_MS);

    const yourlsResponse = await fetch(yourlsUrl.toString(), {
      method: 'GET',
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    // YOURLS puede devolver HTTP 200 incluso en errores lógicos,
    // así que siempre parseamos el body para inspeccionar `status`.
    let data;
    try {
      data = await yourlsResponse.json();
    } catch {
      return res.status(502).json({
        error: 'YOURLS devolvió una respuesta no válida (no es JSON).',
      });
    }

    // ─── 6. Interpretar la respuesta de YOURLS ───────────────
    if (data.shorturl) {
      return res.status(200).json({ shortUrl: data.shorturl });
    }

    // Mapear errores comunes de YOURLS a mensajes amigables
    const yourlsMsg = (data.message || '').toLowerCase();

    if (yourlsMsg.includes('already exists') || yourlsMsg.includes('keyword already')) {
      return res.status(409).json({
        error: `El alias "${keyword}" ya está en uso. Prueba con otro o deja el campo vacío.`,
      });
    }

    if (yourlsMsg.includes('please log in') || yourlsMsg.includes('invalid') || data.statusCode === 403) {
      console.error('[generar-enlace] Autenticación rechazada por YOURLS:', data.message);
      return res.status(503).json({
        error: 'Servicio de acortador temporalmente inactivo.',
      });
    }

    // Error genérico de YOURLS
    return res.status(400).json({
      error: data.message || 'YOURLS rechazó la solicitud sin motivo conocido.',
    });

  } catch (err) {
    // Errores de red / timeout
    if (err.name === 'AbortError') {
      return res.status(504).json({
        error: 'El servidor de enlaces tardó demasiado en responder. Intenta de nuevo.',
      });
    }

    console.error('[generar-enlace] Error inesperado:', err);
    return res.status(500).json({
      error: 'Error interno al conectar con el servidor de enlaces.',
    });
  }
}