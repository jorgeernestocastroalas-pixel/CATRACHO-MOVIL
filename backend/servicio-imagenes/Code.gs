/**
 * CATRACHO MÓVIL — SERVICIO INDEPENDIENTE DE IMÁGENES
 *
 * Proyecto separado del Apps Script que registra negocios.
 * Guarda logos en la carpeta de Drive configurada.
 *
 * DESPLIEGUE:
 * 1. Crear un proyecto Apps Script nuevo y pegar este archivo completo.
 * 2. Ejecutar setupImageService() una vez y autorizar Google Drive.
 * 3. Implementar como Aplicación web, ejecutar como Yo y permitir acceso
 *    a Cualquier persona.
 * 4. Copiar la URL /exec para conectarla al formulario de GitHub.
 *
 * Acepta JPG, PNG, WEBP y GIF de hasta 5 MB.
 */

const IMAGE_SERVICE_CONFIG = {
  FOLDER_ID: '1Az6o62XjbNQH1zMcMws5L7zVst1k_L_TB',
  MAX_BYTES: 5 * 1024 * 1024,
  ALLOWED_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
};

function doGet() {
  return jsonOutput_({
    success: true,
    service: 'Catracho Móvil — Servicio de imágenes',
    status: 'ready'
  });
}

function setupImageService() {
  const folder = DriveApp.getFolderById(IMAGE_SERVICE_CONFIG.FOLDER_ID);
  const result = {
    success: true,
    folderName: folder.getName(),
    folderId: folder.getId()
  };
  Logger.log(JSON.stringify(result));
  return result;
}

/**
 * POST JSON:
 * {
 *   "fileName": "logo-negocio.jpg",
 *   "mimeType": "image/jpeg",
 *   "base64": "CONTENIDO_BASE64"
 * }
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('No se recibió ningún archivo.');
    }

    const payload = JSON.parse(e.postData.contents);
    const fileName = sanitizeFileName_(payload.fileName || 'logo');
    const mimeType = String(payload.mimeType || '').toLowerCase();
    const base64 = String(payload.base64 || '').replace(/^data:[^;]+;base64,/, '');

    if (IMAGE_SERVICE_CONFIG.ALLOWED_MIME_TYPES.indexOf(mimeType) < 0) {
      throw new Error('Formato no permitido. Usa JPG, PNG, WEBP o GIF.');
    }
    if (!base64) throw new Error('La imagen está vacía.');

    const bytes = Utilities.base64Decode(base64);
    if (!bytes.length) throw new Error('No se pudo leer la imagen.');
    if (bytes.length > IMAGE_SERVICE_CONFIG.MAX_BYTES) {
      throw new Error('La imagen supera el límite de 5 MB.');
    }

    const folder = DriveApp.getFolderById(IMAGE_SERVICE_CONFIG.FOLDER_ID);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);
    const file = folder.createFile(blob);

    // El logo debe poder visualizarse desde Catracho Móvil.
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    const fileId = file.getId();
    const imageUrl = 'https://drive.google.com/uc?export=view&id=' +
      encodeURIComponent(fileId);

    return jsonOutput_({
      success: true,
      fileId: fileId,
      fileName: file.getName(),
      imageUrl: imageUrl
    });
  } catch (error) {
    return jsonOutput_({
      success: false,
      error: error && error.message ? error.message : String(error)
    });
  }
}

function sanitizeFileName_(name) {
  let clean = String(name || 'logo')
    .replace(/[\\/:*?"<>|#%{}^~]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 100);

  if (!clean) clean = 'logo';
  return clean;
}

function jsonOutput_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
