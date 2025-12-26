# FinanzasFamily Bot 🏦💱

Bot de gestión financiera bimoneda (USD/BS) para WhatsApp que conecta **Evolution API** con **Google Sheets** y **Gemini 1.5 Flash**.

## 🚀 Características

- **Análisis Inteligente**: Usa Gemini 1.5 Flash para procesar texto e imágenes (capturas de pago)
- **Conversión Bimoneda**: Convierte automáticamente entre USD y BS usando la tasa oficial del BCV
- **Registro Automático**: Inserta movimientos en Google Sheets con 10 columnas
- **Categorización**: Identifica categoría (Personal/Negocio) y tipo (Gasto/Diezmo/Ofrenda)
- **Saldo en Tiempo Real**: Responde con saldo pendiente actualizado

## 📁 Estructura del Proyecto

```
FinanzasFamily/
├── server.js           # Servidor Express y webhook
├── services/
│   ├── bcv.js          # Scraping tasa BCV
│   ├── gemini.js       # Integración Gemini 1.5 Flash
│   └── sheets.js       # Google Sheets API
├── package.json
├── .env.example
└── .gitignore
```

## ⚙️ Configuración

### 1. Clonar y configurar variables de entorno

```bash
cp .env.example .env
# Editar .env con tus credenciales
```

### 2. Obtener credenciales necesarias

#### API Key de Gemini
1. Ir a [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Crear una nueva API Key
3. Copiarla a `GEMINI_API_KEY` en `.env`

#### Service Account de Google Sheets
1. Ir a [Google Cloud Console](https://console.cloud.google.com)
2. Crear o seleccionar un proyecto
3. Habilitar "Google Sheets API"
4. Ir a "IAM & Admin" → "Service Accounts"
5. Crear una nueva Service Account
6. Generar y descargar la clave JSON
7. Copiar `client_email` a `GOOGLE_SERVICE_ACCOUNT_EMAIL`
8. Copiar `private_key` a `GOOGLE_PRIVATE_KEY`
9. **IMPORTANTE**: Compartir tu hoja de cálculo con el email de la Service Account

#### Evolution API
1. Copiar la URL de tu instancia a `EVOLUTION_API_URL`
2. Copiar tu API Key a `EVOLUTION_API_KEY`
3. Copiar el nombre de la instancia a `EVOLUTION_INSTANCE`

### 3. Instalar dependencias y ejecutar

```bash
npm install
npm start
```

## 🌐 Deploy en Render

1. Subir código a GitHub
2. Conectar repositorio con [Render](https://render.com)
3. Configurar variables de entorno
4. El keep-alive automático evita que la instancia duerma

## 📡 Webhook de Evolution API

Configurar en Evolution API:
- **URL**: `https://tu-app.onrender.com/webhook`
- **Evento**: `MESSAGES_UPSERT`

## 💬 Uso

Envía mensajes al grupo "Finanzas Family" con:

**Texto:**
```
Gasto personal de 50 USD en mercado
Diezmo de 100$
Pago negocio 500 BS cliente
```

**Imagen:**
- Captura de transferencia bancaria
- Screenshot de pago móvil

El bot responderá con:
```
✅ Registrado

📝 Compra en supermercado
💰 50.00 USD (14567.62 BS)
📊 Tasa BCV: 291.35
🏷️ Personal | Gasto

💳 Saldo pendiente: 150.00 USD (43702.86 BS a la tasa de hoy)
```

## 📊 Columnas en Google Sheets

| Columna | Descripción |
|---------|-------------|
| A | Fecha |
| B | Descripción |
| C | Monto BS |
| D | Monto USD |
| E | Tasa BCV |
| F | Categoría |
| G | Diezmo Pagado USD |
| H | Ofrenda USD |
| I | Referencia |
| J | Link Capture |

## 🛠️ Tecnologías

- Node.js + Express
- @google/generative-ai (Gemini 1.5 Flash)
- googleapis (Google Sheets API)
- axios + cheerio (Scraping BCV)
