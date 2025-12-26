/**
 * Google Sheets Service
 * Integración con Google Sheets API para registro de movimientos
 */

const { google } = require('googleapis');

// Configuración
const SPREADSHEET_ID = process.env.SPREADSHEET_ID;
const SHEET_MOVIMIENTOS = 'Movimientos';
const SHEET_RESUMEN = 'Resumen';

// Cliente de Sheets (se inicializa en init())
let sheets = null;

/**
 * Inicializa el cliente de Google Sheets con Service Account
 */
async function init() {
    try {
        const auth = new google.auth.GoogleAuth({
            credentials: {
                client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
                private_key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
            },
            scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });

        sheets = google.sheets({ version: 'v4', auth });
        console.log('✅ Google Sheets API inicializada correctamente');

        return true;
    } catch (error) {
        console.error('❌ Error al inicializar Google Sheets:', error.message);
        throw error;
    }
}

/**
 * Inserta un movimiento en la hoja 'Movimientos'
 * @param {Object} data - Datos del movimiento
 * @param {string} data.fecha - Fecha del movimiento
 * @param {string} data.descripcion - Descripción
 * @param {number} data.montoBS - Monto en bolívares
 * @param {number} data.montoUSD - Monto en dólares
 * @param {number} data.tasaBCV - Tasa BCV del día
 * @param {string} data.categoria - Personal o Negocio
 * @param {number} data.diezmoPagadoUSD - Diezmo pagado (si aplica)
 * @param {number} data.ofrendaUSD - Ofrenda (si aplica)
 * @param {string} data.referencia - Referencia de la transacción
 * @param {string} data.linkCapture - Link a la captura (si existe)
 */
async function appendMovimiento(data) {
    if (!sheets) {
        await init();
    }

    const {
        fecha,
        descripcion,
        montoBS,
        montoUSD,
        tasaBCV,
        categoria,
        diezmoPagadoUSD = 0,
        ofrendaUSD = 0,
        referencia = '',
        linkCapture = '',
    } = data;

    // Preparar fila con las 10 columnas
    const row = [
        fecha,           // A: Fecha
        descripcion,     // B: Descripción
        montoBS,         // C: Monto BS
        montoUSD,        // D: Monto USD
        tasaBCV,         // E: Tasa BCV
        categoria,       // F: Categoría
        diezmoPagadoUSD, // G: Diezmo Pagado USD
        ofrendaUSD,      // H: Ofrenda USD
        referencia,      // I: Referencia
        linkCapture,     // J: Link Capture
    ];

    try {
        const response = await sheets.spreadsheets.values.append({
            spreadsheetId: SPREADSHEET_ID,
            range: `${SHEET_MOVIMIENTOS}!A:J`,
            valueInputOption: 'USER_ENTERED',
            insertDataOption: 'INSERT_ROWS',
            requestBody: {
                values: [row],
            },
        });

        console.log(`✅ Movimiento registrado en fila ${response.data.updates.updatedRange}`);
        return response.data;

    } catch (error) {
        console.error('❌ Error al insertar movimiento:', error.message);
        throw new Error(`Error al registrar en Sheets: ${error.message}`);
    }
}

/**
 * Obtiene el saldo pendiente de la hoja 'Resumen'
 * Lee las celdas B5 (USD) y B6 (BS calculado)
 * @returns {Promise<{saldoUSD: number, saldoBS: number}>}
 */
async function getSaldoPendiente() {
    if (!sheets) {
        await init();
    }

    try {
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId: SPREADSHEET_ID,
            range: `${SHEET_RESUMEN}!B5:B6`,
        });

        const values = response.data.values || [['0'], ['0']];

        // Parsear valores (pueden tener formato de moneda)
        const parseValue = (val) => {
            if (!val) return 0;
            const cleaned = String(val)
                .replace(/[^0-9.,-]/g, '')
                .replace(',', '.');
            return parseFloat(cleaned) || 0;
        };

        const saldoUSD = parseValue(values[0]?.[0]);
        const saldoBS = parseValue(values[1]?.[0]);

        return { saldoUSD, saldoBS };

    } catch (error) {
        console.error('❌ Error al obtener saldo pendiente:', error.message);
        throw new Error(`Error al leer saldo: ${error.message}`);
    }
}

/**
 * Verifica la conexión con Google Sheets
 */
async function testConnection() {
    if (!sheets) {
        await init();
    }

    try {
        const response = await sheets.spreadsheets.get({
            spreadsheetId: SPREADSHEET_ID,
        });

        console.log(`✅ Conectado a: "${response.data.properties.title}"`);
        return true;

    } catch (error) {
        console.error('❌ Error de conexión con Sheets:', error.message);
        throw error;
    }
}

module.exports = {
    init,
    appendMovimiento,
    getSaldoPendiente,
    testConnection,
};
