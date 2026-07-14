/**
 * yourls-service.js — Módulo cliente para el proxy YOURLS
 *
 * Uso:
 *   import { obtenerEnlaceCorto } from './yourls-service.js';
 *
 *   const resultado = await obtenerEnlaceCorto('https://ejemplo.com', 'mi-alias');
 *   if (resultado.ok) {
 *     console.log(resultado.shortUrl); // "https://ite.so/mi-alias"
 *   } else {
 *     console.warn(resultado.error);   // Mensaje amigable para el usuario
 *   }
 *
 * Arquitectura:
 *   Este módulo es 100% independiente de la interfaz (no toca el DOM).
 *   Se puede reutilizar tanto en la web app (Vite) como en la extensión
 *   de Chrome sin modificación alguna.
 *
 * CORS:
 *   En Vercel, las Serverless Functions servidas bajo /api/* comparten
 *   el mismo origen que el frontend desplegado, por lo que las peticiones
 *   fetch son same-origin y no requieren cabeceras CORS adicionales.
 *   En el contexto de la extensión de Chrome, el manifest.json declara
 *   los permisos de host necesarios, evitando también restricciones CORS.
 */

// ─── Configuración ──────────────────────────────────────────────
// La URL base se puede sobreescribir para desarrollo local o testing.
const API_ENDPOINT = '/api/generar-enlace';

// Tiempo máximo de espera del lado del cliente (ms)
const CLIENT_TIMEOUT_MS = 15_000;

// Mensaje genérico cuando el servicio no responde correctamente.
// Se usa cuando YOURLS_SECRET es placeholder o el backend está caído.
const FALLBACK_ERROR_MSG = 'Servicio de acortador temporalmente inactivo. Tu QR se generará con la URL original.';

// ─── Función principal ──────────────────────────────────────────

/**
 * Solicita una URL corta al proxy de Vercel (/api/generar-enlace).
 *
 * @param {string}  urlLarga  — La URL destino que se desea acortar.
 * @param {string} [keyword]  — Alias personalizado (opcional).
 * @returns {Promise<{ ok: boolean, shortUrl?: string, error?: string }>}
 *
 * Siempre resuelve (nunca lanza). El campo `ok` indica si la operación
 * fue exitosa. Si falla, `error` contiene un mensaje apto para el usuario.
 */
export async function obtenerEnlaceCorto(urlLarga, keyword) {
  // ── Validación temprana en el cliente ──────────────────────────
  if (!urlLarga || typeof urlLarga !== 'string') {
    return { ok: false, error: 'No se proporcionó una URL válida.' };
  }

  try {
    new URL(urlLarga);
  } catch {
    return { ok: false, error: 'La URL proporcionada no tiene un formato válido.' };
  }

  // ── Petición al backend ───────────────────────────────────────
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

    const body = { urlLarga };
    if (keyword && typeof keyword === 'string' && keyword.trim().length > 0) {
      body.keyword = keyword.trim();
    }

    const response = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    // ── Parsear respuesta ─────────────────────────────────────
    let data;
    try {
      data = await response.json();
    } catch {
      // El backend no devolvió JSON válido
      return { ok: false, error: FALLBACK_ERROR_MSG };
    }

    // Éxito
    if (response.ok && data.shortUrl) {
      return { ok: true, shortUrl: data.shortUrl };
    }

    // Error controlado del backend (keyword duplicado, auth inválida, etc.)
    // HTTP 503 indica que el secret es placeholder o YOURLS no autentica
    if (response.status === 503) {
      return { ok: false, error: FALLBACK_ERROR_MSG };
    }

    return { ok: false, error: data.error || 'No se pudo acortar la URL.' };

  } catch (err) {
    // ── Errores de red / timeout ──────────────────────────────
    if (err.name === 'AbortError') {
      return {
        ok: false,
        error: 'La solicitud tardó demasiado. Verifica tu conexión e intenta de nuevo.',
      };
    }

    // fetch() falla si no hay red o el servidor está caído
    console.warn('[yourls-service] Error de red:', err.message);
    return { ok: false, error: FALLBACK_ERROR_MSG };
  }
}
