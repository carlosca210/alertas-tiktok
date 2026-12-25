const CAMBIOS_TRAMPA = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a',
  '5': 's', '7': 't', '@': 'a', '$': 's', 'v': 'u'
};

function normalizar(texto = '') {
  let t = String(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  t = t.replace(/[013457@$v]/g, (c) => CAMBIOS_TRAMPA[c] || c);
  return t.replace(/(.)\1+/g, '$1');
}

function crearFiltro(config) {
  const prohibidas = (config.palabrasProhibidas || []).map(normalizar).filter(Boolean);
  const prohibidasNombres = (config.palabrasProhibidasNombres || []).map(normalizar).filter(Boolean);
  const permitidasNombres = (config.palabrasPermitidasNombres || []).map(normalizar).filter(Boolean);
  const nombreGenerico = config.nombreGenerico || 'recluta';

  function contieneProhibida(texto) {
    const t = normalizar(texto);
    return prohibidas.some((p) => {
      const regex = new RegExp(`\\b${p}\\w*`, 'i');
      return regex.test(t);
    });
  }

  function nombreOfensivo(nombre) {
    let pegado = normalizar(nombre).replace(/[^a-z]/g, '');
    for (const permitida of permitidasNombres) {
      pegado = pegado.replaceAll(permitida, '');
    }
    const todas = [...prohibidas, ...prohibidasNombres];
    return todas.some((p) => p.length >= 3 && pegado.includes(p));
  }

  function limpiarNombre(nick, uid) {
    for (const candidato of [nick, uid]) {
      let n = String(candidato || '').normalize('NFKC');
      n = n.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ0-9\s]/g, ' ').replace(/_/g, ' ');
      n = n.replace(/\d{3,}/g, '').replace(/\s+/g, ' ').trim();
      if (n.length >= 2 && !['user', 'usuario'].includes(n.toLowerCase())) {
        const limpio = n.slice(0, 25);
        return nombreOfensivo(limpio) ? nombreGenerico : limpio;
      }
    }
    return nombreGenerico;
  }

  function limpiarParaVoz(texto = '', maxLen = 120) {
    return String(texto)
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/[¿?¡!"'*()\[\]{}]/g, '')
      .replace(/[^\w\s.,;:áéíóúÁÉÍÓÚñÑüÜ-]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  function limpiarRespuesta(texto = '') {
    return String(texto)
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/\*[^*]*\*/g, '')
      .replace(/\([^)]*\)/g, '')
      .replace(/[^\w\s.,;:¡!¿?'áéíóúÁÉÍÓÚñÑüÜ-]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 350);
  }

  function extraerRespuesta(texto = '') {
    const match = String(texto).match(/<respuesta>([\s\S]*?)<\/respuesta>/i);
    if (match) return limpiarRespuesta(match[1]);

    const abiertas = String(texto).split(/<respuesta>/i);
    if (abiertas.length > 1 && abiertas[abiertas.length - 1].trim()) {
      return limpiarRespuesta(abiertas[abiertas.length - 1].replace(/<\/respuesta>/gi, ''));
    }

    return limpiarRespuesta(texto);
  }

  return {
    contieneProhibida,
    limpiarNombre,
    limpiarParaVoz,
    limpiarRespuesta,
    extraerRespuesta,
    nombreGenerico
  };
}

module.exports = { crearFiltro };