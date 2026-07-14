/**
 * QR Studio Pro — Web App
 * Migrated from Chrome Extension (Manifest V3) to standalone web app.
 * 
 * Dependencies:
 *   - qr-code-styling (npm) — QR engine with super-sampling
 *   - cropperjs (npm) — Circular logo cropping
 */

import QRCodeStyling from 'qr-code-styling';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.min.css';
import { obtenerEnlaceCorto } from './yourls-service.js';

document.addEventListener('DOMContentLoaded', () => {
    // --- STATE ---
    let currentCropper = null;
    let finalLogoDataUrl = null;
    let autoUpdateTimeout = null;
    let activeTab = 'url';
    let activeShortUrl = null; // URL corta activa (null = usar la original)

    // =============================================
    //  TAB MANAGEMENT
    // =============================================
    function switchTab(tabId) {
        activeTab = tabId;

        ['url', 'wifi', 'wa', 'vcard'].forEach(id => {
            const btn = document.getElementById(`btn-tab-${id}`);
            if (btn) {
                btn.className = "flex-1 min-w-[90px] py-2 px-3 rounded-lg text-sm transition-all text-gray-500 hover:text-gray-700 hover:bg-gray-200/50 font-semibold";
            }
            const pane = document.getElementById(`tab-${id}`);
            if (pane) pane.classList.remove('active');
        });

        const activeBtn = document.getElementById(`btn-tab-${tabId}`);
        if (activeBtn) {
            activeBtn.className = "flex-1 min-w-[90px] py-2 px-3 rounded-lg text-sm font-bold transition-all shadow-sm bg-white text-brand-600";
        }
        const activePane = document.getElementById(`tab-${tabId}`);
        if (activePane) activePane.classList.add('active');

        // Mostrar el acortador solo en tabs que generan URLs (url, wa)
        const shortenerSection = document.getElementById('shortener-section');
        if (shortenerSection) {
            const showShortener = (tabId === 'url' || tabId === 'wa');
            shortenerSection.classList.toggle('hidden', !showShortener);
        }

        // Limpiar enlace corto al cambiar de tab
        if (activeShortUrl) clearShortUrl();

        triggerUpdate();
    }

    // =============================================
    //  ACCORDION UI
    // =============================================
    function toggleAccordion(id) {
        const content = document.getElementById(id);
        const icon = document.getElementById(`icon-${id}`);
        if (content) content.classList.toggle('open');
        if (icon) icon.classList.toggle('open');
    }

    // =============================================
    //  COLOR PRESETS
    // =============================================
    function setPresetColor(inputId, colorHex) {
        const input = document.getElementById(inputId);
        if (input) input.value = colorHex;
        const hexLabel = document.getElementById(inputId === 'colorDark' ? 'hexDark' : 'hexLight');
        if (hexLabel) hexLabel.textContent = colorHex;
        triggerUpdate();
    }

    // =============================================
    //  EVENT BINDINGS
    // =============================================

    // Accordions
    ['acc1', 'acc2', 'acc3', 'acc4'].forEach(id => {
        const btn = document.getElementById(`btn-toggle-${id}`);
        if (btn) btn.addEventListener('click', () => toggleAccordion(id));
    });

    // Tabs
    ['url', 'wifi', 'wa', 'vcard'].forEach(id => {
        const btn = document.getElementById(`btn-tab-${id}`);
        if (btn) btn.addEventListener('click', () => switchTab(id));
    });

    // Color presets
    document.querySelectorAll('button[data-preset-target]').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.getAttribute('data-preset-target');
            const val = btn.getAttribute('data-preset-value');
            setPresetColor(target, val);
        });
    });

    // Action buttons
    document.getElementById('clearLogoBtn').addEventListener('click', clearLogo);
    document.getElementById('downloadBtn').addEventListener('click', downloadQR);
    document.getElementById('copyBtn').addEventListener('click', copyToClipboard);

    // YOURLS shortener buttons
    document.getElementById('btn-shorten-url').addEventListener('click', handleShortenUrl);
    document.getElementById('btn-clear-short-url').addEventListener('click', clearShortUrl);
    document.getElementById('btn-copy-short-url').addEventListener('click', async () => {
        const input = document.getElementById('short-url-input');
        if (input && input.value) {
            try {
                await navigator.clipboard.writeText(input.value);
                showToast('¡Enlace corto copiado!');
            } catch (err) {
                showToast('Error al copiar enlace.');
            }
        }
    });

    // Reset short URL when user changes any data input
    ['input-url', 'wa-phone', 'wa-msg'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', () => {
            if (activeShortUrl) clearShortUrl();
        });
    });

    const copyWaBtn = document.getElementById('copy-wa-link-btn');
    if (copyWaBtn) {
        copyWaBtn.addEventListener('click', async () => {
            const input = document.getElementById('wa-link-input');
            if (input && input.value) {
                try {
                    await navigator.clipboard.writeText(input.value);
                    showToast("¡Enlace de WhatsApp copiado!");
                } catch (err) {
                    showToast("Error al copiar enlace.");
                }
            }
        });
    }

    // Cropper modal buttons
    document.getElementById('btn-close-cropper-x').addEventListener('click', closeCropperModal);
    document.getElementById('btn-close-cropper-cancel').addEventListener('click', closeCropperModal);
    document.getElementById('btn-apply-logo').addEventListener('click', applyLogo);

    // Color input hex labels
    ['colorDark', 'colorLight', 'colorFrame', 'colorText'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', (e) => {
                const hexLabel = document.getElementById(`hex${id.replace('color', '')}`);
                if (hexLabel) hexLabel.textContent = e.target.value;
            });
        }
    });

    // Frame style radios
    document.querySelectorAll('input[name="frameStyle"]').forEach(radio => {
        radio.addEventListener('change', (e) => {
            const val = e.target.value;
            const container = document.getElementById('labelConfigContainer');
            const txtWrap = document.getElementById('frameTextWrapper');
            const posWrap = document.getElementById('labelPosWrapper');
            const colTxtWrap = document.getElementById('colorTextWrapper');

            if (val === 'label') {
                container.classList.remove('hidden');
                txtWrap.classList.remove('hidden');
                posWrap.classList.remove('hidden');
                colTxtWrap.classList.remove('hidden');
            } else if (val === 'rounded') {
                container.classList.remove('hidden');
                txtWrap.classList.add('hidden');
                posWrap.classList.add('hidden');
                colTxtWrap.classList.add('hidden');
            } else {
                container.classList.add('hidden');
            }
            triggerUpdate();
        });
    });

    // General auto-update listener for all QR inputs
    document.querySelectorAll('.qr-input').forEach(el => {
        el.addEventListener('input', triggerUpdate);
        el.addEventListener('change', triggerUpdate);
    });

    // =============================================
    //  DATA EXTRACTION (Multi-format)
    // =============================================
    function getQRText() {
        // Si hay URL corta activa (tabs url o wa), usarla directamente
        if (activeShortUrl && (activeTab === 'url' || activeTab === 'wa')) {
            return activeShortUrl;
        }

        if (activeTab === 'url') {
            return document.getElementById('input-url').value.trim();
        }
        else if (activeTab === 'wifi') {
            const s = document.getElementById('wifi-ssid').value.trim();
            const p = document.getElementById('wifi-pass').value;
            const t = document.getElementById('wifi-type').value;
            if (!s) return "";
            return `WIFI:T:${t};S:${s};P:${p};;`;
        }
        else if (activeTab === 'wa') {
            const phone = document.getElementById('wa-phone').value.replace(/[^0-9+]/g, '');
            const msg = document.getElementById('wa-msg').value;
            if (!phone) return "";
            return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
        }
        else if (activeTab === 'vcard') {
            const n = document.getElementById('vc-name').value.trim();
            const org = document.getElementById('vc-org').value.trim();
            const tel = document.getElementById('vc-tel').value.trim();
            const email = document.getElementById('vc-email').value.trim();

            if (!n && !tel) return "";

            let vcard = `BEGIN:VCARD\nVERSION:3.0\nFN:${n}\n`;
            if (org) vcard += `ORG:${org}\n`;
            if (tel) vcard += `TEL:${tel}\n`;
            if (email) vcard += `EMAIL:${email}\n`;
            vcard += `END:VCARD`;
            return vcard;
        }
        return "";
    }

    // =============================================
    //  DRAG & DROP (Logo upload)
    // =============================================
    const dropZone = document.getElementById('dropZone');
    const dropIcon = document.getElementById('dropIcon');

    if (dropZone) {
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
            }, false);
        });

        ['dragenter', 'dragover'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => {
                dropZone.classList.add('drag-active');
                if (dropIcon) {
                    dropIcon.classList.add('text-brand-500', 'bg-brand-100');
                    dropIcon.classList.remove('text-gray-400', 'bg-white');
                }
            }, false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => {
                dropZone.classList.remove('drag-active');
                if (dropIcon) {
                    dropIcon.classList.remove('text-brand-500', 'bg-brand-100');
                    dropIcon.classList.add('text-gray-400', 'bg-white');
                }
            }, false);
        });

        dropZone.addEventListener('drop', (e) => {
            const dt = e.dataTransfer;
            const files = dt.files;
            if (files.length) handleLogoFile(files[0]);
        }, false);
    }

    const logoInput = document.getElementById('logoInput');
    if (logoInput) {
        logoInput.addEventListener('change', function () {
            if (this.files.length) handleLogoFile(this.files[0]);
        });
    }

    // =============================================
    //  LOGO PROCESSING
    // =============================================
    function handleLogoFile(file) {
        if (file && file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = function (event) {
                const cropperImg = document.getElementById('cropperImage');
                cropperImg.src = event.target.result;

                const modal = document.getElementById('cropperModal');
                const modalContent = document.getElementById('cropperModalContent');

                modal.classList.remove('hidden');
                modal.classList.add('flex');
                setTimeout(() => {
                    modal.classList.remove('opacity-0');
                    modalContent.classList.remove('scale-95');
                }, 10);

                if (currentCropper) currentCropper.destroy();
                currentCropper = new Cropper(cropperImg, {
                    aspectRatio: 1,
                    viewMode: 1,
                    background: false,
                    autoCropArea: 1,
                    guides: false,
                    center: false,
                    highlight: false,
                });
            };
            reader.readAsDataURL(file);
        } else {
            showToast("Sube una imagen válida (PNG, JPG o SVG).");
        }
    }

    function closeCropperModal() {
        const modal = document.getElementById('cropperModal');
        const modalContent = document.getElementById('cropperModalContent');
        modal.classList.add('opacity-0');
        modalContent.classList.add('scale-95');
        setTimeout(() => {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
            if (currentCropper) {
                currentCropper.destroy();
                currentCropper = null;
            }
            if (!finalLogoDataUrl) {
                document.getElementById('logoInput').value = "";
            }
        }, 300);
    }

    function clearLogo() {
        finalLogoDataUrl = null;
        document.getElementById('logoInput').value = "";
        document.getElementById('logoUploadUI').classList.remove('hidden');
        document.getElementById('logoSuccessUI').classList.add('hidden');
        document.getElementById('clearLogoBtn').classList.add('hidden');
        triggerUpdate();
    }

    function applyLogo() {
        if (!currentCropper) return;
        let canvas = currentCropper.getCroppedCanvas({ width: 400, height: 400 });

        // Auto background removal (removes near-white pixels)
        if (document.getElementById('removeBgCheckbox').checked) {
            const ctx = canvas.getContext('2d');
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imageData.data;
            for (let i = 0; i < data.length; i += 4) {
                if (data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240) {
                    data[i + 3] = 0;
                }
            }
            ctx.putImageData(imageData, 0, 0);
        }

        finalLogoDataUrl = canvas.toDataURL("image/png");
        document.getElementById('logoUploadUI').classList.add('hidden');
        document.getElementById('logoSuccessUI').classList.remove('hidden');
        document.getElementById('logoPreviewThumb').src = finalLogoDataUrl;
        document.getElementById('clearLogoBtn').classList.remove('hidden');
        closeCropperModal();
        triggerUpdate();
    }

    // =============================================
    //  UPDATE & UTILITY FUNCTIONS
    // =============================================
    function triggerUpdate() {
        clearTimeout(autoUpdateTimeout);
        autoUpdateTimeout = setTimeout(() => {
            if (getQRText().length > 0) generateQR();
            else resetPreview();
        }, 300);
    }

    // =============================================
    //  YOURLS SHORTENER HANDLERS
    // =============================================
    // Obtiene la URL cruda del tab activo (sin aplicar shortUrl)
    function getRawUrl() {
        if (activeTab === 'url') {
            return document.getElementById('input-url').value.trim();
        } else if (activeTab === 'wa') {
            const phone = document.getElementById('wa-phone').value.replace(/[^0-9+]/g, '');
            const msg = document.getElementById('wa-msg').value;
            if (!phone) return '';
            return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
        }
        return '';
    }

    async function handleShortenUrl() {
        const urlLarga = getRawUrl();

        if (!urlLarga) {
            showToast('Ingresa datos primero para poder acortar.');
            return;
        }

        // Validar que sea una URL válida
        try { new URL(urlLarga); } catch {
            showToast('El contenido actual no es una URL acortable.');
            return;
        }

        // UI: estado de carga
        const btn = document.getElementById('btn-shorten-url');
        const iconDefault = document.getElementById('shorten-icon-default');
        const iconLoading = document.getElementById('shorten-icon-loading');
        const btnText = document.getElementById('shorten-btn-text');

        btn.disabled = true;
        iconDefault.classList.add('hidden');
        iconLoading.classList.remove('hidden');
        btnText.textContent = 'Acortando...';

        // Llamada al proxy YOURLS
        const resultado = await obtenerEnlaceCorto(urlLarga);

        // UI: restaurar botón
        btn.disabled = false;
        iconDefault.classList.remove('hidden');
        iconLoading.classList.add('hidden');
        btnText.textContent = 'Acortar con ite.so';

        if (resultado.ok) {
            // Guardar URL corta en el estado y mostrar resultado
            activeShortUrl = resultado.shortUrl;

            document.getElementById('short-url-input').value = resultado.shortUrl;
            document.getElementById('short-url-container').classList.remove('hidden');
            document.getElementById('btn-clear-short-url').classList.remove('hidden');

            showToast('¡Enlace acortado con éxito!');
            triggerUpdate(); // Regenerar QR con la URL corta
        } else {
            showToast(resultado.error);
        }
    }

    function clearShortUrl() {
        activeShortUrl = null;

        document.getElementById('short-url-input').value = '';
        document.getElementById('short-url-container').classList.add('hidden');
        document.getElementById('btn-clear-short-url').classList.add('hidden');

        triggerUpdate(); // Regenerar QR con la URL original
    }

    function showToast(message) {
        const toast = document.getElementById('toast');
        const toastMsg = document.getElementById('toastMessage');
        if (toastMsg) toastMsg.textContent = message;
        if (toast) {
            toast.classList.remove('translate-x-[150%]', 'opacity-0');
            setTimeout(() => toast.classList.add('translate-x-[150%]', 'opacity-0'), 3000);
        }
    }

    function resetPreview() {
        document.getElementById("qrcode").innerHTML = "";
        document.getElementById("qrPlaceholder").classList.remove("opacity-0");

        const dBtn = document.getElementById("downloadBtn");
        if (dBtn) {
            dBtn.disabled = true;
            dBtn.className = "w-2/3 bg-gray-100 text-gray-400 font-bold py-3.5 px-4 rounded-xl transition-all flex justify-center items-center gap-2 cursor-not-allowed";
        }

        const cBtn = document.getElementById("copyBtn");
        if (cBtn) {
            cBtn.disabled = true;
            cBtn.className = "w-full bg-white border-2 border-gray-100 text-gray-400 font-bold py-3 px-4 rounded-xl transition-all flex justify-center items-center gap-2 cursor-not-allowed hover:bg-gray-50";
        }

        const waLinkContainer = document.getElementById('wa-link-container');
        if (waLinkContainer) {
            waLinkContainer.classList.add('hidden');
        }
    }

    // =============================================
    //  CANVAS HELPERS
    // =============================================
    function getLines(ctx, text, maxWidth) {
        const words = text.split(" ");
        const lines = [];
        let currentLine = words[0] || "";
        for (let i = 1; i < words.length; i++) {
            const word = words[i];
            const width = ctx.measureText(currentLine + " " + word).width;
            if (width < maxWidth) {
                currentLine += " " + word;
            } else {
                lines.push(currentLine);
                currentLine = word;
            }
        }
        if (currentLine) lines.push(currentLine);
        return lines;
    }

    function roundRect(ctx, x, y, width, height, radius) {
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + width - radius, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        ctx.lineTo(x + width, y + height - radius);
        ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        ctx.lineTo(x + radius, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
        ctx.fill();
    }

    // =============================================
    //  QR CODE GENERATION (Core engine)
    // =============================================
    async function generateQR() {
        const textData = getQRText();
        if (!textData) return;

        // Mostrar enlace de WhatsApp si estamos en la pestaña wa
        const waLinkContainer = document.getElementById('wa-link-container');
        const waLinkInput = document.getElementById('wa-link-input');
        if (activeTab === 'wa') {
            if (waLinkInput) waLinkInput.value = textData;
            if (waLinkContainer) waLinkContainer.classList.remove('hidden');
        } else {
            if (waLinkContainer) waLinkContainer.classList.add('hidden');
        }

        const colorDark = document.getElementById('colorDark').value;
        const colorLight = document.getElementById('colorLight').value;
        const baseSize = parseInt(document.getElementById('size').value);
        const dotsType = document.getElementById('dotsType').value;
        const cornersType = document.getElementById('cornersType').value;

        const frameStyle = document.querySelector('input[name="frameStyle"]:checked').value;
        const colorFrame = document.getElementById('colorFrame').value;
        const colorText = document.getElementById('colorText').value;
        const frameTextStr = document.getElementById('frameText').value.trim().toUpperCase() || "ESCANEAR";
        const labelPos = document.getElementById('labelPos').value;

        const qrContainer = document.getElementById("qrcode");

        // Hide placeholder
        document.getElementById("qrPlaceholder").classList.add("opacity-0");

        // Enable action buttons
        const dBtn = document.getElementById("downloadBtn");
        if (dBtn) {
            dBtn.disabled = false;
            dBtn.className = "w-2/3 bg-brand-600 hover:bg-brand-700 text-white font-bold py-3.5 px-4 rounded-xl shadow-md shadow-brand-500/30 transition-all flex justify-center items-center gap-2 transform hover:-translate-y-0.5";
        }

        const cBtn = document.getElementById("copyBtn");
        if (cBtn) {
            cBtn.disabled = false;
            cBtn.className = "w-full bg-white border-2 border-brand-100 text-brand-600 hover:text-brand-700 hover:border-brand-200 hover:bg-brand-50 font-bold py-3 px-4 rounded-xl transition-all flex justify-center items-center gap-2 transform hover:-translate-y-0.5";
        }

        // Adjust QR size for frames
        let qrInnerSize = baseSize;
        if (frameStyle !== 'none') qrInnerSize = baseSize * 0.8;

        // Build QR options with 2x super-sampling
        const qrOptions = {
            width: qrInnerSize * 2,
            height: qrInnerSize * 2,
            data: textData,
            margin: 0,
            qrOptions: { errorCorrectionLevel: finalLogoDataUrl ? 'H' : 'Q' },
            dotsOptions: { color: colorDark, type: dotsType },
            cornersSquareOptions: { color: colorDark, type: cornersType },
            cornersDotOptions: { color: colorDark, type: cornersType === 'square' ? 'square' : 'dot' },
            backgroundOptions: { color: colorLight },
        };

        // Add logo if present
        if (finalLogoDataUrl) {
            qrOptions.image = finalLogoDataUrl;
            qrOptions.imageOptions = {
                crossOrigin: "anonymous",
                margin: 5,
                imageSize: 0.35,
                hideBackgroundDots: true,
            };
        }

        // Generate QR as raw PNG blob
        const qrCodeInstance = new QRCodeStyling(qrOptions);
        const rawQrBlob = await qrCodeInstance.getRawData('png');
        const rawQrImg = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = URL.createObjectURL(rawQrBlob);
        });

        // Create final canvas with frame compositing
        const finalCanvas = document.createElement("canvas");
        const ctx = finalCanvas.getContext("2d");

        let padding = baseSize * 0.04;
        let finalWidth = baseSize;
        let finalHeight = baseSize;
        let qrX = 0, qrY = 0;
        let labelLines = [];
        let labelAreaHeight = 0;
        let fontSize = baseSize * 0.15;
        let isTop = labelPos === 'top';

        // Calculate label dimensions if frame style is "label"
        if (frameStyle === 'label') {
            let maxFontSize = baseSize * 0.15;
            let minFontSize = baseSize * 0.06;
            fontSize = maxFontSize;
            ctx.font = `900 ${fontSize}px sans-serif`;

            let availableWidth = baseSize - (padding * 6);
            while (ctx.measureText(frameTextStr).width > availableWidth && fontSize > minFontSize) {
                fontSize -= 2;
                ctx.font = `900 ${fontSize}px sans-serif`;
            }

            labelLines = getLines(ctx, frameTextStr, availableWidth);
            let textHeight = labelLines.length * fontSize * 1.2;
            labelAreaHeight = textHeight + (padding * 3);
            finalHeight = baseSize + labelAreaHeight;
        }

        finalCanvas.width = finalWidth;
        finalCanvas.height = finalHeight;

        ctx.fillStyle = (frameStyle === 'none') ? colorLight : "#ffffff";
        ctx.fillRect(0, 0, finalWidth, finalHeight);

        // Draw frame based on style
        if (frameStyle === 'none') {
            qrX = 0;
            qrY = 0;
            ctx.fillStyle = colorLight;
            ctx.fillRect(0, 0, finalWidth, finalHeight);
        }
        else if (frameStyle === 'rounded') {
            ctx.fillStyle = colorFrame;
            roundRect(ctx, padding, padding, finalWidth - padding * 2, finalHeight - padding * 2, baseSize * 0.06);

            ctx.fillStyle = colorLight;
            let innerBoxSize = finalWidth - padding * 4;
            roundRect(ctx, padding * 2, padding * 2, innerBoxSize, innerBoxSize, baseSize * 0.04);

            qrX = padding * 2;
            qrY = padding * 2;
        }
        else if (frameStyle === 'label') {
            ctx.fillStyle = colorFrame;
            roundRect(ctx, padding, padding, finalWidth - padding * 2, finalHeight - padding * 2, baseSize * 0.06);

            ctx.fillStyle = colorLight;
            let innerBoxY = isTop ? padding + labelAreaHeight : padding * 2;
            let innerBoxSize = finalWidth - padding * 4;
            roundRect(ctx, padding * 2, innerBoxY, innerBoxSize, innerBoxSize, baseSize * 0.04);

            qrX = padding * 2;
            qrY = innerBoxY;

            // Draw label text
            ctx.fillStyle = colorText;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.font = `900 ${fontSize}px sans-serif`;

            let textCenterY = isTop
                ? padding + (labelAreaHeight / 2)
                : finalHeight - padding - (labelAreaHeight / 2);
            let startY = textCenterY - ((labelLines.length * fontSize * 1.2) / 2) + (fontSize * 0.6);

            labelLines.forEach(line => {
                ctx.fillText(line, finalWidth / 2, startY);
                startY += fontSize * 1.2;
            });
        }

        // Draw the QR code onto the final canvas
        ctx.drawImage(rawQrImg, qrX, qrY, qrInnerSize, qrInnerSize);
        URL.revokeObjectURL(rawQrImg.src);

        // Mount canvas into the DOM
        qrContainer.innerHTML = "";
        finalCanvas.style.width = "100%";
        finalCanvas.style.height = "100%";
        finalCanvas.style.objectFit = "contain";
        finalCanvas.id = "finalRenderedCanvas";
        qrContainer.appendChild(finalCanvas);
    }

    // =============================================
    //  EXPORT: Download PNG
    // =============================================
    function downloadQR() {
        const canvas = document.getElementById("finalRenderedCanvas");
        if (canvas) {
            const link = document.createElement("a");
            link.href = canvas.toDataURL("image/png");
            let suffix = activeTab;
            link.download = `QR_Studio_${suffix}_${new Date().getTime()}.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showToast("¡Código QR descargado!");
        }
    }

    // =============================================
    //  EXPORT: Copy to Clipboard
    // =============================================
    async function copyToClipboard() {
        const canvas = document.getElementById("finalRenderedCanvas");
        if (!canvas) return;

        try {
            canvas.toBlob(async (blob) => {
                const item = new ClipboardItem({ 'image/png': blob });
                await navigator.clipboard.write([item]);
                showToast("¡Imagen copiada al portapapeles!");
            });
        } catch (err) {
            showToast("Tu navegador no soporta copiado directo. Usa Descargar.");
        }
    }

    // =============================================
    //  INITIALIZATION
    // =============================================
    
    // Support URL pre-fill via query params (e.g. ?url=https://example.com)
    const urlParams = new URLSearchParams(window.location.search);
    const passedUrl = urlParams.get('url');

    function setInitialUrl(url) {
        if (url) {
            const inputUrl = document.getElementById('input-url');
            if (inputUrl) {
                inputUrl.value = url;
                triggerUpdate();
            }
        }
    }

    if (passedUrl) {
        setInitialUrl(decodeURIComponent(passedUrl));
    }
});
