// ============================================================
//  DASHBOARD TEMPAHAN — INSTITUT TEKNOLOGI UNGGAS
//  Code.gs v5.2 — Fix: email column display in table view
// ============================================================

// ── SUMBER TEMPAHAN ──
const SOURCES = [
  { id: '1eiHYWxtkdOrf9FU_vvutbESskAY9klFtWtKpsFYbM_s', gid: 970969483,  label: 'ANAK PUYUH PENELUR' },
  { id: '1HbXJUqBOyu-dUixgaPNlFfZhPqLibq_AeVju2JfbYfU', gid: 1049901411, label: 'ANAK PUYUH PEDAGING' },
  { id: '1mmB7bVyPvAE4SPSoQp5EiSQUGxa9XgbMg63U90lexHA', gid: 1860060742, label: 'TELUR PUYUH PENELUR BERNAS' },
  { id: '1v6nnt-6wFp4ha_QfjORBQ5Gh6gOg0p0VxKc-FSbG5qI', gid: 952460545,  label: 'TELUR PUYUH PEDAGING BERNAS' },
  { id: '131xIA9dGUmNc6CrWN-4R7N6t4f-bZQ9jSwx0pdzjMHg', gid: 182238238,  label: 'TELUR BERNAS AYAM KAMPUNG' },
  { id: '1kl6M-eDIJ7lHvX84sijOYdgJKbk4OLhW4Sk5eseLoz0', gid: 906497168,  label: 'ANAK AYAM KAMPUNG' }
];

// ── SUMBER MAKLUMBALAS ──
const FEEDBACK_SOURCES = [
  { id: '1lmgqxrP1XpaUe5vSqxlf-nQ9JwtMXOnuXmJh2HQ2NPY', gid: 1367062394, label: 'Maklumbalas Telur Bernas' },
  { id: '1lmgqxrP1XpaUe5vSqxlf-nQ9JwtMXOnuXmJh2HQ2NPY', gid: 901732472,  label: 'Maklumbalas D.O.Q Puyuh' },
  { id: '1lmgqxrP1XpaUe5vSqxlf-nQ9JwtMXOnuXmJh2HQ2NPY', gid: 374231095,  label: 'Maklumbalas D.O.C Ayam Kampung' }
];

// ── NAMA KOLUM STATUS ──
const COL_STATUS    = 'STATUS TEMPAHAN';
const COL_NOTA      = 'NOTA ADMIN';
const COL_UPDATED   = 'DIKEMASKINI PADA';
const COL_UPDATEDBY = 'DIKEMASKINI OLEH';

const STATUS_LIST = ['Baru','Disahkan','Sedang Diproses','Siap Kutip','Selesai','Dibatalkan','Tak Ambil'];

// ------------------------------------------------------------------
// ENTRY POINT — GET
// ------------------------------------------------------------------
// ------------------------------------------------------------------
// AUTH — token sesi (disimpan di CacheService, 6 jam)
// ------------------------------------------------------------------
function issueToken_() {
  const t = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('tok_' + t, '1', 21600);
  return t;
}

function validateAuth_(params) {
  const tok = params && params.token;
  if (tok && /^[a-f0-9]{64}$/.test(tok) && CacheService.getScriptCache().get('tok_' + tok)) return null;
  return { success: false, code: 'AUTH', error: 'Sesi tamat. Sila log masuk semula.' };
}

function apiErrorOut_(obj, params) {
  const cb = params && params.callback;
  return ContentService
    .createTextOutput(cb ? cb + '(' + JSON.stringify(obj) + ')' : JSON.stringify(obj))
    .setMimeType(cb ? ContentService.MimeType.JAVASCRIPT : ContentService.MimeType.JSON);
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = params.action;
  if (params.callback && !/^[A-Za-z_$][\w$]{0,60}$/.test(params.callback)) delete params.callback;

  if (action) {
    try {
      if (action !== 'checkLogin') {
        const authErr = validateAuth_(params);
        if (authErr) return apiErrorOut_(authErr, params);
      }
      return handleApiGet_(action, params);
    } catch (err) {
      return apiErrorOut_({ success: false, error: 'Permintaan tidak sah.' }, params);
    }
  }

  // Dashboard kini di GitHub Pages sahaja
  return HtmlService.createHtmlOutput(
    '<div style="font-family:Arial,sans-serif;text-align:center;margin-top:48px">' +
    '<p>Dashboard Tempahan ITU telah dipindahkan.</p>' +
    '<a target="_top" href="https://stpuitu.github.io/admin/" style="background:#1b5e20;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold">Buka Dashboard</a></div>'
  ).setTitle('Dashboard Tempahan — ITU');
}

// ------------------------------------------------------------------
// ENTRY POINT — POST
// ------------------------------------------------------------------
function doPost(e) {
  try {
    const body   = JSON.parse(e.postData.contents || '{}');
    const action = body.action;

    if (action !== 'checkLogin' && action !== 'googleLogin') {
      const authErr = validateAuth_(body);
      if (authErr) return jsonOut_(authErr);
    }
    return handleApiPost_(action, body);
  } catch (err) {
    return jsonOut_({ success: false, error: err.message });
  }
}

function debugEmailRow15_() {
  var ss = SpreadsheetApp.openById('1HbXJUqBOyu-dUixgaPNlFfZhPqLibq_AeVju2JfbYfU');
  var sheet = ss.getSheetByName('Form Responses 1');
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  Logger.log('Headers: ' + JSON.stringify(headers));
  Logger.log('Row 2: ' + JSON.stringify(data[1]));
}

// ------------------------------------------------------------------
// API ROUTER — GET
// ------------------------------------------------------------------
function handleApiGet_(action, params) {
  var result;

  switch (action) {
    case 'getAllData':
      result = getAllData_();
      break;

    case 'getAllFeedback':
      result = getAllFeedback_();
      break;

    case 'checkLogin':
      result = checkLogin_(params.username, params.password);
      break;

    case 'exportCsv': {
      const filterParams = params.filter ? JSON.parse(params.filter) : null;
      const csv = exportToCsv_(filterParams);
      if (params.callback) {
        return ContentService
          .createTextOutput(params.callback + '(' + JSON.stringify(csv) + ')')
          .setMimeType(ContentService.MimeType.JAVASCRIPT);
      }
      return ContentService
        .createTextOutput(csv)
        .setMimeType(ContentService.MimeType.CSV);
    }

    case 'updateStatus': {
      var _id        = params.id;
      var _status    = params.status;
      var _notes     = params.notes || '';
      var _skipEmail = params.skipEmail === 'true';
      result = updateStatus_(_id, _status, _notes, _skipEmail);
      break;
    }

    case 'updateStatusBatch': {
      var _ids     = JSON.parse(params.ids || '[]');
      var _status2 = params.status;
      var _notes2  = params.notes || '';
      result = updateStatusBatch_(_ids, _status2, _notes2);
      break;
    }

    default:
      result = JSON.stringify({ success: false, error: 'Action tidak dikenali: ' + action });
  }

  if (params.callback) {
    return ContentService
      .createTextOutput(params.callback + '(' + result + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return jsonOut_(JSON.parse(result));
}

// ------------------------------------------------------------------
// API ROUTER — POST
// ------------------------------------------------------------------
function handleApiPost_(action, body) {
  switch (action) {
    case 'checkLogin':
      return jsonOut_(JSON.parse(checkLogin_(body.username, body.password)));

    case 'googleLogin':
      return jsonOut_(JSON.parse(googleLogin_(body.credential)));

    case 'getAllData':
      return jsonOut_(JSON.parse(getAllData_()));

    case 'getAllFeedback':
      return jsonOut_(JSON.parse(getAllFeedback_()));

    case 'exportCsv': {
      var filterObj = body.filter ? (typeof body.filter === 'string' ? JSON.parse(body.filter) : body.filter) : null;
      return jsonOut_({ success: true, csv: exportToCsv_(filterObj) });
    }

    case 'updateStatus':
      return jsonOut_(JSON.parse(updateStatus_(body.id, body.status, body.notes, body.skipEmail)));

    case 'updateStatusBatch':
      return jsonOut_(JSON.parse(updateStatusBatch_(body.ids, body.status, body.notes)));

    default:
      return jsonOut_({ success: false, error: 'Action tidak dikenali: ' + action });
  }
}

// ------------------------------------------------------------------
// HELPER: output JSON konsisten
// ------------------------------------------------------------------
function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ------------------------------------------------------------------
// LOGIN — credentials dari Script Properties (bukan hardcoded)
// ------------------------------------------------------------------
function checkLogin_(username, password) {
  // Log masuk kata laluan dimatikan — guna Google Sign-In (googleLogin_) sahaja
  return JSON.stringify({ success: false, error: 'Log masuk kata laluan telah dimatikan. Sila guna Google Sign-In.' });
  try {
    const props     = PropertiesService.getScriptProperties();
    const validUser = props.getProperty('ADMIN_USERNAME');
    const validPass = props.getProperty('ADMIN_PASSWORD');

    if (!validUser || !validPass) {
      return JSON.stringify({ success: false, error: 'Konfigurasi admin tidak dijumpai.' });
    }

    const cache = CacheService.getScriptCache();
    const fails = Number(cache.get('login_fails') || 0);
    if (fails >= 10) {
      return JSON.stringify({ success: false, error: 'Terlalu banyak cubaan gagal. Cuba lagi dalam 15 minit.' });
    }

    if (username === validUser && password === validPass) {
      cache.remove('login_fails');
      return JSON.stringify({ success: true, token: issueToken_() });
    }

    cache.put('login_fails', String(fails + 1), 900);
    return JSON.stringify({ success: false, error: 'Username atau password salah.' });
  } catch(e) {
    return JSON.stringify({ success: false, error: e.message });
  }
}

// ------------------------------------------------------------------
// HELPER: Cari sheet ikut GID
// ------------------------------------------------------------------
function getSheetByGid_(spreadsheet, gid) {
  const sheets = spreadsheet.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (sheets[i].getSheetId() == gid) return sheets[i];
  }
  return spreadsheet.getSheets()[0];
}

// ------------------------------------------------------------------
// HELPER: Cari kolum ikut nama header — return index 0-based
// ------------------------------------------------------------------
function findColumnByName_(headers, colName) {
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i]).trim().toLowerCase() === colName.trim().toLowerCase()) return i;
  }
  return -1;
}

// ------------------------------------------------------------------
// HELPER: Cari atau cipta kolum — return index 0-based
// ------------------------------------------------------------------
function getOrCreateColumn_(sheet, colName) {
  const lastCol   = sheet.getLastColumn();
  const headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  for (var i = 0; i < headerRow.length; i++) {
    if (String(headerRow[i]).trim().toLowerCase() === colName.toLowerCase()) return i;
  }

  const newColNum = lastCol + 1;
  const newColIdx = lastCol;
  sheet.getRange(1, newColNum).setValue(colName);
  sheet.getRange(1, newColNum)
    .setBackground('#135c2d')
    .setFontColor('#ffffff')
    .setFontWeight('bold');

  return newColIdx;
}

// ------------------------------------------------------------------
// HELPER: Cari index kolum ikut regex pattern
// ------------------------------------------------------------------
function findColumnIndex_(headers, pattern) {
  for (var i = 0; i < headers.length; i++) {
    if (pattern.test(String(headers[i]).trim())) return i;
  }
  return -1;
}

// ------------------------------------------------------------------
// HELPER: Escape HTML
// ------------------------------------------------------------------
function escapeHtmlSrv_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ------------------------------------------------------------------
// HANTAR EMAIL NOTIFIKASI STATUS KEPADA PEMBELI
// ------------------------------------------------------------------
function sendStatusEmail_(buyerEmail, buyerName, productLabel, status, notes) {
  try {
    if (!buyerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) return;

    var statusMap = {
      'Baru'            : { bm: '🆕 Baru',            en: 'New' },
      'Disahkan'        : { bm: '✅ Disahkan',         en: 'Confirmed' },
      'Sedang Diproses' : { bm: '⚙️ Sedang Diproses', en: 'In Process' },
      'Siap Kutip'      : { bm: '📦 Siap Kutip',       en: 'Ready for Collection' },
      'Selesai'         : { bm: '🎉 Selesai',          en: 'Completed' },
      'Dibatalkan'      : { bm: '❌ Dibatalkan',        en: 'Cancelled' },
      'Tak Ambil'       : { bm: '⚠️ Tak Ambil',        en: 'Uncollected' }
    };

    var statusInfo   = statusMap[status] || { bm: status, en: status };
    var safeName     = escapeHtmlSrv_(buyerName || 'Pelanggan');
    var safeProduct  = escapeHtmlSrv_(productLabel);
    var safeStatus   = escapeHtmlSrv_(statusInfo.bm);
    var safeStatusEn = escapeHtmlSrv_(statusInfo.en);
    var safeNotes    = notes ? escapeHtmlSrv_(notes) : '';

    var notesRow = safeNotes
      ? '<tr><td style="padding:8px 0 4px;color:#555;font-size:13px;"><strong>Nota Admin / Admin Note:</strong></td></tr>'
        + '<tr><td style="padding:6px 12px;background:#f9fafb;border-left:3px solid #135c2d;font-size:13px;color:#374151;">' + safeNotes + '</td></tr>'
      : '';

    var htmlBody = '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>'
      + '<body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,sans-serif;">'
      + '<table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 0;">'
      + '<tr><td align="center">'
      + '<table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">'
      + '<tr><td style="background:#135c2d;padding:24px 32px;">'
      + '<h2 style="margin:0;color:#ffffff;font-size:20px;">Institut Teknologi Unggas (ITU)</h2>'
      + '<p style="margin:4px 0 0;color:#a7f3d0;font-size:13px;">Notifikasi Status Tempahan / Order Status Notification</p>'
      + '</td></tr>'
      + '<tr><td style="padding:28px 32px;">'
      + '<p style="margin:0 0 16px;font-size:15px;color:#111827;">Salam sejahtera, <strong>' + safeName + '</strong>,</p>'
      + '<p style="margin:0 0 16px;font-size:14px;color:#374151;">Status tempahan anda telah dikemaskini. / Your order status has been updated.</p>'
      + '<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:6px;overflow:hidden;margin-bottom:20px;">'
      + '<tr><td style="background:#f9fafb;padding:10px 16px;font-size:12px;font-weight:bold;color:#6b7280;text-transform:uppercase;letter-spacing:0.5px;">PRODUK / PRODUCT</td></tr>'
      + '<tr><td style="padding:12px 16px;font-size:15px;font-weight:bold;color:#111827;">' + safeProduct + '</td></tr>'
      + '<tr><td style="background:#f9fafb;padding:10px 16px;font-size:12px;font-weight:bold;color:#6b7280;text-transform:uppercase;letter-spacing:0.5px;">STATUS BARU / NEW STATUS</td></tr>'
      + '<tr><td style="padding:12px 16px;font-size:18px;font-weight:bold;color:#135c2d;">' + safeStatus
      +   ' <span style="font-size:13px;color:#6b7280;font-weight:normal;">(' + safeStatusEn + ')</span></td></tr>'
      + '</table>'
      + '<table width="100%" cellpadding="0" cellspacing="0">' + notesRow + '</table>'
      + '<p style="margin:20px 0 0;font-size:12px;color:#9ca3af;">Emel ini dijana secara automatik. Sila hubungi kami jika ada sebarang pertanyaan.<br>'
      + 'This is an automated email. Please contact us if you have any questions.</p>'
      + '</td></tr>'
      + '<tr><td style="background:#135c2d;padding:16px 32px;text-align:center;">'
      + '<p style="margin:0;color:#a7f3d0;font-size:12px;">© Institut Teknologi Unggas (ITU)</p>'
      + '</td></tr>'
      + '</table></td></tr></table></body></html>';

    MailApp.sendEmail({
      to      : buyerEmail,
      subject : '[ITU] Status Tempahan: ' + statusInfo.bm + ' — ' + productLabel,
      htmlBody: htmlBody
    });
  } catch(e) {
    Logger.log('[sendStatusEmail ERROR] ' + e.message);
  }
}

// ------------------------------------------------------------------
// AMBIL SEMUA DATA TEMPAHAN
// FIX v5.2: Buang key collision rename (_idx suffix) supaya kolum
// seperti "Email Address" display betul dalam table view dashboard
// ------------------------------------------------------------------
function getAllData_() {
  const allRows = [];

  const STATUS_COL_PATTERNS = [
    COL_STATUS.toLowerCase(),
    COL_NOTA.toLowerCase(),
    COL_UPDATED.toLowerCase(),
    COL_UPDATEDBY.toLowerCase(),
    /^status(\s*tempahan)?$/,
    /^nota(\s*admin)?$/,
    /^dikemaskini(\s*pada)?$/,
    /^dikemaskini(\s*oleh)?$/
  ];

  function isStatusCol(headerName) {
    var h = String(headerName).trim().toLowerCase();
    return STATUS_COL_PATTERNS.some(function(p) {
      return p instanceof RegExp ? p.test(h) : h === p;
    });
  }

  for (var s = 0; s < SOURCES.length; s++) {
    var source = SOURCES[s];
    try {
      var ss    = SpreadsheetApp.openById(source.id);
      var sheet = getSheetByGid_(ss, source.gid);
      var data  = sheet.getDataRange().getValues();

      if (data.length < 2) continue;

      var headers = data[0].map(function(h) { return String(h).trim(); });

      var iStatus    = findColumnByName_(headers, COL_STATUS);
      if (iStatus < 0) iStatus = headers.findIndex(function(h) { return /^status(\s*tempahan)?$/i.test(h); });

      var iNota      = findColumnByName_(headers, COL_NOTA);
      if (iNota < 0) iNota = headers.findIndex(function(h) { return /^nota(\s*admin)?$/i.test(h); });

      var iUpdated   = findColumnByName_(headers, COL_UPDATED);
      if (iUpdated < 0) iUpdated = headers.findIndex(function(h) { return /^dikemaskini(\s*pada)?$/i.test(h); });

      var iUpdatedBy = findColumnByName_(headers, COL_UPDATEDBY);
      if (iUpdatedBy < 0) iUpdatedBy = headers.findIndex(function(h) { return /^dikemaskini(\s*oleh)?$/i.test(h); });

      for (var i = 1; i < data.length; i++) {
        var row = data[i];

        var firstDataCol = headers.findIndex(function(h) { return h !== '' && !isStatusCol(h); });
        var firstVal = firstDataCol >= 0 ? row[firstDataCol] : row[0];
        if (!firstVal || String(firstVal).trim() === '') continue;

        var obj = {
          _id        : source.id + '__' + source.gid + '__' + (i + 1),
          _source    : source.label,
          _sourceId  : source.id,
          _sourceGid : source.gid,
          _rowIndex  : i + 1,
          _sheetName : sheet.getName()
        };

        headers.forEach(function(h, idx) {
          if (!h || h === '') return;
          if (isStatusCol(h)) return;

          var val = row[idx];
          if (val instanceof Date) {
            val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm:ss');
          }

          // FIX v5.2: Guna nama header asal terus — jangan rename dengan _idx
          // Semua spreadsheet ada struktur kolum yang sama, nilai akan overwrite
          // dengan betul dan display konsisten dalam table view
          obj[h] = (val !== undefined && val !== null) ? val : '';
        });

        obj._status    = (iStatus    >= 0 && row[iStatus]    != null && String(row[iStatus]).trim()    !== '') ? String(row[iStatus])    : 'Baru';
        obj._notes     = (iNota      >= 0 && row[iNota]      != null && String(row[iNota]).trim()      !== '') ? String(row[iNota])      : '';
        obj._updatedAt = (iUpdated   >= 0 && row[iUpdated]   != null && String(row[iUpdated]).trim()   !== '') ? String(row[iUpdated])   : '';
        obj._updatedBy = (iUpdatedBy >= 0 && row[iUpdatedBy] != null && String(row[iUpdatedBy]).trim() !== '') ? String(row[iUpdatedBy]) : '';

        allRows.push(obj);
      }
    } catch(e) {
      Logger.log('[ERROR] ' + source.label + ': ' + e.message);
    }
  }

  return JSON.stringify(allRows);
}

// ------------------------------------------------------------------
// AMBIL SEMUA MAKLUMBALAS
// ------------------------------------------------------------------
function getAllFeedback_() {
  const allRows = [];

  for (var s = 0; s < FEEDBACK_SOURCES.length; s++) {
    var source = FEEDBACK_SOURCES[s];
    try {
      var ss    = SpreadsheetApp.openById(source.id);
      var sheet = getSheetByGid_(ss, source.gid);
      var data  = sheet.getDataRange().getValues();

      if (data.length < 2) continue;

      var headers = data[0].map(function(h) { return String(h).trim(); });

      for (var i = 1; i < data.length; i++) {
        var row = data[i];

        if (!row[0] || String(row[0]).trim() === '') continue;

        var obj = {
          _id     : source.id + '__' + source.gid + '__' + (i + 1),
          _source : source.label,
          _rowIdx : i + 1
        };

        headers.forEach(function(h, idx) {
          if (!h || h === '') return;
          var val = row[idx];
          if (val instanceof Date) {
            val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm:ss');
          }
          obj[h] = (val !== undefined && val !== null) ? val : '';
        });

        allRows.push(obj);
      }
    } catch(e) {
      Logger.log('[ERROR Feedback] ' + source.label + ': ' + e.message);
    }
  }

  return JSON.stringify(allRows);
}

// ------------------------------------------------------------------
// KEMASKINI STATUS TEMPAHAN
// ------------------------------------------------------------------
function updateStatusCore_(id, status, notes, skipEmail) {
  try {
    if (STATUS_LIST.indexOf(status) < 0) {
      return JSON.stringify({ success: false, error: 'Status tidak sah.' });
    }

    var parts = id.split('__');
    if (parts.length < 3) return JSON.stringify({ success: false, error: 'ID tidak sah.' });

    var sourceId  = parts[0];
    var gid       = parseInt(parts[1]);
    var rowIndex  = parseInt(parts[2]);

    var ss    = SpreadsheetApp.openById(sourceId);
    var sheet = getSheetByGid_(ss, gid);

    var iStatus    = getOrCreateColumn_(sheet, COL_STATUS)    + 1;
    var iNota      = getOrCreateColumn_(sheet, COL_NOTA)      + 1;
    var iUpdated   = getOrCreateColumn_(sheet, COL_UPDATED)   + 1;
    var iUpdatedBy = getOrCreateColumn_(sheet, COL_UPDATEDBY) + 1;

    var now  = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm');
    var user = Session.getActiveUser().getEmail() || 'Admin';

    sheet.getRange(rowIndex, iStatus).setValue(status);
    sheet.getRange(rowIndex, iNota).setValue(notes || '');
    sheet.getRange(rowIndex, iUpdated).setValue(now);
    sheet.getRange(rowIndex, iUpdatedBy).setValue(user);

    var statusColors = {
      'Baru'            : { bg: '#dbeafe', font: '#1e40af' },
      'Disahkan'        : { bg: '#d1fae5', font: '#065f46' },
      'Sedang Diproses' : { bg: '#fef3c7', font: '#92400e' },
      'Siap Kutip'      : { bg: '#ede9fe', font: '#5b21b6' },
      'Selesai'         : { bg: '#bbf7d0', font: '#14532d' },
      'Dibatalkan'      : { bg: '#fee2e2', font: '#991b1b' },
      'Tak Ambil'       : { bg: '#fef9c3', font: '#854d0e' }
    };
    var color = statusColors[status];
    if (color) {
      sheet.getRange(rowIndex, iStatus)
        .setBackground(color.bg)
        .setFontColor(color.font)
        .setFontWeight('bold');
    }

    if (skipEmail !== true) {
      try {
        var refreshedData  = sheet.getDataRange().getValues();
        var refreshHeaders = refreshedData[0].map(function(h) { return String(h).trim(); });
        var refreshRow     = refreshedData[rowIndex - 1];

        var iEmail = findColumnIndex_(refreshHeaders, /email/i);
        var iName  = findColumnIndex_(refreshHeaders, /nama\s*pembeli|nama\s*penuh|^nama$/i);

        var buyerEmail = iEmail >= 0 ? String(refreshRow[iEmail] || '').trim() : '';
        var buyerName  = iName  >= 0 ? String(refreshRow[iName]  || '').trim() : '';

        var productLabel = sheet.getName();
        for (var si = 0; si < SOURCES.length; si++) {
          if (SOURCES[si].id === sourceId && SOURCES[si].gid == gid) {
            productLabel = SOURCES[si].label;
            break;
          }
        }

        if (buyerEmail) {
          sendStatusEmail_(buyerEmail, buyerName, productLabel, status, notes);
        }
      } catch(emailErr) {
        Logger.log('[updateStatus email ERROR] ' + emailErr.message);
      }
    }

    return JSON.stringify({ success: true });
  } catch(e) {
    return JSON.stringify({ success: false, error: e.message });
  }
}

// ------------------------------------------------------------------
// KEMASKINI STATUS BATCH
// ------------------------------------------------------------------
function updateStatus_(id, status, notes, skipEmail) {
  const p = String(id || '').split('__');
  const okSource = SOURCES.some(function(s) { return s.id === p[0] && String(s.gid) === String(parseInt(p[1])); });
  if (!okSource) return JSON.stringify({ success: false, error: 'ID tidak sah.' });

  const lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) {
    return JSON.stringify({ success: false, error: 'Sistem sibuk, sila cuba lagi.' });
  }
  try {
    return updateStatusCore_(id, status, notes, skipEmail === true || skipEmail === 'true');
  } finally {
    lock.releaseLock();
  }
}

function updateStatusBatch_(ids, status, notes) {
  try {
    if (STATUS_LIST.indexOf(status) < 0) {
      return JSON.stringify({ success: false, error: 'Status tidak sah.' });
    }

    var count  = 0;
    var errors = [];

    ids.forEach(function(id) {
      var res = JSON.parse(updateStatus_(id, status, notes, true));
      if (res.success) count++;
      else errors.push(res.error);
    });

    return JSON.stringify({ success: true, count: count, errors: errors });
  } catch(e) {
    return JSON.stringify({ success: false, error: e.message });
  }
}

// ------------------------------------------------------------------
// EKSPORT CSV
// ------------------------------------------------------------------
function exportToCsv_(filterParams) {
  var allData = JSON.parse(getAllData_());
  var filtered = allData;

  if (filterParams) {
    var f = typeof filterParams === 'string' ? JSON.parse(filterParams) : filterParams;

    if (f.source && f.source !== 'all') filtered = filtered.filter(function(r) { return r._source === f.source; });
    if (f.status && f.status !== 'all') filtered = filtered.filter(function(r) { return r._status === f.status; });

    if (f.month && f.month !== 'all') {
      filtered = filtered.filter(function(r) {
        var tsKey = Object.keys(r).find(function(k) { return !k.startsWith('_') && /timestamp|tarikh|masa|date/i.test(k); });
        if (!tsKey || !r[tsKey]) return false;
        var parts = String(r[tsKey]).split('/');
        return parts.length >= 2 && parts[1] === f.month;
      });
    }
    if (f.year && f.year !== 'all') {
      filtered = filtered.filter(function(r) {
        var tsKey = Object.keys(r).find(function(k) { return !k.startsWith('_') && /timestamp|tarikh|masa|date/i.test(k); });
        if (!tsKey || !r[tsKey]) return false;
        var parts = String(r[tsKey]).split('/');
        return parts.length >= 3 && parts[2].startsWith(f.year);
      });
    }
  }

  if (filtered.length === 0) return '';

  var headerSet = new Set();
  filtered.forEach(function(row) {
    Object.keys(row).forEach(function(k) { if (!k.startsWith('_')) headerSet.add(k); });
  });

  var contentHeaders = [...headerSet];
  var extraCols      = ['_source','_status','_notes','_updatedAt','_updatedBy'];
  var displayHeaders = ['Sumber Produk','Status Tempahan','Nota Admin','Dikemaskini Pada','Dikemaskini Oleh'];
  var allHeaders     = contentHeaders.concat(displayHeaders);

  var rows = [allHeaders.join(',')];
  filtered.forEach(function(row) {
    var vals = contentHeaders.map(function(h) {
      return csvCell_(row[h]);
    }).concat(extraCols.map(function(k) {
      return csvCell_(row[k]);
    }));
    rows.push(vals.join(','));
  });

  return rows.join('\n');
}

// Neutralkan formula spreadsheet dalam CSV (=, +, -, @, tab, CR) — elak CSV injection
function csvCell_(v) {
  var s = String(v === undefined || v === null ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}


// ------------------------------------------------------------------
// LOG MASUK GOOGLE — ID token disahkan di server; hanya e-mel dalam senarai dibenarkan
// ------------------------------------------------------------------
const GOOGLE_CLIENT_ID = '33569332646-7iheshen1n91soshvl4ctahe7h6jo2na.apps.googleusercontent.com';
const ADMIN_EMAILS = ['tempahanitu@gmail.com', 'burn.kajang@gmail.com', 'nuradibah@dvs.gov.my'];

function googleLogin_(credential) {
  const GAGAL = JSON.stringify({ success: false, error: 'Akaun Google ini tidak dibenarkan.' });
  try {
    const cache = CacheService.getScriptCache();
    const fails = Number(cache.get('glogin_fails') || 0);
    if (fails >= 20) {
      return JSON.stringify({ success: false, error: 'Terlalu banyak cubaan gagal. Cuba lagi dalam 15 minit.' });
    }
    const tok = String(credential || '');
    let ok = false, email = '';
    if (tok && tok.length <= 4000) {
      const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(tok), { muteHttpExceptions: true });
      if (res.getResponseCode() === 200) {
        const p = JSON.parse(res.getContentText());
        email = String(p.email || '').toLowerCase();
        ok = p.aud === GOOGLE_CLIENT_ID &&
             (p.iss === 'accounts.google.com' || p.iss === 'https://accounts.google.com') &&
             Number(p.exp) > Date.now() / 1000 &&
             String(p.email_verified) === 'true' &&
             ADMIN_EMAILS.indexOf(email) >= 0;
      }
    }
    if (!ok) {
      cache.put('glogin_fails', String(fails + 1), 900);
      return GAGAL;
    }
    cache.remove('glogin_fails');
    return JSON.stringify({ success: true, token: issueToken_(), email: email });
  } catch (e) {
    return JSON.stringify({ success: false, error: 'Ralat sistem. Sila cuba lagi.' });
  }
}

// Jalankan SEKALI dari editor untuk beri kebenaran UrlFetch
function sediaGoogleLoginSekali() {
  UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=x', { muteHttpExceptions: true });
  Logger.log('SEDIA');
}
