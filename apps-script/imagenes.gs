/**
 * CATRACHO MÓVIL — COMPLEMENTO DE LOGOTIPOS
 * Guarda exclusivamente la URL de Cloudinary en la columna H.
 *
 * Configuración:
 *   Spreadsheet ID: 1AK4gk7DtcOoifKl3FOTXdtxJ91MwRZn2hNvDzlmWclo
 *   Sheet GID:      729440644
 *   Encabezado H:   Logotipo (URL, opcional)
 *
 * Implementación:
 *   1. Crear un proyecto Apps Script independiente.
 *   2. Pegar este archivo.
 *   3. Implementar como aplicación web: ejecutar como propietario,
 *      acceso para cualquier usuario.
 *   4. Copiar la URL /exec y colocarla en IMAGE_UPLOAD_API del formulario.
 *
 * El formulario debe llamar este endpoint DESPUÉS de recibir success:true
 * del Apps Script general, enviando { logotipoUrl: secure_url }.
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

    if (!logoUrl) {
      return json_({ success: false, error: "No se recibió la URL del logotipo." });
    }
    if (!/^https:\/\/res\.cloudinary\.com\//i.test(logoUrl)) {
      return json_({ success: false, error: "La URL no pertenece a Cloudinary." });
    }

    lock.waitLock(30000);

    const props = PropertiesService.getScriptProperties();
    const queue = JSON.parse(props.getProperty(CM_IMAGE_CONFIG.queueProperty) || "[]");
    queue.push({ url: logoUrl, queuedAt: new Date().toISOString() });
    props.setProperty(CM_IMAGE_CONFIG.queueProperty, JSON.stringify(queue));

    const result = processLogoQueue_(props);
    return json_({ success: true, queued: true, processed: result.processed });
  } catch (err) {
    return json_({ success: false, error: String(err && err.message || err) });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function processLogoQueue_(props) {
  const queue = JSON.parse(props.getProperty(CM_IMAGE_CONFIG.queueProperty) || "[]");
  if (!queue.length) return { processed: 0 };

  const spreadsheet = SpreadsheetApp.openById(CM_IMAGE_CONFIG.spreadsheetId);
  const sheet = spreadsheet.getSheets().find(s => s.getSheetId() === CM_IMAGE_CONFIG.sheetGid);
  if (!sheet) throw new Error("No se encontró la pestaña configurada (GID 729440644).");

  const header = String(sheet.getRange(4, CM_IMAGE_CONFIG.logoColumn).getDisplayValue()).trim();
  if (header !== CM_IMAGE_CONFIG.expectedHeader) {
    throw new Error('El encabezado de H4 no coincide. Se esperaba: "' +
      CM_IMAGE_CONFIG.expectedHeader + '". Se encontró: "' + header + '".');
  }

  // La solicitud llega después de que el Apps Script general confirma el alta.
  // Se anexa la URL a la última fila de datos cuya celda H todavía esté vacía.
  const firstDataRow = 5;
  const lastRow = sheet.getLastRow();
  if (lastRow < firstDataRow) throw new Error("Todavía no hay registros para anexar el logotipo.");

  let targetRow = 0;
  for (let row = lastRow; row >= firstDataRow; row--) {
    const name = String(sheet.getRange(row, 1).getDisplayValue()).trim();
    const currentLogo = String(sheet.getRange(row, CM_IMAGE_CONFIG.logoColumn).getDisplayValue()).trim();
    if (name && !currentLogo) {
      targetRow = row;
      break;
    }
  }
  if (!targetRow) throw new Error("No se encontró una fila reciente sin logotipo.");

  const item = queue.shift();
  sheet.getRange(targetRow, CM_IMAGE_CONFIG.logoColumn).setValue(item.url);
  SpreadsheetApp.flush();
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
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Prueba manual desde el editor: verifica hoja, GID y encabezado sin escribir. */
function verificarConfiguracion() {
  const ss = SpreadsheetApp.openById(CM_IMAGE_CONFIG.spreadsheetId);
  const sh = ss.getSheets().find(s => s.getSheetId() === CM_IMAGE_CONFIG.sheetGid);
  if (!sh) throw new Error("No se encontró la pestaña indicada.");
  const header = sh.getRange(4, CM_IMAGE_CONFIG.logoColumn).getDisplayValue();
  if (header !== CM_IMAGE_CONFIG.expectedHeader) {
    throw new Error("Encabezado inesperado en H4: " + header);
  }
  Logger.log("Configuración correcta: " + sh.getName() + " / H4 = " + header);
}
