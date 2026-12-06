/**
 * CATRACHO MÓVIL — COMPLEMENTO DE LOGOTIPOS
 * Guarda exclusivamente la URL de Cloudinary en la columna H.
 *
 * Spreadsheet ID: 1AK4gk7DtcOoifKl3FOTXdtxJ91MwRZn2hNvDzlmWclo
 * Sheet GID:      729440644
 * Encabezado H4:  Logotipo (URL, opcional)
 *
 * Despliegue: proyecto Apps Script independiente, aplicación web,
 * ejecutar como propietario y acceso para cualquier usuario.
 *
 * El formulario llama este endpoint DESPUÉS de recibir success:true
 * del Apps Script general y envía { logotipoUrl: secure_url }.
 */
const CM_IMAGE_CONFIG = {
  spreadsheetId: "1AK4gk7DtcOoifKl3FOTXdtxJ91MwRZn2hNvDzlmWclo",
  sheetGid: 729440644,
  logoColumn: 8,
  expectedHeader: "Logotipo (URL, opcional)",
  queueProperty: "CM_LOGO_QUEUE"
};

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const body = parseRequest_(e);
    const logoUrl = String(body.logotipoUrl || body.logoUrl || "").trim();
    if (!logoUrl) return json_({ success: false, error: "No se recibió la URL del logotipo." });
    if (!/^https:\/\/res\.cloudinary\.com\//i.test(logoUrl)) {
      return json_({ success: false, error: "La URL no pertenece a Cloudinary." });
    }

    lock.waitLock(30000);
    const props = PropertiesService.getScriptProperties();
    const queue = JSON.parse(props.getProperty(CM_IMAGE_CONFIG.queueProperty) || "[]");
    queue.push({ url: logoUrl, queuedAt: new Date().toISOString() });
    props.setProperty(CM_IMAGE_CONFIG.queueProperty, JSON.stringify(queue));

    const result = processLogoQueue_(props);
    return json_({ success: true, queued: true, processed: result.processed, row: result.row });
  } catch (err) {
    return json_({ success: false, error: String(err && err.message || err) });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function processLogoQueue_(props) {
  const queue = JSON.parse(props.getProperty(CM_IMAGE_CONFIG.queueProperty) || "[]");
  if (!queue.length) return { processed: 0, row: null };

  const ss = SpreadsheetApp.openById(CM_IMAGE_CONFIG.spreadsheetId);
  const sheet = ss.getSheets().find(s => s.getSheetId() === CM_IMAGE_CONFIG.sheetGid);
  if (!sheet) throw new Error("No se encontró la pestaña configurada (GID 729440644).");

  const header = String(sheet.getRange(4, CM_IMAGE_CONFIG.logoColumn).getDisplayValue()).trim();
  if (header !== CM_IMAGE_CONFIG.expectedHeader) {
    throw new Error('El encabezado de H4 no coincide. Se esperaba "' +
      CM_IMAGE_CONFIG.expectedHeader + '" y se encontró "' + header + '".');
  }

  // El Apps Script general ya confirmó el alta. Se anexa la URL
  // a la columna H de la última fila registrada, bajo bloqueo.
  const firstDataRow = 5;
  const targetRow = sheet.getLastRow();
  if (targetRow < firstDataRow) throw new Error("Todavía no hay registros para anexar el logotipo.");
  const cell = sheet.getRange(targetRow, CM_IMAGE_CONFIG.logoColumn);
  if (String(cell.getDisplayValue()).trim()) {
    throw new Error("La columna H de la última fila ya contiene un logotipo.");
  }

  const item = queue[0];
  cell.setValue(item.url);
  SpreadsheetApp.flush();
  queue.shift();
  props.setProperty(CM_IMAGE_CONFIG.queueProperty, JSON.stringify(queue));
  return { processed: 1, row: targetRow };
}

function parseRequest_(e) {
  if (e && e.parameter && Object.keys(e.parameter).length) return e.parameter;
  const raw = e && e.postData && e.postData.contents;
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (_) { return {}; }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Ejecutar manualmente para comprobar hoja, pestaña y encabezado. No escribe. */
function verificarConfiguracion() {
  const ss = SpreadsheetApp.openById(CM_IMAGE_CONFIG.spreadsheetId);
  const sh = ss.getSheets().find(s => s.getSheetId() === CM_IMAGE_CONFIG.sheetGid);
  if (!sh) throw new Error("No se encontró la pestaña indicada.");
  const header = sh.getRange(4, CM_IMAGE_CONFIG.logoColumn).getDisplayValue();
  if (header !== CM_IMAGE_CONFIG.expectedHeader) throw new Error("Encabezado inesperado en H4: " + header);
  Logger.log("Configuración correcta: " + sh.getName() + " / H4 = " + header);
}
