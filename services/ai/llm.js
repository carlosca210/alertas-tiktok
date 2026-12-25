const FRASES_REGALO = [
  'Excelente suministro, {nombre}. Lo anotaré en el expediente clasificado.',
  'Recibido el apoyo, {nombre}. El pelotón te lo agradece, sigue en posición.',
  '{nombre}, buen movimiento táctico. Gracias por ese refuerzo en la misión.'
];

const FRASES_FOLLOW = [
  'Bienvenido al pelotón, {nombres}. Mantén los ojos abiertos.',
  'Nuevo recluta en base: {nombres}. Acomódate y disfruten la operación.'
];

const FRASES_CHAT = [
  'Buen punto, {nombre}. Lo evaluaré en la próxima ronda táctica.',
  'Recibido tu reporte, {nombre}. Seguimos en frecuencia.'
];

function unirNombres(nombres = []) {
  const v = nombres.slice(0, 4);
  if (v.length === 1) return v[0];
  return `${v.slice(0, -1).join(', ')} y ${v[v.length - 1]}`;
}

function crearLLM(config, filtro) {
  const proveedores = [];

  if (process.env.GEMINI_KEY) {
    for (const modelo of config.geminiModelos || []) {
      proveedores.push({
        nombre: `Gemini (${modelo})`,
        url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
        key: process.env.GEMINI_KEY,
        modelo,
        descansoHasta: 0,
        fallos: 0
      });
    }
  }

  if (process.env.GROQ_KEY) {
    proveedores.push({
      nombre: `Groq (${config.groqModelo})`,
      url: 'https://api.groq.com/openai/v1/chat/completions',
      key: process.env.GROQ_KEY,
      modelo: config.groqModelo,
      descansoHasta: 0,
      fallos: 0
    });
  }

  function respuestaRespaldo(lote) {
    if (lote.tipo === 'gift') {
      const frase = FRASES_REGALO[Math.floor(Math.random() * FRASES_REGALO.length)];
      return frase.replace('{nombre}', lote.nombre);
    }
    if (lote.tipo === 'follow') {
      const frase = FRASES_FOLLOW[Math.floor(Math.random() * FRASES_FOLLOW.length)];
      return frase.replace('{nombres}', unirNombres(lote.nombres));
    }
    const frase = FRASES_CHAT[Math.floor(Math.random() * FRASES_CHAT.length)];
    return frase.replace('{nombre}', lote.nombre);
  }

  function construirMensajes(lote) {
    let evento = '';
    if (lote.tipo === 'gift') {
      const escala = lote.esGrande ? 'un gran apoyo' : 'un apoyo pequeño';
      evento = `${lote.nombre} te envió ${escala}. Agradécele por su nombre SIN mencionar el nombre específico de ningún regalo.`;
    } else if (lote.tipo === 'follow') {
      evento = `Nuevos seguidores en el live: ${unirNombres(lote.nombres)}. Dales la bienvenida.`;
    } else {
      evento = `El seguidor ${lote.nombre} dijo: "${lote.comentarioVoz}". Respóndele en máximo 2 frases cortas sin repetir su nombre al inicio salvo que sea necesario.`;
    }

    return [
      { role: 'system', content: config.personalidad },
      {
        role: 'user',
        content: `${evento}\nEscribe únicamente tu respuesta final entre <respuesta> y </respuesta>.`
      }
    ];
  }

  function armarTextoVoz(lote, respuestaDante) {
    if (lote.tipo === 'chat') {
      const intro = `${lote.nombre} dice ${lote.comentarioVoz}`;
      return intro ? `${intro}. ${respuestaDante}` : respuestaDante;
    }
    return respuestaDante;
  }

  async function generarRespuesta(lote) {
    const ahora = Date.now();
    const mensajes = construirMensajes(lote);

    for (const p of proveedores) {
      if (p.descansoHasta > ahora) continue;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);

      try {
        const res = await fetch(p.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${p.key}`
          },
          body: JSON.stringify({
            model: p.modelo,
            messages: mensajes,
            max_tokens: 180,
            temperature: 0.85
          }),
          signal: controller.signal
        });
        clearTimeout(timeout);

        if (res.status === 429) {
          p.fallos += 1;
          const pausaMs = p.fallos >= 3 ? 30 * 60 * 1000 : 60 * 1000;
          p.descansoHasta = Date.now() + pausaMs;
          continue;
        }

        if (!res.ok) {
          p.fallos += 1;
          p.descansoHasta = Date.now() + Math.min(300, 20 * 2 ** (p.fallos - 1)) * 1000;
          continue;
        }

        const data = await res.json();
        const crudo = data?.choices?.[0]?.message?.content || '';
        const limpio = filtro.extraerRespuesta(crudo);

        if (!limpio || filtro.contieneProhibida(limpio)) continue;

        p.fallos = 0;
        return {
          texto: armarTextoVoz(lote, limpio),
          respuestaDante: limpio,
          fuente: p.nombre
        };
      } catch {
        clearTimeout(timeout);
        p.fallos += 1;
        p.descansoHasta = Date.now() + 60 * 1000;
      }
    }

    const respaldo = respuestaRespaldo(lote);
    return {
      texto: armarTextoVoz(lote, respaldo),
      respuestaDante: respaldo,
      fuente: 'plantilla-local'
    };
  }

  return { generarRespuesta };
}

module.exports = { crearLLM };