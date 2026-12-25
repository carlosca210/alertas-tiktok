const fs = require('fs');
const path = require('path');

const RUTA_CONFIG = path.join(__dirname, '../../config/configuracion.txt');
const RUTA_PERSONALIDAD = path.join(__dirname, '../../config/personalidad.txt');

function parsearLista(valor = '') {
  return valor
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parsearBool(valor = '', porDefecto = false) {
  const v = valor.trim().toLowerCase();
  if (v === 'si' || v === 'true' || v === '1') return true;
  if (v === 'no' || v === 'false' || v === '0') return false;
  return porDefecto;
}

function cargarConfig() {
  const raw = {};
  if (fs.existsSync(RUTA_CONFIG)) {
    const lineas = fs.readFileSync(RUTA_CONFIG, 'utf8').split(/\r?\n/);
    for (const linea of lineas) {
      const limpia = linea.trim();
      if (!limpia || limpia.startsWith('#')) continue;
      const idx = limpia.indexOf('=');
      if (idx === -1) continue;
      const clave = limpia.slice(0, idx).trim();
      const valor = limpia.slice(idx + 1).trim();
      raw[clave] = valor;
    }
  }

  let personalidad = 'Eres Dante, un estratega táctico bromista. Responde en máximo 2 frases cortas, sin emojis ni asteriscos.';
  if (fs.existsSync(RUTA_PERSONALIDAD)) {
    personalidad = fs.readFileSync(RUTA_PERSONALIDAD, 'utf8').trim();
  }

  return {
    personalidad,
    geminiModelos: parsearLista(raw.GEMINI_MODELOS || 'gemini-3.1-flash-lite, gemini-3.5-flash-lite, gemma-4-31b-it'),
    groqModelo: raw.GROQ_MODELO || 'openai/gpt-oss-120b',
    voz: raw.VOZ || 'es-MX-JorgeNeural',
    velocidad: raw.VELOCIDAD || '+5%',
    tono: raw.TONO || '-2Hz',
    agradecerFollows: parsearBool(raw.AGRADECER_FOLLOWS, true),
    responderChatSoloSeguidores: parsearBool(raw.RESPONDER_CHAT_SOLO_SEGUIDORES, true),
    cooldownChatMs: Math.max(5, Number(raw.COOLDOWN_CHAT_SEG) || 30) * 1000,
    ttlChatMs: Math.max(5, Number(raw.TTL_CHAT_SEG) || 20) * 1000,
    palabrasProhibidas: parsearLista(raw.PALABRAS_PROHIBIDAS),
    palabrasProhibidasNombres: parsearLista(raw.PALABRAS_PROHIBIDAS_EN_NOMBRES),
    palabrasPermitidasNombres: parsearLista(raw.PALABRAS_PERMITIDAS_EN_NOMBRES),
    nombreGenerico: raw.NOMBRE_GENERICO || 'recluta',
    depurar: parsearBool(raw.DEPURAR, false)
  };
}

module.exports = { cargarConfig };