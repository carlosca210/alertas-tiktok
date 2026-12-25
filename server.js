const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');
const { WebcastPushConnection } = require('tiktok-live-connector');

const app = express();
const server = http.createServer(app);

// 🔑 DEFINIR TU CONTRASEÑA
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "RichixAdmin2026";

// 🆔 GENERAR UN ID ÚNICO CADA VEZ QUE SE LEVANTA O REINICIA EL SERVIDOR
const SERVER_INSTANCE_ID = Math.random().toString(36).substring(2) + Date.now().toString(36);

function generarToken(password) {
    return Buffer.from(`${password}:${SERVER_INSTANCE_ID}`).toString('base64');
}

function validarToken(token) {
    if (!token) return false;
    const tokenValido = generarToken(ADMIN_PASSWORD);
    return token === tokenValido;
}

app.use(express.json());

// 📁 SERVIR CARPETA ESTÁTICA CON RUTA ABSOLUTA (CORREGIDO PARA RENDER / LINUX)
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

// Ruta pública principal (Alertas para OBS)
app.get('/', (req, res) => {
    if (req.query.screen === 'pixel') {
        return res.sendFile(path.join(__dirname, 'public', 'pixel.html'));
    }
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Endpoint de Login
app.post('/api/login', (req, res) => {
    const { password } = req.body;
    if (password === ADMIN_PASSWORD) {
        return res.json({ success: true, token: generarToken(ADMIN_PASSWORD) });
    }
    return res.status(401).json({ success: false, message: 'Contraseña incorrecta' });
});

// Endpoint para verificar si la sesión sigue vigente (misma ejecución de servidor)
app.post('/api/verify-token', (req, res) => {
    const { token } = req.body;
    if (validarToken(token)) {
        return res.json({ valid: true });
    }
    return res.status(401).json({ valid: false });
});

// Ruta para el Panel de Control (Protegida)
app.get('/control.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'control.html'));
});

app.get('/ai-overlay', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'ai-overlay.html'));
});

const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST"] }
});

// implementación de asistente ia
const { cargarConfig } = require('./services/ai/config');
const { crearFiltro } = require('./services/ai/filter');
const { crearLLM } = require('./services/ai/llm');
const { crearTTS } = require('./services/ai/tts');
const { crearColaAI } = require('./services/ai/queue');

const aiConfig = cargarConfig();
const aiFiltro = crearFiltro(aiConfig);
const aiLLM = crearLLM(aiConfig, aiFiltro);
const aiTTS = crearTTS(aiConfig);
const aiCola = crearColaAI({
    config: aiConfig,
    filtro: aiFiltro,
    llm: aiLLM,
    tts: aiTTS,
    emit: (evento, data) => {
        if (evento === 'ai:speak') {
            console.log('🔊 ai:speak -> tieneAudio:', Boolean(data && data.audioBase64), 'texto:', data?.texto);
        }
        io.emit(evento, data);
    }
});

let aiVolume = 0.8; // 80% por defecto

// 📁 LIBRERÍA DINÁMICA EN MEMORIA
let dynamicLibrary = {
    "alert_1": { giftName: "White Rose", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792904898/rosa.webm", volumen: 0.15, duracion: 5, screen: "screen4", activo: false },
    "alert_2": { giftName: "Doughnut", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792904844/dona.webm", volumen: 0.15, duracion: 4, screen: "screen4", activo: false },
    "alert_3": { giftName: "GG", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901664/gg.webm", volumen: 0.15, duracion: 6, screen: "screen4", activo: false },
    "alert_4": { giftName: "Rosa", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792904978/rosa-grande.webm", volumen: 0.15, duracion: 8, screen: "screen4", activo: false },
    "alert_5": { giftName: "Finger Heart", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792905095/corazon-coreano.webm", volumen: 0.15, duracion: 5, screen: "screen4", activo: false },
    //alertas mujeres
    "alert_6": { giftName: "White Rose", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792903424/rosa-blanca-m.webm", volumen: 0.1, duracion: 11, screen: "screen1", activo:true },
    "alert_7": { giftName: "GG", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901666/gg-m.webm", volumen: 0.25, duracion: 9, screen: "screen1", activo:true },
    "alert_8": { giftName: "Finger Heart", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901637/corazon-coreano-m.webm", volumen: 0.1, duracion: 11, screen: "screen1", activo:true },
    "alert_9": { giftName: "Rosa", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901636/rosa-grande-m.webm", volumen: 0.1, duracion: 9, screen: "screen1", activo:true },
    "alert_10": { giftName: "Doughnut", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901665/dona-m.webm", volumen: 0.1, duracion: 9, screen: "screen1", activo:true },
    //alertas hombres
    "alert_11": { giftName: "Ice Cream Cone", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901665/helado.webm", volumen: 0.5, duracion: 9, screen: "screen2", activo:true },
    "alert_12": { giftName: "It's corn", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901637/choclo.webm", volumen: 0.1, duracion: 11, screen: "screen2", activo:true },
    "alert_13": { giftName: "BFF Necklace", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901642/collar-osos.webm", volumen: 0.2, duracion: 11, screen: "screen2", activo:true },
    "alert_14": { giftName: "Capybara", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901647/capibara.webm", volumen: 0.1, duracion: 14, screen: "screen2", activo:true },
    "alert_15": { giftName: "Coconut", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792904577/palmera.webm", volumen: 0.15, duracion: 14, screen: "screen2", activo:true },
    //alertas mujeres mas
    "alert_16": { giftName: "Cap", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792902028/gorra.webm", volumen: 0.25, duracion: 14, screen: "screen3", activo:true },
    "alert_17": { giftName: "Paper Crane", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901648/cisne-azul.webm", volumen: 0.15, duracion: 10, screen: "screen3", activo:true },
    "alert_18": { giftName: "Hand Heart", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901655/corazon-en-manos.webm", volumen: 0.25, duracion: 10, screen: "screen3", activo:true },
    "alert_19": { giftName: "Sunglasses", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901652/gafas.webm", volumen: 0.20, duracion: 11, screen: "screen3", activo:true },
    "alert_20": { giftName: "Corgi", archivo: "https://res.cloudinary.com/uflbmdxy/video/upload/v1792901648/corgi.webm", volumen: 0.25, duracion: 16, screen: "screen3", activo:true }
};

const PIXEL_CONFIG_PATH = path.join(__dirname, 'pixel-config.json');

let pixelState = {
    percent: 0,
    remainingSeconds: 0,
    durationEnabled: true,
    secondsPerPercent: 10,
    rules: {
        "It's corn": 1,
        "Heart Me": 5,
        "BFF Necklace": 10,
        "Capybara": 30,
        "White Rose": -1,
        "Finger Heart": -5,
        "Rosa": -10,
        "Doughnut": -30
    }
};

function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

function loadPixelState() {
    try {
        if (fs.existsSync(PIXEL_CONFIG_PATH)) {
            const parsed = JSON.parse(fs.readFileSync(PIXEL_CONFIG_PATH, 'utf8'));
            pixelState = {
                ...pixelState,
                ...parsed,
                percent: clamp(Number(parsed.percent) || 0, 0, 100),
                remainingSeconds: Math.max(0, Number(parsed.remainingSeconds) || 0),
                secondsPerPercent: clamp(Number(parsed.secondsPerPercent) || 10, 1, 120),
                rules: parsed.rules && typeof parsed.rules === 'object' ? parsed.rules : pixelState.rules
            };
        }
    } catch (err) {
        console.error('Error cargando pixel-config.json:', err.message);
    }
}

function savePixelState() {
    try {
        fs.writeFileSync(PIXEL_CONFIG_PATH, JSON.stringify(pixelState, null, 2));
    } catch (err) {
        console.error('Error guardando pixel-config.json:', err.message);
    }
}

function emitPixelState() {
    io.emit('pixel-state', {
        percent: pixelState.percent,
        remainingSeconds: pixelState.remainingSeconds,
        durationEnabled: pixelState.durationEnabled,
        secondsPerPercent: pixelState.secondsPerPercent,
        rules: pixelState.rules
    });
}

function getPixelCapSeconds() {
    return 100 * (Number(pixelState.secondsPerPercent) || 10);
}

function syncPercentWithRemaining() {
    if (!pixelState.durationEnabled) return;
    const capSeconds = getPixelCapSeconds();

    if (pixelState.remainingSeconds <= 0) {
        pixelState.remainingSeconds = 0;
        pixelState.percent = 0;
        return;
    }

    if (pixelState.remainingSeconds > capSeconds) {
        pixelState.percent = 100;
        return;
    }

    // De 1000s (100 * secondsPerPercent) hacia abajo, el % acompaña la caída
    pixelState.percent = clamp(
        Math.round((pixelState.remainingSeconds / capSeconds) * 100),
        0,
        100
    );
}

function applyPixelDelta(deltaPercent) {
    const delta = Number(deltaPercent);
    if (!Number.isFinite(delta) || delta === 0) return;

    if (!pixelState.durationEnabled) {
        pixelState.percent = clamp(pixelState.percent + delta, 0, 100);
        if (pixelState.percent === 0) pixelState.remainingSeconds = 0;
        savePixelState();
        emitPixelState();
        return;
    }

    const capSeconds = getPixelCapSeconds();
    const timeDelta = delta * pixelState.secondsPerPercent;
    pixelState.remainingSeconds = Math.max(0, pixelState.remainingSeconds + timeDelta);

    if (delta > 0) {
        // Sube porcentaje hasta 100% y acumula segundos (incluso > 1000s)
        pixelState.percent = clamp(pixelState.percent + delta, 0, 100);
        if (pixelState.remainingSeconds > capSeconds) {
            pixelState.percent = 100;
        }
    } else {
        // Regalo que reduce: si sigue > 1000s queda en 100%; si <= 1000s se acopla al tiempo
        syncPercentWithRemaining();
    }

    if (pixelState.remainingSeconds === 0) {
        pixelState.percent = 0;
    }

    savePixelState();
    emitPixelState();
}

loadPixelState();

setInterval(() => {
    if (!pixelState.durationEnabled) return;
    if (pixelState.percent <= 0 && pixelState.remainingSeconds <= 0) return;

    if (pixelState.remainingSeconds > 0) {
        pixelState.remainingSeconds = Math.max(0, pixelState.remainingSeconds - 1);
        syncPercentWithRemaining();
        if (pixelState.remainingSeconds === 0) {
            savePixelState();
        }
        emitPixelState();
    }
}, 1000);

let tiktokConn;

// Control de eventos de regalos procesados para prevenir duplicados de red
const tiktokMsgIds = new Set();
const MAX_TIKTOK_MSG_IDS = 200;

io.on('connection', (socket) => {
    console.log('✅ Cliente conectado al socket:', socket.id);

    // 1. Enviar la configuración actual al cliente recién conectado
    socket.emit('update-library', dynamicLibrary);

    socket.emit('ai:status', {
        activo: aiCola.getEstado().activo,
        volume: aiVolume
    });

    emitPixelState();

    socket.on('pixel-adjust', (data = {}) => {
        if (!validarToken(data.token)) return;
        applyPixelDelta(Number(data.delta) || 0);
    });

    socket.on('pixel-reset', (data = {}) => {
        if (!validarToken(data.token)) return;
        pixelState.percent = 0;
        pixelState.remainingSeconds = 0;
        savePixelState();
        emitPixelState();
    });

    socket.on('pixel-config', (data = {}) => {
        if (!validarToken(data.token)) return;

        if (typeof data.durationEnabled === 'boolean') {
            pixelState.durationEnabled = data.durationEnabled;
            if (!pixelState.durationEnabled) {
                pixelState.remainingSeconds = 0;
            } else if (pixelState.percent > 0 && pixelState.remainingSeconds === 0) {
                pixelState.remainingSeconds = pixelState.percent * pixelState.secondsPerPercent;
            }
        }

        if (data.secondsPerPercent !== undefined) {
            pixelState.secondsPerPercent = clamp(Number(data.secondsPerPercent) || 10, 1, 120);
        }

        if (data.rules && typeof data.rules === 'object') {
            const cleanRules = {};
            for (const [gift, val] of Object.entries(data.rules)) {
                const name = String(gift || '').trim();
                const num = Number(val);
                if (name && Number.isFinite(num) && num !== 0) {
                    cleanRules[name] = clamp(num, -100, 100);
                }
            }
            pixelState.rules = cleanRules;
        }

        savePixelState();
        emitPixelState();
    });

    // 2. Guardar cambios emitidos desde control.html
    socket.on('save-library', (data) => {
        const token = typeof data === 'object' ? data.token : null;
        if (!validarToken(token)) return;

        if (data.library) {
            dynamicLibrary = data.library;
            console.log("🔄 Configuración de alertas actualizada desde el panel.");
            // Transmitir la librería actualizada a todas las pantallas abiertas
            io.emit('update-library', dynamicLibrary);
        }
    });

    socket.on('set-tiktok-user', (data) => {
        const username = typeof data === 'object' ? data.username : data;
        const token = typeof data === 'object' ? data.token : null;

        if (!validarToken(token)) {
            return socket.emit('status', { msg: '⛔ Acceso denegado: Token inválido', color: 'red' });
        }

        console.log(`🔍 Intentando conectar a TikTok: ${username}`);
        
        if (tiktokConn) {
            tiktokConn.removeAllListeners();
            try { tiktokConn.disconnect(); } catch (e) {}
            tiktokConn = null;
        }

        tiktokConn = new WebcastPushConnection(username, {
            signApiKey: process.env.EULERSTREAM_API_KEY
        });
        
        tiktokConn.on('gift', (data) => {
            // 1. Manejo de Rachas (Combos de regalos)
            // Si el regalo es de racha (giftType === 1) y aún no termina (repeatEnd es false),
            // ignoramos el conteo intermedio para procesar solo el total final.
            if (data.giftType === 1 && !data.repeatEnd) {
                return;
            }

            // 2. Determinar la cantidad enviada
            const cantidad = data.repeatCount || 1;

            // 3. Generar ID único para evitar duplicados por mala red de TikTok
            const uniqueEventId = data.msgId || `${data.userId}_${data.giftId}_${data.timestamp || Date.now()}`;

            if (tiktokMsgIds.has(uniqueEventId)) {
                console.warn(`⚠️ Evento de regalo duplicado ignorado [ID: ${uniqueEventId}]`);
                return;
            }

            // Guardar en el conjunto de IDs procesados
            tiktokMsgIds.add(uniqueEventId);
            if (tiktokMsgIds.size > MAX_TIKTOK_MSG_IDS) {
                const primerId = tiktokMsgIds.values().next().value;
                tiktokMsgIds.delete(primerId);
            }

            console.log(`🎁 REGALO RECIBIDO: "${data.giftName}" x${cantidad} por ${data.uniqueId}`);

            //asistente ia
            aiCola.encolarRegalo({
                uniqueId: data.uniqueId,
                nickname: data.nickname,
                esGrande: (data.diamondCount || 0) >= 100 || cantidad >= 5
            });

            if (data.giftName && Object.prototype.hasOwnProperty.call(pixelState.rules, data.giftName)) {
                const totalDelta = Number(pixelState.rules[data.giftName]) * cantidad;
                console.log(`🟦 Pixelado por "${data.giftName}" x${cantidad}: ${totalDelta > 0 ? '+' : ''}${totalDelta}%`);
                applyPixelDelta(totalDelta);
            }

            // 4. Disparar alertas asociadas a todas las tarjetas que tengan este regalo
            Object.keys(dynamicLibrary).forEach(alertId => {
                const config = dynamicLibrary[alertId];
                if (config.giftName === data.giftName) {

                    // 🛑 VALIDACIÓN: Si la alerta está desactivada (activo: false), la ignoramos
                    if (config.activo === false) {
                        console.log(`⚠️ Alerta "${alertId}" (${config.giftName}) omitida porque está desactivada.`);
                        return;
                    }
                    
                    // Emitir la alerta 'cantidad' veces a la cola de OBS
                    for (let i = 0; i < cantidad; i++) {
                        io.emit('show-alert', { 
                            gift: data.giftName,
                            alertId: alertId,
                            msgId: `${uniqueEventId}_${alertId}_${i}`,
                            config: config
                        });
                    }

                }
            });
        });

        tiktokConn.on('chat', (data) => {
            console.log(`💬 Chat de ${data.uniqueId}: ${data.comment}`);
            aiCola.encolarChat({
                uniqueId: data.uniqueId,
                nickname: data.nickname,
                comment: data.comment,
                isFollower: Boolean(data.isFollower)
            });
        });

        tiktokConn.on('follow', (data) => {
            aiCola.encolarFollow({
                uniqueId: data.uniqueId,
                nickname: data.nickname
            });
        });

        tiktokConn.on('error', (err) => {
            console.error("⚠️ Error en TikTok Conn:", err);
        });

        tiktokConn.connect().then(state => {
            console.log(`✅ Conectado al Live de ${username}`);
            socket.emit('status', { msg: `Conectado a ${username}`, color: 'green' });
        }).catch(err => {
            console.error("❌ Error de conexión:", err);
            socket.emit('status', { msg: `Error: ${err.message}`, color: 'red' });
        });
    });

    socket.on('test-alert', (data) => {
        let giftName = "";
        let token = null;

        if (typeof data === 'object' && data !== null) {
            giftName = data.gift;
            token = data.token;
        } else if (typeof data === 'string') {
            giftName = data;
        }

        if (!validarToken(token)) {
            console.warn("⛔ Intento no autorizado");
            return;
        }

        if (typeof giftName === 'object' && giftName !== null) {
            giftName = giftName.gift || "";
        }

        console.log(`📡 Simulando regalo manual: "${giftName}"`);

        Object.keys(dynamicLibrary).forEach(alertId => {
            const config = dynamicLibrary[alertId];
            if (config.giftName === giftName) {

                // 🛑 VALIDACIÓN TAMBIÉN EN PRUEBAS MANUALES
                if (config.activo === false) {
                    console.log(`⚠️ Alerta de prueba "${alertId}" omitida porque está desactivada.`);
                    return;
                }

                io.emit('show-alert', { 
                    gift: giftName,
                    alertId: alertId,
                    msgId: `${Date.now()}_${alertId}`,
                    config: config
                });
            }
        });
    });

    socket.on('stop-alerts', (data) => {
        const token = typeof data === 'object' ? data.token : null;

        if (!validarToken(token)) {
            return;
        }

        console.log("🛑 Orden recibida: Deteniendo y limpiando cola de alertas.");
        io.emit('force-stop-alerts');
    });

    socket.on('ai-toggle', (data = {}) => {
        if (!validarToken(data.token)) return;
        const nuevoEstado = Boolean(data.activo);
        aiCola.setActivo(nuevoEstado);
        io.emit('ai:status', { activo: nuevoEstado, volume: aiVolume });
    });

    socket.on('ai-volume', (data = {}) => {
        if (!validarToken(data.token)) return;
        const vol = Number(data.volume);
        if (!Number.isFinite(vol)) return;
        aiVolume = clamp(vol, 0, 1);
        io.emit('ai:volume', { volume: aiVolume });
    });

    socket.on('test-ai', (data = {}) => {
        if (!validarToken(data.token)) return;
        console.log('🧪 test-ai recibido:', data.tipo, 'activo:', aiCola.getEstado().activo);
        const tipo = data.tipo || 'chat';
        if (tipo === 'gift') {
            aiCola.encolarRegalo({
                uniqueId: data.uniqueId || 'test_user',
                nickname: data.nickname || 'CarlosTest',
                esGrande: Boolean(data.esGrande)
            });
        } else if (tipo === 'follow') {
            aiCola.encolarFollow({
                uniqueId: data.uniqueId || 'test_follow',
                nickname: data.nickname || 'ReclutaUno'
            });
        } else {
            aiCola.encolarChat({
                uniqueId: data.uniqueId || 'test_follower',
                nickname: data.nickname || 'SeguidorTest',
                comment: data.comment || 'qué estrategia recomiendas hoy',
                isFollower: true
            });
        }
    });
});

const PORT = process.env.PORT || 10000;
server.listen(PORT, () => {
    console.log(`🚀 Servidor listo en puerto ${PORT}`);
});