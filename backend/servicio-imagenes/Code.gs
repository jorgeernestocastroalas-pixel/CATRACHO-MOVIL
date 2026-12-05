/**
 * CATRACHO MÓVIL — SERVICIO INDEPENDIENTE DE IMÁGENES
 * Guarda logos públicos en la carpeta de Drive configurada.
 * POST sin lectura de respuesta (no-cors) + consulta JSONP para evitar CORS.
 */
const IMAGE_SERVICE_CONFIG = {
  FOLDER_ID: '1Az6o62XjbNQH1zMcMws5L7zVst1k_L_TB',
  MAX_BYTES: 5 * 1024 * 1024,
  ALLOWED_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
};

function doGet(e) {
  const p = e && e.parameter ? e.parameter : {};
  const callback = String(p.callback || '');
  const requestId = String(p.id || '');

  if (callback && /^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback) && /^[a-zA-Z0-9_-]{12,80}$/.test(requestId)) {
    const raw = PropertiesService.getScriptProperties().getProperty('IMG_' + requestId);
    const data = raw ? JSON.parse(raw) : { success: false, status: 'pending' };
    return ContentService.createTextOutput(callback + '(' + JSON.stringify(data) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return jsonOutput_({
    success: true,
    service: 'Catracho Móvil — Servicio de imágenes',
    status: 'ready'
  });
}

function setupImageService() {
  const folder = DriveApp.getFolderById(IMAGE_SERVICE_CONFIG.FOLDER_ID);
  const result = { success: true, folderName: folder.getName(), folderId: folder.getId() };
  Logger.log(JSON.stringify(result));
  return result;
}

function doPost(e) {
  let requestId = '';
  try {
    if (!e) throw new Error('No se recibió ningún archivo.');
    // Acepta formulario HTML (e.parameter) y JSON (compatibilidad anterior).
    let payload = e.parameter || {};
    if ((!payload.requestId || !payload.base64) && e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    }
    // Capturar el identificador ANTES de validar el resto, para que cualquier
    // error de parámetros pueda notificarse al sondeo JSONP del navegador.
    requestId = String(payload.requestId || '');
    if (requestId && !/^[a-zA-Z0-9_-]{12,80}$/.test(requestId)) {
      throw new Error('Identificador de carga inválido.');
    }
    if (!requestId || !payload.base64) throw new Error('La solicitud llegó incompleta.');

    saveUploadStatus_(requestId, { success: false, status: 'processing' });

    const fileName = sanitizeFileName_(payload.fileName || 'logo');
    const mimeType = String(payload.mimeType || '').toLowerCase();
    const base64 = String(payload.base64 || '').replace(/^data:[^;]+;base64,/, '');

    if (IMAGE_SERVICE_CONFIG.ALLOWED_MIME_TYPES.indexOf(mimeType) < 0) {
      throw new Error('Formato no permitido. Usa JPG, PNG, WEBP o GIF.');
    }
    if (!base64) throw new Error('La imagen está vacía.');

    const bytes = Utilities.base64Decode(base64);
    if (!bytes.length) throw new Error('No se pudo leer la imagen.');
    if (bytes.length > IMAGE_SERVICE_CONFIG.MAX_BYTES) throw new Error('La imagen supera el límite de 5 MB.');

    const folder = DriveApp.getFolderById(IMAGE_SERVICE_CONFIG.FOLDER_ID);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    const imageUrl = 'https://drive.google.com/uc?export=view&id=' + encodeURIComponent(file.getId());
    saveUploadStatus_(requestId, {
      success: true,
      status: 'complete',
      fileName: file.getName(),
      imageUrl: imageUrl
    });
  } catch (error) {
    if (requestId) {
      saveUploadStatus_(requestId, {
        success: false,
        status: 'error',
        error: error && error.message ? error.message : String(error)
      });
    }
  }
  return ContentService.createTextOutput('OK').setMimeType(ContentService.MimeType.TEXT);
}

function saveUploadStatus_(requestId, data) {
  PropertiesService.getScriptProperties().setProperty('IMG_' + requestId, JSON.stringify(data));
}

function sanitizeFileName_(name) {
  let clean = String(name || 'logo')
    .replace(/[\\/:*?"<>|#%{}^~]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 100);
  return clean || 'logo';
}

function jsonOutput_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
