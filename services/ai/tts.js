
const crypto = require('crypto');

const MAX_CACHE_ENTRIES = 30;
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_BUFFER_BYTES = 512 * 1024;
const TTS_TIMEOUT_MS = 20000;

function crearTTS(config) {
  const cache = new Map();

  let bytesTotales = 0;
  let fallosConsecutivos = 0;
  let pausaHasta = 0;
  let EdgeTTS = null;

  // Cargar la biblioteca una sola vez.
  function cargarModulo() {
    if (EdgeTTS) return EdgeTTS;

    const modulo = require('node-edge-tts');

    if (typeof modulo.EdgeTTS !== 'function') {
      throw new Error('No se pudo cargar node-edge-tts');
    }

    EdgeTTS = modulo.EdgeTTS;

    return EdgeTTS;
  }

  // Obtener el idioma a partir de la voz.
  function obtenerIdioma(voz) {
    const partes = voz.split('-');

    if (partes.length >= 2) {
      return `${partes[0]}-${partes[1]}`;
    }

    return 'es-BO';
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

      if (item) {
        bytesTotales -= item.bytes;
      }

      cache.delete(primeraClave);
    }
  }

  function claveCache(texto) {
    return crypto
      .createHash('sha1')
      .update(
        `${config.voz}|${config.velocidad}|${config.tono}|${texto}`
      )
      .digest('hex');
  }

  function guardarEnCache(clave, audioBase64, bytes) {
    if (bytes > MAX_BUFFER_BYTES) return;

    const anterior = cache.get(clave);

    if (anterior) {
      bytesTotales -= anterior.bytes;
      cache.delete(clave);
    }

    cache.set(clave, {
      audioBase64,
      venceEn: Date.now() + CACHE_TTL_MS,
      bytes
    });

    bytesTotales += bytes;
    limpiarCache();
  }

  // Generar audio neuronal directamente desde Node.js.
  async function sintetizarDirectamente(texto) {
    const TTS = cargarModulo();

    const voz = config.voz || 'es-BO-MarceloNeural';
    const idioma = obtenerIdioma(voz);

    const tts = new TTS({
      voice: voz,
      lang: idioma,
      rate: config.velocidad || '+2%',
      pitch: config.tono || '+0Hz',
      outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
      saveSubtitles: false,
      timeout: TTS_TIMEOUT_MS
    });

    const fragmentos = [];
    let bytesTotalesAudio = 0;

    // Recibir los fragmentos MP3.
    for await (const fragmento of tts.streamAudio(texto)) {
      if (!Buffer.isBuffer(fragmento)) {
        continue;
      }

      fragmentos.push(fragmento);
      bytesTotalesAudio += fragmento.length;
    }

    if (fragmentos.length === 0 || bytesTotalesAudio === 0) {
      throw new Error('Edge TTS no devolvió audio');
    }

    return Buffer.concat(fragmentos, bytesTotalesAudio);
  }

  async function sintetizar(texto) {
    const limpio = String(texto || '').trim();

    if (!limpio) return null;

    const ahora = Date.now();
    limpiarCache(ahora);

    const clave = claveCache(limpio);

    // 1. Buscar audio en caché.
    const cached = cache.get(clave);

    if (cached && cached.venceEn > ahora) {
      cache.delete(clave);
      cache.set(clave, cached);

      console.log('[AI/TTS] Audio obtenido de caché.');

      return {
        audioBase64: cached.audioBase64,
        mime: 'audio/mpeg',
        desdeCache: true
      };
    }

    // 2. Comprobar pausa por errores anteriores.
    if (pausaHasta > ahora) {
      console.warn('[AI/TTS] Síntesis temporalmente pausada.');
      return null;
    }

    try {
      // 3. Generar audio mediante node-edge-tts.
      const audioBuffer = await sintetizarDirectamente(limpio);

      fallosConsecutivos = 0;
      pausaHasta = 0;

      const audioBase64 = audioBuffer.toString('base64');

      // 4. Guardar audio en caché.
      guardarEnCache(
        clave,
        audioBase64,
        audioBuffer.length
      );

      console.log(
        `[AI/TTS] Audio neuronal generado: ${audioBuffer.length} bytes.`
      );

      return {
        audioBase64,
        mime: 'audio/mpeg',
        desdeCache: false
      };

    } catch (err) {
      fallosConsecutivos += 1;

      const esperaSeg = Math.min(
        300,
        15 * 2 ** Math.min(fallosConsecutivos - 1, 4)
      );

      pausaHasta = Date.now() + esperaSeg * 1000;

      console.error(
        `[AI/TTS] Error: ${err.message}. Reintento disponible en ${esperaSeg}s.`
      );

      return null;
    }
  }

  return {
    sintetizar,

    getStats: () => ({
      entradasCache: cache.size,
      bytesTotales,
      fallosConsecutivos,
      pausaHasta
    })
  };
}

module.exports = { crearTTS };
