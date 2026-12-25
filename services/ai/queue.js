function crearColaAI({ config, filtro, llm, tts, emit }) {
  const colaRegalos = [];
  const followsPendientes = [];
  const colaChat = [];

  const seguidoresSesion = new Set();
  const cooldownUsuario = new Map(); // uid -> timestamp último chat

  let procesando = false;
  let timerFollows = null;
  let activo = process.env.AI_ENABLED !== 'false';

  function marcarSeguidor(uid) {
    if (uid) seguidoresSesion.add(String(uid).toLowerCase());
  }

  function esSeguidor(uid, esFollowerEvento) {
    if (esFollowerEvento === true) {
      marcarSeguidor(uid);
      return true;
    }
    return Boolean(uid && seguidoresSesion.has(String(uid).toLowerCase()));
  }

  function encolarRegalo({ uniqueId, nickname, esGrande = false }) {
    if (!activo) return;
    const nombre = filtro.limpiarNombre(nickname, uniqueId);
    colaRegalos.push({
      tipo: 'gift',
      nombre,
      esGrande: Boolean(esGrande),
      creadoEn: Date.now()
    });
    // Evitar que se dispare la memoria si llega una lluvia gigante
    if (colaRegalos.length > 20) colaRegalos.shift();
    agendar();
  }

  function encolarFollow({ uniqueId, nickname }) {
    if (!activo || !config.agradecerFollows) return;
    marcarSeguidor(uniqueId);
    const nombre = filtro.limpiarNombre(nickname, uniqueId);
    if (!followsPendientes.includes(nombre)) {
      followsPendientes.push(nombre);
    }
    if (followsPendientes.length >= 4) {
      if (timerFollows) {
        clearTimeout(timerFollows);
        timerFollows = null;
      }
      agendar();
    } else if (!timerFollows) {
      timerFollows = setTimeout(() => {
        timerFollows = null;
        agendar();
      }, 6000);
    }
  }

  function encolarChat({ uniqueId, nickname, comment, isFollower }) {
    if (!activo) return;
    const comentarioCrudo = String(comment || '').trim();
    if (!comentarioCrudo) return;

    if (config.responderChatSoloSeguidores && !esSeguidor(uniqueId, isFollower)) {
      return;
    }

    if (filtro.contieneProhibida(comentarioCrudo)) return;

    const claveUid = String(uniqueId || nickname || '').toLowerCase();
    const ahora = Date.now();
    const ultimo = cooldownUsuario.get(claveUid) || 0;
    if (claveUid && ahora - ultimo < config.cooldownChatMs) return;

    const comentarioVoz = filtro.limpiarParaVoz(comentarioCrudo, 120);
    if (comentarioVoz.length < 2) return;

    if (claveUid) cooldownUsuario.set(claveUid, ahora);
    const nombre = filtro.limpiarNombre(nickname, uniqueId);

    colaChat.push({
      tipo: 'chat',
      nombre,
      comentarioVoz,
      creadoEn: ahora
    });
    if (colaChat.length > 10) colaChat.shift();
    agendar();
  }

  function siguienteLote() {
    if (colaRegalos.length > 0) {
      return colaRegalos.shift();
    }
    if (followsPendientes.length > 0 && !timerFollows) {
      const nombres = followsPendientes.splice(0, 4);
      return { tipo: 'follow', nombres, creadoEn: Date.now() };
    }
    const ahora = Date.now();
    while (colaChat.length > 0) {
      const item = colaChat.shift();
      if (ahora - item.creadoEn <= config.ttlChatMs) {
        return item;
      }
    }
    return null;
  }

  function agendar() {
    if (procesando || !activo) return;
    setImmediate(procesarSiguiente);
  }

  async function procesarSiguiente() {
    if (procesando || !activo) return;
    const lote = siguienteLote();
    if (!lote) return;

    procesando = true;
    try {
      const respuesta = await llm.generarRespuesta(lote);
      const audio = await tts.sintetizar(respuesta.texto);

      if (config.depurar) {
        console.log(`[AI] (${lote.tipo} | ${respuesta.fuente}) -> ${respuesta.texto}`);
      }

      emit('ai:speak', {
        id: Date.now(),
        tipo: lote.tipo,
        texto: respuesta.texto,
        audioBase64: audio?.audioBase64 || null,
        mime: audio?.mime || 'audio/mpeg',
        sinAudio: !audio?.audioBase64
      });
    } catch (err) {
      if (config.depurar) {
        console.error('[AI] Error procesando lote:', err.message);
      }
    } finally {
      procesando = false;
      if (
        colaRegalos.length > 0 ||
        (followsPendientes.length > 0 && !timerFollows) ||
        colaChat.length > 0
      ) {
        setImmediate(procesarSiguiente);
      }
    }
  }

  function setActivo(estado) {
    activo = Boolean(estado);
    emit('ai:status', { activo });
  }

  return {
    encolarRegalo,
    encolarFollow,
    encolarChat,
    marcarSeguidor,
    setActivo,
    getEstado: () => ({
      activo,
      procesando,
      pendientes: {
        regalos: colaRegalos.length,
        follows: followsPendientes.length,
        chat: colaChat.length
      },
      tts: tts.getStats()
    })
  };
}

module.exports = { crearColaAI };