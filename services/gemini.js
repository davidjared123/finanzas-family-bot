/**
 * Gemini Service
 * Análisis de mensajes e imágenes con Gemini 1.5 Flash
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');

// Inicializar cliente de Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Prompt del sistema para extracción de datos financieros
const SYSTEM_PROMPT = `Eres un asistente de finanzas personales. Tu tarea es analizar mensajes o imágenes de capturas de pago y extraer información financiera estructurada.

IMPORTANTE: Debes responder ÚNICAMENTE con un JSON válido, sin texto adicional, sin markdown, sin bloques de código.

Extrae la siguiente información:
- monto: número decimal del monto de la transacción
- moneda_original: "BS" si es bolívares, "USD" si es dólares
- categoria: "Personal" o "Negocio" (infiere según el contexto)
- tipo_operacion: "Gasto", "Diezmo" o "Ofrenda" (por defecto "Gasto" si no se especifica)
- referencia: número de referencia o confirmación si existe, de lo contrario null
- descripcion: breve descripción del gasto/movimiento

Reglas:
1. Si el mensaje menciona "diezmo", el tipo_operacion es "Diezmo"
2. Si el mensaje menciona "ofrenda", el tipo_operacion es "Ofrenda"
3. Si menciona trabajo, negocio, empresa, cliente = categoria "Negocio"
4. Si menciona personal, casa, familia, mercado, comida = categoria "Personal"
5. Los montos en imágenes de capturas bancarias venezolanas suelen estar en BS
6. Si ves "Bs." o "VES" = moneda BS
7. Si ves "$" o "USD" = moneda USD

Responde SOLO con el JSON, ejemplo:
{"monto":150.50,"moneda_original":"USD","categoria":"Personal","tipo_operacion":"Gasto","referencia":"123456","descripcion":"Compra en supermercado"}`;

/**
 * Analiza un mensaje de texto y extrae datos financieros
 * @param {string} text - Mensaje de texto a analizar
 * @returns {Promise<Object>} Datos financieros extraídos
 */
async function analyzeMessage(text) {
    try {
        const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

        const result = await model.generateContent([
            SYSTEM_PROMPT,
            `\nMensaje del usuario: ${text}`
        ]);

        const responseText = result.response.text().trim();

        // Intentar parsear el JSON
        return parseGeminiResponse(responseText);

    } catch (error) {
        console.error('❌ Error al analizar mensaje con Gemini:', error.message);
        throw new Error(`Error de Gemini: ${error.message}`);
    }
}

/**
 * Analiza una imagen (captura de pago) y extrae datos financieros
 * @param {Buffer} imageBuffer - Buffer de la imagen
 * @param {string} mimeType - Tipo MIME de la imagen (image/jpeg, image/png, etc.)
 * @returns {Promise<Object>} Datos financieros extraídos
 */
async function analyzeImage(imageBuffer, mimeType) {
    try {
        const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

        // Convertir buffer a base64
        const base64Image = imageBuffer.toString('base64');

        const imagePart = {
            inlineData: {
                data: base64Image,
                mimeType: mimeType || 'image/jpeg',
            },
        };

        const result = await model.generateContent([
            SYSTEM_PROMPT,
            '\nAnaliza esta imagen de captura de pago:',
            imagePart,
        ]);

        const responseText = result.response.text().trim();

        return parseGeminiResponse(responseText);

    } catch (error) {
        console.error('❌ Error al analizar imagen con Gemini:', error.message);
        throw new Error(`Error de Gemini: ${error.message}`);
    }
}

/**
 * Parsea la respuesta de Gemini y valida el JSON
 * @param {string} responseText - Texto de respuesta de Gemini
 * @returns {Object} Datos parseados y validados
 */
function parseGeminiResponse(responseText) {
    // Limpiar posibles bloques de código markdown
    let cleanedResponse = responseText
        .replace(/```json\n?/gi, '')
        .replace(/```\n?/gi, '')
        .trim();

    try {
        const data = JSON.parse(cleanedResponse);

        // Validar campos requeridos
        const requiredFields = ['monto', 'moneda_original', 'categoria', 'tipo_operacion', 'descripcion'];
        for (const field of requiredFields) {
            if (data[field] === undefined) {
                throw new Error(`Campo requerido faltante: ${field}`);
            }
        }

        // Validar tipos
        if (typeof data.monto !== 'number' || data.monto <= 0) {
            throw new Error('Monto debe ser un número positivo');
        }

        if (!['BS', 'USD'].includes(data.moneda_original)) {
            throw new Error('Moneda debe ser BS o USD');
        }

        if (!['Personal', 'Negocio'].includes(data.categoria)) {
            data.categoria = 'Personal'; // Default
        }

        if (!['Gasto', 'Diezmo', 'Ofrenda'].includes(data.tipo_operacion)) {
            data.tipo_operacion = 'Gasto'; // Default
        }

        return data;

    } catch (parseError) {
        console.error('❌ Error al parsear respuesta de Gemini:', responseText);
        throw new Error(`No se pudo parsear la respuesta de Gemini: ${parseError.message}`);
    }
}

module.exports = {
    analyzeMessage,
    analyzeImage,
};
