# 📱 QR Studio Pro

**Generador avanzado de códigos QR con enlaces cortos dinámicos, impulsado por YOURLS y protegido con Vercel Serverless Functions.**

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fluisfergromo%2Frefactored-waffle&env=YOURLS_SECRET&envDescription=Token%20de%20autenticaci%C3%B3n%20de%20YOURLS%20(signature).%20Cons%C3%BAltalo%20en%20tu%20panel%20YOURLS%20%E2%86%92%20Tools.&project-name=qr-studio-pro)

---

## ✨ ¿Qué es QR Studio Pro?

QR Studio Pro es una herramienta web que permite generar códigos QR personalizados de calidad profesional. Soporta múltiples formatos de datos y se integra con una instancia propia de [YOURLS](https://yourls.org/) para generar **enlaces cortos dinámicos** que se incrustan directamente en el QR.

### 🔒 ¿Cómo se protege el token?

El token de autenticación de YOURLS **nunca se expone al navegador**. Una Vercel Serverless Function actúa como proxy seguro:

```
┌──────────┐       POST /api/generar-enlace       ┌──────────────────┐       GET + signature       ┌─────────────┐
│ Frontend │  ──────────────────────────────────►  │ Vercel Function  │  ──────────────────────►  │   YOURLS    │
│ (browser)│  ◄──────────────────────────────────  │ (server-side)    │  ◄──────────────────────  │  (ite.so)   │
└──────────┘       { shortUrl: "..." }             └──────────────────┘       { shorturl }        └─────────────┘
```

El frontend solo conoce la ruta `/api/generar-enlace`. La credencial (`YOURLS_SECRET`) vive exclusivamente en las variables de entorno de Vercel.

---

## 🚀 Despliegue rápido (1 clic)

Haz clic en el botón de arriba **"Deploy with Vercel"**. Se te pedirá configurar la variable de entorno `YOURLS_SECRET` durante el proceso.

---

## 🛠️ Instalación manual (3 pasos)

### 1. Clona el repositorio

```bash
git clone https://github.com/luisfergromo/refactored-waffle.git
cd refactored-waffle
npm install
```

### 2. Configura tu token de YOURLS

```bash
cp .env.example .env
```

Abre `.env` y pega tu **Signature Token**. Lo encuentras en:

> **Panel de YOURLS → Tools → Secure passwordless API call → signature**

### 3. Despliega en Vercel

```bash
npx vercel --prod
```

O conecta el repositorio desde el [dashboard de Vercel](https://vercel.com/dashboard) y agrega `YOURLS_SECRET` en **Settings → Environment Variables**.

Para desarrollo local:

```bash
npm run dev
```

---

## 🎨 Características

| Funcionalidad | Descripción |
|---|---|
| **Multi-formato** | URL, WiFi, WhatsApp y vCard |
| **Personalización visual** | Colores, formas de puntos (suavizados, círculos, cuadrados) y marcos con etiquetas |
| **Logotipos** | Drag & drop con recorte circular (Cropper.js) y remoción automática de fondo blanco |
| **Enlaces cortos** | Integración con YOURLS vía proxy seguro (Vercel Serverless Functions) |
| **Exportación HD** | Descarga PNG con super-sampling 2x o copia directa al portapapeles |
| **Responsive** | Diseño adaptativo para escritorio y móvil |

---

## 📦 Stack tecnológico

- **Frontend:** HTML5, Tailwind CSS, Vanilla JavaScript
- **QR Engine:** [qr-code-styling](https://github.com/nicholasess/qr-code-styling) con super-sampling 2x
- **Recorte de logos:** [Cropper.js](https://fengyuanchen.github.io/cropperjs/)
- **Backend proxy:** Vercel Serverless Functions (Node.js)
- **Acortador:** [YOURLS](https://yourls.org/) (self-hosted)
- **Bundler:** [Vite](https://vitejs.dev/)

---

## 📁 Estructura del proyecto

```
qr-studio-web/
├── api/
│   └── generar-enlace.js    # Serverless Function (proxy YOURLS)
├── yourls-service.js        # Módulo cliente — independiente del DOM
├── main.js                  # Lógica principal de la UI
├── index.html               # Interfaz de usuario
├── style.css                # Estilos personalizados
├── vite.config.js           # Configuración de Vite
├── tailwind.config.js       # Configuración de Tailwind
├── vercel.json              # Configuración de despliegue
├── .env.example             # Plantilla de variables de entorno
└── package.json
```

---

## 🧩 Arquitectura modular

La lógica de negocio del acortador (`yourls-service.js`) está **completamente desacoplada de la interfaz**. Esto permite reutilizarla en otros contextos sin modificación:

```javascript
import { obtenerEnlaceCorto } from './yourls-service.js';

const resultado = await obtenerEnlaceCorto('https://ejemplo.com', 'mi-alias');
if (resultado.ok) {
  console.log(resultado.shortUrl); // "https://ite.so/mi-alias"
}
```

> 🔮 **Roadmap:** Esta arquitectura modular está preparada para portarse como una **extensión de navegador** (Chrome/Edge, Manifest V3), donde `yourls-service.js` se integra directamente con el `popup.js` de la extensión.

---

## 📄 Licencia

Este proyecto está bajo la licencia [MIT](./LICENSE).

Hecho con ☕ por [Luis Fernando Gutiérrez Romo](https://github.com/luisfergromo).
