/**
 * IMÁGENES CATRACHO 4
 * Servicio de carga de logotipos y banners para Catracho Móvil.
 *
 * PASO ÚNICO DE AUTORIZACIÓN:
 * Ejecutar manualmente autorizarYProbarDrive() desde el editor de Apps Script.
 * Esa ejecución solicita los permisos de Drive y comprueba lectura, escritura
 * y uso compartido en la carpeta configurada.
 *
 * POST: requestId, fileName, mimeType, base64
 * GET: ?id=REQUEST_ID&callback=CALLBACK
 */

const CONFIG = Object.freeze({
  SERVICE_NAME: 'Imágenes Catracho 4',
  FOLDER_ID: '1Az6o62XjbNQH1zMcMws5L7zVst1kL_TB',
  MAX_BYTES: 5 * 1024 * 1024,
  ALLOWED_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  STATUS_PREFIX: 'CM_IMAGE4_STATUS_',
  STATUS_TTL_MS: 24 * 60 * 60 * 1000
});

/**
 * EJECUTAR ESTA FUNCIÓN UNA VEZ DESDE APPS SCRIPT.
 * Comprueba exactamente las operaciones de Drive que necesita el servicio.
 */
function autorizarYProbarDrive() {
  let testFile = null;
  try {
    const folder = DriveApp.getFolderById(CONFIG.FOLDER_ID);
    const folderName = folder.getName();

    const testBlob = Utilities.newBlob(
      'Prueba temporal de autorización de Imágenes Catracho 4',
      'text/plain',
      'CM_IMAGE4_AUTH_TEST.txt'
    );

    testFile = folder.createFile(testBlob);
    testFile.setSharing(
      DriveApp.Access.ANYONE_WITH_LINK,
      DriveApp.Permission.VIEW
    );

    const testFileId = testFile.getId();
    testFile.setTrashed(true);

    Logger.log('AUTORIZACIÓN CORRECTA');
    Logger.log('Carpeta: ' + folderName);
    Logger.log('Lectura: OK | Escritura: OK | Compartir: OK | Limpieza: OK');
    Logger.log('Archivo temporal eliminado: ' + testFileId);

    return 'AUTORIZACIÓN CORRECTA. H4 puede usar Google Drive.';
  } catch (error) {
    if (testFile) {
      try { testFile.setTrashed(true); } catch (cleanupError) {}
    }
    const message = safeError_(error);
    Logger.log('FALLO DE AUTORIZACIÓN DRIVE: ' + message);
    throw new Error('H4 no pudo completar la prueba de Drive: ' + message);
  }
}

function doGet(e) {
  const params = e && e.parameter ? e.parameter : {};
  const requestId = String(params.id || '').trim();
  const callback = String(params.callback || '').trim();

  try {
    if (!requestId) {
      return jsonOutput_({
        success: true,
        service: CONFIG.SERVICE_NAME,
        status: 'ready',
        message: 'Servicio activo. La autorización de Drive se valida al ejecutar autorizarYProbarDrive().'
      });
    }

    if (!isValidRequestId_(requestId)) {
      return respond_({
        success: false,
        status: 'error',
        error: 'Identificador de carga inválido.'
      }, callback);
    }

    const saved = PropertiesService.getScriptProperties()
      .getProperty(CONFIG.STATUS_PREFIX + requestId);

    return respond_(
      saved ? JSON.parse(saved) : { success: false, status: 'pending' },
      callback
    );
  } catch (error) {
    return respond_({
      success: false,
      status: 'error',
      error: safeError_(error)
    }, callback);
  }
}

function doPost(e) {
  let requestId = '';
  try {
    const payload = readPayload_(e);
    requestId = String(payload.requestId || '').trim();

    if (!isValidRequestId_(requestId)) {
      throw new Error('Identificador de carga inválido.');
    }

    saveStatus_(requestId, { success: false, status: 'processing' });

    const mimeType = String(payload.mimeType || '').toLowerCase().trim();
    if (CONFIG.ALLOWED_MIME_TYPES.indexOf(mimeType) === -1) {
      throw new Error('Formato no permitido. Usá JPG, PNG, WEBP o GIF.');
    }

    let base64 = String(payload.base64 || '').trim();
    const marker = base64.indexOf('base64,');
    if (marker !== -1) base64 = base64.substring(marker + 7);

    base64 = base64.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!base64) throw new Error('No se recibió el contenido de la imagen.');

    const bytes = Utilities.base64Decode(base64);
    if (!bytes || !bytes.length) {
      throw new Error('La imagen recibida está vacía o dañada.');
    }
    if (bytes.length > CONFIG.MAX_BYTES) {
      throw new Error('La imagen supera el límite permitido de 5 MB.');
    }

    const extension = extensionForMime_(mimeType);
    const safeName = cleanFileName_(payload.fileName || 'imagen') || 'imagen';
    const blob = Utilities.newBlob(bytes, mimeType, safeName + '.' + extension);

    const folder = DriveApp.getFolderById(CONFIG.FOLDER_ID);
    const file = folder.createFile(blob);

    file.setSharing(
      DriveApp.Access.ANYONE_WITH_LINK,
      DriveApp.Permission.VIEW
    );

    const fileId = file.getId();
    const result = {
      success: true,
      status: 'complete',
      service: CONFIG.SERVICE_NAME,
      fileId: fileId,
      fileName: file.getName(),
      imageUrl: 'https://drive.google.com/uc?export=view&id=' + encodeURIComponent(fileId)
    };

    saveStatus_(requestId, result);
    cleanupOldStatuses_();
    return jsonOutput_(result);
  } catch (error) {
    const result = { success: false, status: 'error', error: safeError_(error) };
    if (requestId && isValidRequestId_(requestId)) {
      try { saveStatus_(requestId, result); } catch (ignored) {}
    }
    return jsonOutput_(result);
  }
}

function readPayload_(e) {
  if (!e) throw new Error('No se recibió ninguna solicitud.');
  const params = e.parameter || {};
  if (params.requestId || params.base64) return params;

  const body = e.postData && e.postData.contents ? String(e.postData.contents) : '';
  if (!body) throw new Error('La solicitud llegó vacía.');
  if (body.trim().charAt(0) === '{') return JSON.parse(body);

  const parsed = {};
  body.split('&').forEach(function(part) {
    if (!part) return;
    const index = part.indexOf('=');
    const key = index >= 0 ? part.substring(0, index) : part;
    const value = index >= 0 ? part.substring(index + 1) : '';
    parsed[decodeURIComponent(key.replace(/\+/g, ' '))] =
      decodeURIComponent(value.replace(/\+/g, ' '));
  });
  return parsed;
}

function saveStatus_(requestId, result) {
  const record = Object.assign({}, result, { updatedAt: Date.now() });
  PropertiesService.getScriptProperties().setProperty(
    CONFIG.STATUS_PREFIX + requestId,
    JSON.stringify(record)
  );
}

function cleanupOldStatuses_() {
  const properties = PropertiesService.getScriptProperties();
  const all = properties.getProperties();
  const now = Date.now();
  Object.keys(all).forEach(function(key) {
    if (key.indexOf(CONFIG.STATUS_PREFIX) !== 0) return;
    try {
      const value = JSON.parse(all[key]);
      if (!value.updatedAt || now - Number(value.updatedAt) > CONFIG.STATUS_TTL_MS) {
        properties.deleteProperty(key);
      }
    } catch (ignored) {
      properties.deleteProperty(key);
    }
  });
}

function isValidRequestId_(value) {
  return /^[a-zA-Z0-9_-]{12,80}$/.test(String(value || ''));
}

function extensionForMime_(mimeType) {
  const map = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif'
  };
  return map[mimeType] || 'img';
}

function cleanFileName_(name) {
  return String(name || 'imagen')
    .replace(/\.[^.]*$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 70);
}

function safeError_(error) {
  return error && error.message ? String(error.message) : String(error || 'Error desconocido.');
}

function jsonOutput_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function jsonpOutput_(callback, data) {
  if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(callback)) {
    return jsonOutput_({ success: false, status: 'error', error: 'Callback inválido.' });
  }
  return ContentService.createTextOutput(callback + '(' + JSON.stringify(data) + ');')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function respond_(data, callback) {
  return callback ? jsonpOutput_(callback, data) : jsonOutput_(data);
}
