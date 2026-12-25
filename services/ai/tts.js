const crypto = require('crypto');

const MAX_CACHE_ENTRIES = 30;
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_BUFFER_BYTES = 512 * 1024; // 512 KB por audio

function crearTTS(config) {
  const cache = new Map(); // clave -> { audioBase64, venceEn, bytes }
  let bytesTotales = 0;
  let fallosConsecutivos = 0;
  let pausaHasta = 0;
  let moduloTTS = null;

  async function cargarModulo() {
    if (moduloTTS) return moduloTTS;
    const mod = await import('edge-tts-universal');
    moduloTTS = mod.UniversalEdgeTTS || mod.EdgeTTS || mod.default;
    return moduloTTS;
  }

  function limpiarCache(ahora = Date.now()) {
    for (const [clave, item] of cache.entries()) {
      if (item.venceEn <= ahora) {
        bytesTotales -= item.bytes;
        cache.delete(clave);
      }
    }
    while (cache.size > MAX_CACHE_ENTRIES) {
      const primeraClave = cache.keys().next().value;
      const item = cache.get(primeraClave);
      if (item) bytesTotales -= item.bytes;
      cache.delete(primeraClave);
    }
  }

  function claveCache(texto) {
    return crypto
      .createHash('sha1')
      .update(`${config.voz}|${config.velocidad}|${config.tono}|${texto}`)
      .digest('hex');
  }

  async function sintetizar(texto) {
    const limpio = String(texto || '').trim();
    if (!limpio) return null;

    const ahora = Date.now();
    limpiarCache(ahora);

    const clave = claveCache(limpio);
    const cached = cache.get(clave);
    if (cached && cached.venceEn > ahora) {
      // Refrescar orden LRU simple
      cache.delete(clave);
      cache.set(clave, cached);
      return { audioBase64: cached.audioBase64, mime: 'audio/mpeg', desdeCache: true };
    }

    if (pausaHasta > ahora) {
      return null;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const EdgeTTS = await cargarModulo();
      const tts = new EdgeTTS(limpio, config.voz, {
        rate: config.velocidad,
        pitch: config.tono
      });

      const resultado = await Promise.race([
        tts.synthesize(),
        new Promise((_, reject) => {
          controller.signal.addEventListener('abort', () =>
            reject(new Error('TTS timeout'))
          );
        })
      ]);

      clearTimeout(timer);

      const audioBuffer = Buffer.isBuffer(resultado?.audio)
        ? resultado.audio
        : resultado instanceof ArrayBuffer
          ? Buffer.from(resultado)
          : resultado?.audioBuffer
            ? Buffer.from(resultado.audioBuffer)
            : null;

      if (!audioBuffer || audioBuffer.length === 0) {
        throw new Error('TTS sin audio');
      }

      fallosConsecutivos = 0;
      pausaHasta = 0;

      const audioBase64 = audioBuffer.toString('base64');

      if (audioBuffer.length <= MAX_BUFFER_BYTES) {
        cache.set(clave, {
          audioBase64,
          venceEn: Date.now() + CACHE_TTL_MS,
          bytes: audioBuffer.length
        });
        bytesTotales += audioBuffer.length;
        limpiarCache();
      }

      return { audioBase64, mime: 'audio/mpeg', desdeCache: false };
    } catch (err) {
      clearTimeout(timer);
      fallosConsecutivos += 1;
      const esperaSeg = Math.min(300, 15 * 2 ** Math.min(fallosConsecutivos - 1, 4));
      pausaHasta = Date.now() + esperaSeg * 1000;
      console.warn(`[AI/TTS] Fallo (${err.message}). Pausa ${esperaSeg}s.`);
      return null;
    }
  }

  return { sintetizar, getStats: () => ({ entradasCache: cache.size, bytesTotales, pausaHasta }) };
}

module.exports = { crearTTS };