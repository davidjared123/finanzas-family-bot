/**
 * FinanzasFamily Bot - Server Principal
 * Bot de gestión financiera bimoneda (USD/BS)
 * 
 * Conecta Evolution API (WhatsApp) con Google Sheets y Gemini 1.5 Flash
 */

require('dotenv').config();

const express = require('express');
const axios = require('axios');

// Servicios
const { getTasaBCV, convertirBSaUSD, convertirUSDaBS } = require('./services/bcv');
const { analyzeMessage, analyzeImage } = require('./services/gemini');
const { init: initSheets, appendMovimiento, getSaldoPendiente } = require('./services/sheets');

// Configuración
const PORT = process.env.PORT || 3000;
const RENDER_URL = process.env.RENDER_URL;
const EVOLUTION_API_URL = process.env.EVOLUTION_API_URL;
const EVOLUTION_API_KEY = process.env.EVOLUTION_API_KEY;
const EVOLUTION_INSTANCE = process.env.EVOLUTION_INSTANCE;
const WHATSAPP_GROUP_NAME = process.env.WHATSAPP_GROUP_NAME || 'Finanzas Family';

// App Express
const app = express();
app.use(express.json({ limit: '50mb' }));

// =============================================
// KEEP-ALIVE PARA RENDER FREE TIER
// =============================================

function setupKeepAlive() {
    if (!RENDER_URL) {
        console.log('⚠️ RENDER_URL no configurada, keep-alive desactivado');
        return;
    }

    const INTERVAL = 12 * 60 * 1000; // 12 minutos

    setInterval(async () => {
        try {
            await axios.get(`${RENDER_URL}/health`);
            console.log(`🏓 Keep-alive ping enviado a ${new Date().toISOString()}`);
        } catch (error) {
            console.error('❌ Error en keep-alive:', error.message);
        }
    }, INTERVAL);

    console.log(`✅ Keep-alive configurado cada 12 minutos`);
}

// =============================================
// ENDPOINTS
// =============================================

// Health check
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        service: 'FinanzasFamily Bot'
    });
});

// Endpoint raíz
app.get('/', (req, res) => {
    res.json({
        name: 'FinanzasFamily Bot',
        version: '1.0.0',
        description: 'Bot de gestión financiera bimoneda (USD/BS)',
        endpoints: {
            health: '/health',
            webhook: 'POST /webhook'
        }
    });
});

// =============================================
// WEBHOOK DE EVOLUTION API
// =============================================

app.post('/webhook', async (req, res) => {
    try {
        const payload = req.body;

        // Responder inmediatamente para evitar timeout
        res.status(200).json({ received: true });

        // Procesar en background
        processWebhook(payload).catch(err => {
            console.error('❌ Error procesando webhook:', err.message);
        });

    } catch (error) {
        console.error('❌ Error en endpoint webhook:', error.message);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Procesa el payload del webhook
 */
async function processWebhook(payload) {
    // Verificar que sea un evento de mensaje
    if (payload.event !== 'messages.upsert') {
        return;
    }

    const data = payload.data;

    // Verificar que sea un mensaje de grupo
    if (!data?.key?.remoteJid?.includes('@g.us')) {
        return;
    }

    // Verificar que sea del grupo correcto
    const groupName = data?.pushName || '';
    const groupInfo = await getGroupInfo(data.key.remoteJid);

    if (!groupInfo?.subject?.includes(WHATSAPP_GROUP_NAME)) {
        console.log(`📭 Mensaje ignorado: grupo "${groupInfo?.subject}" no coincide con "${WHATSAPP_GROUP_NAME}"`);
        return;
    }

    // Ignorar mensajes propios
    if (data.key.fromMe) {
        return;
    }

    console.log(`📩 Mensaje recibido del grupo "${WHATSAPP_GROUP_NAME}"`);

    // Determinar tipo de mensaje
    const message = data.message;
    let financialData = null;
    let hasImage = false;

    try {
        // Obtener tasa BCV actual
        const tasaBCV = await getTasaBCV();

        // Analizar mensaje con Gemini
        if (message?.imageMessage) {
            // Es una imagen
            hasImage = true;
            const imageBuffer = await downloadMedia(data);
            const mimeType = message.imageMessage.mimetype || 'image/jpeg';
            financialData = await analyzeImage(imageBuffer, mimeType);
        } else if (message?.conversation || message?.extendedTextMessage?.text) {
            // Es texto
            const text = message.conversation || message.extendedTextMessage.text;
            financialData = await analyzeMessage(text);
        } else {
            console.log('📭 Tipo de mensaje no soportado');
            return;
        }

        // Calcular conversión bimoneda
        let montoBS, montoUSD;

        if (financialData.moneda_original === 'BS') {
            montoBS = financialData.monto;
            montoUSD = convertirBSaUSD(montoBS, tasaBCV);
        } else {
            montoUSD = financialData.monto;
            montoBS = convertirUSDaBS(montoUSD, tasaBCV);
        }

        // Preparar datos para Sheets
        const fecha = new Date().toLocaleDateString('es-VE', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });

        const movimiento = {
            fecha,
            descripcion: financialData.descripcion,
            montoBS,
            montoUSD,
            tasaBCV,
            categoria: financialData.categoria,
            diezmoPagadoUSD: financialData.tipo_operacion === 'Diezmo' ? montoUSD : 0,
            ofrendaUSD: financialData.tipo_operacion === 'Ofrenda' ? montoUSD : 0,
            referencia: financialData.referencia || '',
            linkCapture: hasImage ? 'Ver captura en chat' : '',
        };

        // Registrar en Google Sheets
        await appendMovimiento(movimiento);

        // Obtener saldo pendiente actualizado
        const { saldoUSD, saldoBS } = await getSaldoPendiente();

        // Enviar confirmación al grupo
        const confirmMessage = `✅ *Registrado*\n\n` +
            `📝 ${financialData.descripcion}\n` +
            `💰 ${montoUSD.toFixed(2)} USD (${montoBS.toFixed(2)} BS)\n` +
            `📊 Tasa BCV: ${tasaBCV.toFixed(2)}\n` +
            `🏷️ ${financialData.categoria} | ${financialData.tipo_operacion}\n\n` +
            `💳 *Saldo pendiente:* ${saldoUSD.toFixed(2)} USD (${saldoBS.toFixed(2)} BS a la tasa de hoy)`;

        await sendMessage(data.key.remoteJid, confirmMessage);

        console.log('✅ Movimiento procesado y registrado exitosamente');

    } catch (error) {
        console.error('❌ Error procesando mensaje:', error.message);

        // Enviar mensaje de error al grupo
        await sendMessage(
            data.key.remoteJid,
            `❌ Error al procesar: ${error.message}\n\nPor favor, intenta de nuevo o revisa el formato del mensaje.`
        );
    }
}

// =============================================
// FUNCIONES DE EVOLUTION API
// =============================================

/**
 * Obtiene información del grupo
 */
async function getGroupInfo(groupJid) {
    try {
        const response = await axios.get(
            `${EVOLUTION_API_URL}/group/findGroupInfos/${EVOLUTION_INSTANCE}`,
            {
                params: { groupJid },
                headers: { 'apikey': EVOLUTION_API_KEY }
            }
        );
        return response.data;
    } catch (error) {
        console.error('Error obteniendo info del grupo:', error.message);
        return null;
    }
}

/**
 * Descarga media del mensaje
 */
async function downloadMedia(messageData) {
    try {
        const response = await axios.post(
            `${EVOLUTION_API_URL}/chat/getBase64FromMediaMessage/${EVOLUTION_INSTANCE}`,
            {
                message: messageData.message,
                convertToMp4: false
            },
            {
                headers: { 'apikey': EVOLUTION_API_KEY }
            }
        );

        // Convertir base64 a buffer
        return Buffer.from(response.data.base64, 'base64');
    } catch (error) {
        console.error('Error descargando media:', error.message);
        throw new Error('No se pudo descargar la imagen');
    }
}

/**
 * Envía un mensaje al grupo
 */
async function sendMessage(remoteJid, text) {
    try {
        await axios.post(
            `${EVOLUTION_API_URL}/message/sendText/${EVOLUTION_INSTANCE}`,
            {
                number: remoteJid,
                text: text
            },
            {
                headers: { 'apikey': EVOLUTION_API_KEY }
            }
        );
    } catch (error) {
        console.error('Error enviando mensaje:', error.message);
    }
}

// =============================================
// INICIALIZACIÓN
// =============================================

async function start() {
    console.log('🚀 Iniciando FinanzasFamily Bot...');

    // Inicializar Google Sheets
    try {
        await initSheets();
    } catch (error) {
        console.error('⚠️ Error inicializando Sheets (continuando sin conexión):', error.message);
    }

    // Iniciar servidor
    app.listen(PORT, () => {
        console.log(`✅ Servidor corriendo en puerto ${PORT}`);
        console.log(`📡 Webhook disponible en: POST /webhook`);
        console.log(`🎯 Grupo objetivo: "${WHATSAPP_GROUP_NAME}"`);
    });

    // Configurar keep-alive
    setupKeepAlive();
}

// Iniciar aplicación
start().catch(error => {
    console.error('❌ Error fatal al iniciar:', error);
    process.exit(1);
});
