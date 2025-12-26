/**
 * BCV Rate Service
 * Obtiene la tasa oficial del dólar del Banco Central de Venezuela
 */

const axios = require('axios');
const cheerio = require('cheerio');
const https = require('https');

const BCV_URL = 'https://www.bcv.org.ve';

// Crear agente HTTPS que ignore problemas de certificado
// Necesario porque el BCV tiene problemas con su cadena de certificados
const httpsAgent = new https.Agent({
  rejectUnauthorized: false
});

/**
 * Obtiene la tasa oficial del dólar BCV
 * @returns {Promise<number>} Tasa del dólar en bolívares
 */
async function getTasaBCV() {
  try {
    const response = await axios.get(BCV_URL, {
      httpsAgent,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
      },
      timeout: 15000,
    });

    const $ = cheerio.load(response.data);

    // Buscar el div con id "dolar" que contiene la tasa USD
    const dolarElement = $('#dolar');

    if (dolarElement.length === 0) {
      throw new Error('No se encontró el elemento del dólar en la página del BCV');
    }

    // Extraer el valor de la tasa (está en el strong dentro del div)
    const tasaText = dolarElement.find('strong').text().trim();

    // Limpiar y convertir el texto a número
    // El formato es "XX,XXXXXXXX" (con coma como separador decimal)
    const tasaLimpia = tasaText
      .replace(/\s/g, '')     // Eliminar espacios
      .replace('.', '')        // Eliminar puntos de miles si existen
      .replace(',', '.');      // Cambiar coma por punto para el decimal

    const tasa = parseFloat(tasaLimpia);

    if (isNaN(tasa) || tasa <= 0) {
      throw new Error(`Tasa inválida obtenida: ${tasaText}`);
    }

    console.log(`✅ Tasa BCV obtenida: ${tasa} Bs/USD`);
    return tasa;

  } catch (error) {
    console.error('❌ Error al obtener tasa BCV:', error.message);

    // En caso de error, intentar con un método alternativo
    // o retornar un error para que el usuario lo maneje
    throw new Error(`No se pudo obtener la tasa BCV: ${error.message}`);
  }
}

/**
 * Convierte bolívares a dólares
 * @param {number} montoBS - Monto en bolívares
 * @param {number} tasa - Tasa BCV
 * @returns {number} Monto en dólares
 */
function convertirBSaUSD(montoBS, tasa) {
  return Number((montoBS / tasa).toFixed(2));
}

/**
 * Convierte dólares a bolívares
 * @param {number} montoUSD - Monto en dólares
 * @param {number} tasa - Tasa BCV
 * @returns {number} Monto en bolívares
 */
function convertirUSDaBS(montoUSD, tasa) {
  return Number((montoUSD * tasa).toFixed(2));
}

module.exports = {
  getTasaBCV,
  convertirBSaUSD,
  convertirUSDaBS,
};
