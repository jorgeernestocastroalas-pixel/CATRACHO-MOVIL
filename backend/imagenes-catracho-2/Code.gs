/**
 * IMÁGENES CATRACHO 2 — servicio de carga compatible con Catracho Mobile
 * Servicio dedicado: recepción form-urlencoded + consulta JSONP.
 *
 * Contrato esperado por Catracho Mobile:
 * POST: requestId, fileName, mimeType, base64
 * GET:  ?id=REQUEST_ID&callback=CALLBACK
 *
 * Usa la carpeta existente "Imagenes Catracho". Si no la encuentra por nombre,
 * crea una carpeta con ese mismo nombre; no crea una segunda carpeta numerada.
 */

const CONFIG = Object.freeze({
  SERVICE_NAME: 'Imagenes Catracho 2',
  FOLDER_NAME: 'Imagenes Catracho',
  MAX_BYTES: 5 * 1024 * 1024,
  ALLOWED_MIME_TYPES: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif'
  ],
  STATUS_PREFIX: 'CM_IMAGE2_STATUS_',
  STATUS_TTL_MS: 24 * 60 * 60 * 1000
});

/**
 * GET:
 * - Sin parámetros: comprobación de servicio.
 * - Con id y callback: consulta JSONP del estado de una carga.
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const requestId = String(params.id || '').trim();
    const callback = String(params.callback || '').trim();

    if (!requestId) {
      const folder = getImageFolder_();
      return jsonOutput_({
        success: true,
        service: CONFIG.SERVICE_NAME,
        status: 'ready',
        folder: folder.getName()
      });
    }

    if (!isValidRequestId_(requestId)) {
      return callback
        ? jsonpOutput_(callback, { success: false, status: 'error', error: 'Identificador de carga inválido.' })
        : jsonOutput_({ success: false, status: 'error', error: 'Identificador de carga inválido.' });
    }

    const saved = PropertiesService.getScriptProperties()
      .getProperty(CONFIG.STATUS_PREFIX + requestId);

    // El navegador puede consultar antes de que el POST haya comenzado.
    const result = saved
      ? JSON.parse(saved)
      : { success: false, status: 'pending' };

    return callback
      ? jsonpOutput_(callback, result)
      : jsonOutput_(result);

  } catch (error) {
    const result = {
      success: false,
      status: 'error',
      error: safeError_(error)
    };
    const callback = e && e.parameter ? String(e.parameter.callback || '') : '';
    return callback ? jsonpOutput_(callback, result) : jsonOutput_(result);
  }
}

/**
 * POST:
 * Recibe el formulario HTML oculto enviado por Catracho Mobile.
 * Apps Script expone application/x-www-form-urlencoded en e.parameter.
 */
function doPost(e) {
  let requestId = '';

  try {
    const payload = readPayload_(e);
    requestId = String(payload.requestId || '').trim();

    if (!isValidRequestId_(requestId)) {
      throw new Error('Identificador de carga inválido.');
    }

    saveStatus_(requestId, {
      success: false,
      status: 'processing'
    });

    const mimeType = String(payload.mimeType || '').toLowerCase().trim();
    if (CONFIG.ALLOWED_MIME_TYPES.indexOf(mimeType) === -1) {
      throw new Error('Formato no permitido. Usá JPG, PNG, WEBP o GIF.');
    }

    let base64 = String(payload.base64 || '').trim();
    if (base64.indexOf('base64,') !== -1) {
      base64 = base64.substring(base64.indexOf('base64,') + 7);
    }
    base64 = base64.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');

    if (!base64) {
      throw new Error('No se recibió el contenido de la imagen.');
    }

    const bytes = Utilities.base64Decode(base64);
    if (!bytes || !bytes.length) {
      throw new Error('La imagen recibida está vacía o dañada.');
    }
    if (bytes.length > CONFIG.MAX_BYTES) {
      throw new Error('La imagen supera el límite permitido de 5 MB.');
    }

    const extension = extensionForMime_(mimeType);
    const safeName = cleanFileName_(payload.fileName || 'imagen') || 'imagen';
    const finalName = safeName.replace(/\.[^.]*$/, '') + '.' + extension;
    const blob = Utilities.newBlob(bytes, mimeType, finalName);

    const folder = getImageFolder_();
    const file = folder.createFile(blob);

    // Los registros del directorio necesitan mostrar la imagen mediante URL.
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    const fileId = file.getId();
    const imageUrl = 'https://drive.google.com/uc?export=view&id=' + encodeURIComponent(fileId);

    const result = {
      success: true,
      status: 'complete',
      service: CONFIG.SERVICE_NAME,
      fileId: fileId,
      fileName: file.getName(),
      imageUrl: imageUrl
    };

    saveStatus_(requestId, result);
    cleanupOldStatuses_();

    return jsonOutput_(result);

  } catch (error) {
    const result = {
      success: false,
      status: 'error',
      error: safeError_(error)
    };

    if (requestId && isValidRequestId_(requestId)) {
      try {
        saveStatus_(requestId, result);
      } catch (ignored) {}
    }

    return jsonOutput_(result);
  }
}

/** Ejecutar manualmente una vez si se desea comprobar permisos y carpeta. */
function configurarImagenesCatracho() {
  const folder = getImageFolder_();
  const info = {
    success: true,
    service: CONFIG.SERVICE_NAME,
    folderName: folder.getName(),
    folderId: folder.getId(),
    folderUrl: folder.getUrl()
  };
  Logger.log(JSON.stringify(info, null, 2));
  return info;
}

/** Lee primero e.parameter (formulario) y admite JSON como alternativa. */
function readPayload_(e) {
  if (!e) throw new Error('No se recibió ninguna solicitud.');

  const params = e.parameter || {};
  if (params.requestId || params.base64) {
    return params;
  }

  const body = e.postData && e.postData.contents
    ? String(e.postData.contents)
    : '';

  if (!body) throw new Error('La solicitud llegó vacía.');

  // Compatibilidad opcional con clientes que envíen JSON.
  if (body.trim().charAt(0) === '{') {
    return JSON.parse(body);
  }

  // Alternativa para formularios URL-encoded si e.parameter viniera vacío.
  const parsed = {};
  body.split('&').forEach(function (part) {
    if (!part) return;
    const index = part.indexOf('=');
    const key = index >= 0 ? part.substring(0, index) : part;
    const value = index >= 0 ? part.substring(index + 1) : '';
    parsed[decodeURIComponent(key.replace(/\+/g, ' '))] =
      decodeURIComponent(value.replace(/\+/g, ' '));
  });
  return parsed;
}

function getImageFolder_() {
  const properties = PropertiesService.getScriptProperties();
  const storedId = properties.getProperty('CM_IMAGE_FOLDER_ID');

  if (storedId) {
    try {
      return DriveApp.getFolderById(storedId);
    } catch (ignored) {
      properties.deleteProperty('CM_IMAGE_FOLDER_ID');
    }
  }

  const folders = DriveApp.getFoldersByName(CONFIG.FOLDER_NAME);
  const folder = folders.hasNext()
    ? folders.next()
    : DriveApp.createFolder(CONFIG.FOLDER_NAME);

  properties.setProperty('CM_IMAGE_FOLDER_ID', folder.getId());
  return folder;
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

  Object.keys(all).forEach(function (key) {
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
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function jsonpOutput_(callback, data) {
  if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(callback)) {
    return jsonOutput_({ success: false, status: 'error', error: 'Callback inválido.' });
  }
  return ContentService
    .createTextOutput(callback + '(' + JSON.stringify(data) + ');')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}
