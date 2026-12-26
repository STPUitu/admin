// ══════════════════════════════════════════════
//  CONFIG — tukar URL ni kepada GAS /exec URL
// ══════════════════════════════════════════════
var GAS_URL = 'https://script.google.com/macros/s/AKfycbxbA0IJES5WPVo-U7u5rUuTCleHzwIPYejDfwxpJ9cnDQsgpekSRKETtfDqkDnVjZJSDA/exec';
var TOKEN_KEY = 'itu_dashboard_token';

// ══════════════════════════════════════════════
//  HELPER: panggil GAS API via POST (token tidak dalam URL)
// ══════════════════════════════════════════════
function gasCall(params) {
  // POST text/plain (tanpa preflight CORS): token & parameter dalam badan, bukan dalam URL
  var body = Object.assign({}, params);
  var tok = sessionStorage.getItem(TOKEN_KEY);
  if (tok) body.token = tok;
  var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var timer = setTimeout(function() { if (ctrl) ctrl.abort(); }, 30000);
  return fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
      clearTimeout(timer);
      if (data && data.code === 'AUTH' && params.action !== 'checkLogin') sessionExpired();
      return data;
    })
    .catch(function(err) {
      clearTimeout(timer);
      throw new Error(err && err.name === 'AbortError' ? 'Timeout — tiada response dari GAS' : 'Gagal sambung ke GAS');
    });
}

// Sesi tamat / token tidak sah -> kembali ke skrin log masuk
function sessionExpired() {
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  var ls = document.getElementById('loginScreen');
  if (!ls) return;
  ls.classList.remove('hidden');
  ls.classList.remove('fade-out');
  var errEl = document.getElementById('loginError');
  if (errEl) { errEl.textContent = '⚠️ Sesi tamat. Sila log masuk semula.'; errEl.classList.add('show'); }
}

// gasGet dan gasPost kedua-duanya guna POST text/plain (token dalam badan permintaan)
function gasGet(params) {
  return gasCall(params);
}

function gasPost(body) {
  return gasCall(body);
}

// ══════════════════════════════════════════════
//  STATE
// ══════════════════════════════════════════════
var allData      = [];
var filteredData = [];
var currentPage  = 1;
var perPage      = 25;
var selectedIds  = new Set();
var currentModalId = null;
var chartInstances = {};
var dynamicHeaders = [];

var allFeedback      = [];
var filteredFeedback = [];
var fbCurrentPage    = 1;
var fbPerPage        = 10;
var fbActiveTab      = 'all';
var fbHeaders        = [];
var actionFilterIds  = null;
var actionWidgetMatches = [];

var MONTHS = ['','Jan','Feb','Mac','Apr','Mei','Jun','Jul','Ogos','Sep','Okt','Nov','Dis'];
var SESSION_KEY = 'itu_dashboard_auth';

// ══════════════════════════════════════════════
//  PWA: daftar service worker
// ══════════════════════════════════════════════
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function() {
    navigator.serviceWorker.register('./sw.js').catch(function(err) {
      console.warn('SW registration failed:', err);
    });
  });
}

// ══════════════════════════════════════════════
//  LOGIN / LOGOUT
// ══════════════════════════════════════════════
function isLoggedIn() { return sessionStorage.getItem(SESSION_KEY) === 'ok' && !!sessionStorage.getItem(TOKEN_KEY); }

window.onload = function() {
  initGoogleLogin();
  if (window.location.hash === '#orders') showPage('orders');
  if (isLoggedIn()) {
    document.getElementById('loginScreen').classList.add('hidden');
    loadAllData();
  }
};

var GOOGLE_CLIENT_ID = '33569332646-7iheshen1n91soshvl4ctahe7h6jo2na.apps.googleusercontent.com';

// Log masuk Google: ID token dihantar ke GAS (POST text/plain); GAS sahkan token + senarai e-mel dibenarkan
var loginPending = false;
async function googleLoginCb(resp) {
  if (loginPending) return;
  loginPending = true;
  var errEl = document.getElementById('loginError');
  errEl.classList.remove('show');
  showLoading(true, 'Mengesahkan akaun Google…');
  try {
    var res = await gasCall({ action: 'googleLogin', credential: resp.credential });
    if (!res.success || !res.token) throw new Error(res.error || 'Akaun Google ini tidak dibenarkan.');
    sessionStorage.setItem(SESSION_KEY, 'ok');
    sessionStorage.setItem(TOKEN_KEY, res.token);
    document.getElementById('loginScreen').classList.add('hidden');
    await loadAllData();
  } catch (err) {
    errEl.textContent = '⚠️ ' + err.message;
    errEl.classList.add('show');
  } finally {
    loginPending = false;
    showLoading(false);
  }
}

function initGoogleLogin() {
  var t = 0, iv = setInterval(function() {
    if (window.google && google.accounts && google.accounts.id) {
      clearInterval(iv);
      google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: googleLoginCb });
      google.accounts.id.renderButton(document.getElementById('gBtn'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'ms', width: 280 });
    } else if (++t > 60) {
      clearInterval(iv);
      var e = document.getElementById('loginError');
      e.textContent = '⚠️ Google Sign-In tidak dapat dimuatkan. Semak sambungan internet.';
      e.classList.add('show');
    }
  }, 100);
}

function doLogout() { document.getElementById('logoutModal').showModal(); }
function closeLogoutModal() { document.getElementById('logoutModal').close(); }
function confirmLogout() {
  gasPost({ action: 'logout' }).catch(function(){});
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  document.getElementById('logoutModal').close();
  try { google.accounts.id.disableAutoSelect(); } catch (e) {}
  var ls = document.getElementById('loginScreen');
  ls.classList.remove('hidden');
  ls.classList.remove('fade-out');
  document.getElementById('loginError').classList.remove('show');
}
document.querySelectorAll('.clay-dialog').forEach(function(dialog) {
  dialog.addEventListener('click', function(event) {
    if (event.target === dialog) dialog.close();
  });
});
document.getElementById('orderModal').addEventListener('close', function() {
  if (!this.open) currentModalId = null;
});

// ══════════════════════════════════════════════
//  LOAD DATA
// ══════════════════════════════════════════════
// Google Forms kadangkala menukar huruf besar/kecil header ("Email Address" / "Email address").
// Satukan kunci yang hanya berbeza huruf supaya tidak menjadi dua lajur.
function samakanKunci(rows) {
  var rasmi = {};
  return rows.map(function(row) {
    var baharu = {};
    Object.keys(row).forEach(function(k) {
      if (k.startsWith('_')) { baharu[k] = row[k]; return; }
      var id = k.trim().toLowerCase();
      if (!rasmi[id]) rasmi[id] = k;
      baharu[rasmi[id]] = row[k];
    });
    return baharu;
  });
}

function loadAllData() {
  showLoading(true, 'Memuatkan dashboard…');

  return gasGet({ action: 'getAllData' })
    .then(function(data) {
      if (!Array.isArray(data)) throw new Error(data && data.error || 'Respons tempahan tidak sah.');
      allData = samakanKunci(data);
      allData.forEach(function(row){ row._status = normalizeStatusClient(row._status); });
      buildDynamicHeaders();
      buildFilters();
      applyFilter();
      renderDashboard();
      showLoading(false);
      document.getElementById('lastRefresh').textContent = new Date().toLocaleTimeString('ms-MY');
    })
    .catch(function(err) {
      showLoading(false); showToast('❌ Ralat: ' + err.message, 'error');
    });
}

function loadFeedbackData() {
  document.getElementById('fbCardList').innerHTML =
    '<div class="empty-state" role="status"><span class="clay-loader" aria-hidden="true"><span></span><span></span><span></span></span><p>Memuatkan maklum balas…</p></div>';

  // ← DULU: google.script.run.getAllFeedback()
  gasGet({ action: 'getAllFeedback' })
    .then(function(data) {
      if (!Array.isArray(data)) throw new Error(data && data.error || 'Respons maklum balas tidak sah.');
      allFeedback = data;
      buildFbHeaders();
      applyFbFilter();
    })
    .catch(function(err) {
      fbLoaded = false;
      document.getElementById('fbCardList').innerHTML =
        '<div class="empty-state"><div class="big-icon">⚠️</div><p>Ralat memuatkan maklumbalas: ' + escHtml(err.message) + '</p></div>';
    });
}

function refreshData() { loadAllData(); }

// ══════════════════════════════════════════════
//  BUILD HEADERS
// ══════════════════════════════════════════════
function buildDynamicHeaders() {
  var allKeys = new Set();
  allData.forEach(function(row) { Object.keys(row).forEach(function(k) { if (!k.startsWith('_')) allKeys.add(k); }); });
  dynamicHeaders = [...allKeys];
}

function buildFbHeaders() {
  var allKeys = new Set();
  allFeedback.forEach(function(row) { Object.keys(row).forEach(function(k) { if (!k.startsWith('_')) allKeys.add(k); }); });
  fbHeaders = [...allKeys];
}

function getTimestampKey(row) {
  return Object.keys(row).find(function(k) { return !k.startsWith('_') && /timestamp|tarikh|masa|cap masa|date/i.test(k); });
}
function getNameKey(row) {
  return Object.keys(row).find(function(k) { return !k.startsWith('_') && /nama|name/i.test(k); });
}
function getPhoneKey(row) {
  return Object.keys(row).find(function(k) { return !k.startsWith('_') && /telefon|phone|whatsapp/i.test(k); });
}
function getEmailKey(row) {
  return Object.keys(row).find(function(k) { return !k.startsWith('_') && /email/i.test(k); });
}
function getOrderNumberKey(row) {
  return Object.keys(row).find(function(k) { return !k.startsWith('_') && /no\s*tempahan|nombor\s*tempahan|order\s*no|order\s*number/i.test(k); });
}
function getRatingKey(row) {
  return Object.keys(row).find(function(k) { return !k.startsWith('_') && /rating|penilaian|markah|skor|bintang/i.test(k); });
}

// ══════════════════════════════════════════════
//  BUILD FILTERS
// ══════════════════════════════════════════════
function buildFilters() {
  var srcs = [...new Set(allData.map(function(r) { return r._source; }))];
  var years = new Set();
  allData.forEach(function(r) {
    var tsKey = getTimestampKey(r);
    if (tsKey && r[tsKey]) {
      var parts = String(r[tsKey]).split('/');
      if (parts.length >= 3) { var y = parts[2].substring(0,4); if (/^\d{4}$/.test(y)) years.add(y); }
    }
  });
  var yearsSorted = [...years].sort(function(a,b){return b-a;});

  ['filterSource','expSource'].forEach(function(id) {
    var el = document.getElementById(id);
    var previous = el.value;
    el.options.length = 1;
    srcs.forEach(function(source) { el.add(new Option(source, source)); });
    if (srcs.includes(previous)) el.value = previous;
  });
  ['filterYear','expYear','statsYear'].forEach(function(id) {
    var el = document.getElementById(id);
    var previous = el.value;
    el.options.length = 1;
    yearsSorted.forEach(function(year) { el.add(new Option(year, year)); });
    if (id === 'statsYear' && el.dataset.initialised !== 'true') {
      previous = String(new Date().getFullYear());
      el.dataset.initialised = 'true';
    }
    if (yearsSorted.includes(previous)) el.value = previous;
  });
}

// ══════════════════════════════════════════════
//  FILTER + RENDER TABLE
// ══════════════════════════════════════════════
function applyFilter() {
  var search = document.getElementById('searchInput').value.toLowerCase();
  var source = document.getElementById('filterSource').value;
  var status = document.getElementById('filterStatus').value;
  var month  = document.getElementById('filterMonth').value;
  var year   = document.getElementById('filterYear').value;

  filteredData = allData.filter(function(row) {
    if (actionFilterIds && !actionFilterIds.has(row._id)) return false;
    if (source !== 'all' && row._source !== source) return false;
    if (status !== 'all' && row._status !== status) return false;
    if (month !== 'all' || year !== 'all') {
      var tsKey = getTimestampKey(row);
      if (tsKey && row[tsKey]) {
        var parts = String(row[tsKey]).split('/');
        if (month !== 'all' && (parts.length < 2 || parts[1] !== month)) return false;
        if (year  !== 'all' && (parts.length < 3 || !parts[2].startsWith(year))) return false;
      } else return false;
    }
    if (search) {
      if (!JSON.stringify(Object.values(row)).toLowerCase().includes(search)) return false;
    }
    return true;
  });

  currentPage = 1;
  selectedIds.clear();
  updateBulkBar();
  renderOrdersTable();
}

function clearFilter() {
  actionFilterIds = null;
  ['searchInput'].forEach(function(id){document.getElementById(id).value='';});
  ['filterSource','filterStatus','filterMonth','filterYear'].forEach(function(id){document.getElementById(id).value='all';});
  applyFilter();
}

function renderOrdersTable() {
  var thead = document.getElementById('ordersHead');
  var tbody = document.getElementById('ordersTbody');
  var mobileCards = document.getElementById('ordersMobileCards');
  var start = (currentPage-1)*perPage;
  var end   = Math.min(start+perPage, filteredData.length);
  var page  = filteredData.slice(start, end);
  var showCols = dynamicHeaders.slice(0, Math.min(dynamicHeaders.length, 6));

  thead.innerHTML = '<tr><th><input type="checkbox" id="chkAll" data-ubah="toggleAll" data-checked="1"></th><th>#</th><th>Sumber</th>'
    + showCols.map(function(h){return '<th title="'+escHtml(h)+'">'+escHtml(truncate(h,18))+'</th>';}).join('') + '<th>Status</th><th>Tindakan</th></tr>';

  if (page.length === 0) {
    tbody.innerHTML = '<tr class="no-data"><td colspan="'+(showCols.length+5)+'"><div class="empty-state"><div class="big-icon">📭</div><p>Tiada rekod dijumpai</p></div></td></tr>';
    mobileCards.innerHTML = '<div class="empty-state"><div class="big-icon">📭</div><p>Tiada rekod dijumpai</p></div>';
  } else {
    tbody.innerHTML = page.map(function(row, i) {
      var cols = showCols.map(function(h){return '<td title="'+escHtml(String(row[h]||''))+'">'+escHtml(truncate(String(row[h] ?? ''),30))+'</td>';}).join('');
      return '<tr class="'+(selectedIds.has(row._id)?'selected':'')+'" data-id="'+escHtml(row._id)+'">'
        +'<td><input type="checkbox" class="rowChk" value="'+escHtml(row._id)+'" '+(selectedIds.has(row._id)?'checked':'')+' data-ubah="toggleRow" data-this="1"></td>'
        +'<td style="color:var(--gray);font-size:11px;">'+(start+i+1)+'</td>'
        +'<td><span class="source-tag">'+escHtml(row._source)+'</span></td>'
        +cols+'<td>'+makeBadge(row._status)+'</td>'
        +'<td><button class="btn btn-outline btn-sm" data-klik="openModal" data-s="'+escHtml(row._id)+'">✏️ Buka</button></td></tr>';
    }).join('');
    mobileCards.innerHTML = page.map(function(row) {
      var tsKey = getTimestampKey(row);
      var nameKey = getNameKey(row);
      var phoneKey = getPhoneKey(row);
      var orderNoKey = getOrderNumberKey(row);
      var ts = tsKey ? String(row[tsKey] || '—').substring(0, 16) : '—';
      var name = nameKey ? String(row[nameKey] || '—') : '—';
      var phone = phoneKey ? String(row[phoneKey] || '').trim() : '';
      var orderNo = orderNoKey ? String(row[orderNoKey] || '').trim() : '';

      return '<div class="order-mobile-card">'
        + '<div class="order-mobile-card-top"><div><div class="order-mobile-name">'+escHtml(name)+'</div>'
        + '<div class="order-mobile-meta">'+escHtml(row._source || '—')+'</div>'
        + '<div class="order-mobile-meta">'+escHtml(ts)+'</div></div>'
        + '<div>'+makeBadge(row._status)+'</div></div>'
        + '<div class="order-mobile-fields">'
        + (phone ? '<div><strong>No. Tel:</strong> '+escHtml(phone)+'</div>' : '')
        + (orderNo ? '<div><strong>No. Tempahan:</strong> '+escHtml(orderNo)+'</div>' : '')
        + '</div>'
        + '<div class="order-mobile-actions"><button class="btn btn-outline btn-sm" data-klik="openModal" data-s="'+escHtml(row._id)+'">✏️ Buka</button></div>'
        + '</div>';
    }).join('');
  }

  var totalPages = Math.ceil(filteredData.length/perPage);
  document.getElementById('pageInfo').textContent = 'Paparan '+(start+1)+'–'+end+' daripada '+filteredData.length+' rekod';
  var pageHtml = '';
  var sp = Math.max(1, currentPage-2);
  var ep = Math.min(totalPages, sp+4);
  for (var p=sp;p<=ep;p++) { pageHtml += '<button class="page-btn'+(p===currentPage?' active':'')+'" data-klik="goPage" data-n="'+p+'">'+p+'</button>'; }
  document.getElementById('pageButtons').innerHTML = pageHtml;
  document.getElementById('btnPrev').disabled = currentPage<=1;
  document.getElementById('btnNext').disabled = currentPage>=totalPages;
}

function changePage(dir) {
  currentPage = Math.max(1, Math.min(Math.ceil(filteredData.length/perPage), currentPage+dir));
  renderOrdersTable();
}
function goPage(p) { currentPage=p; renderOrdersTable(); }

// ══════════════════════════════════════════════
//  SELECTION / BULK
// ══════════════════════════════════════════════
function toggleAll(checked) {
  document.querySelectorAll('.rowChk').forEach(function(b) {
    b.checked=checked; if(checked) selectedIds.add(b.value); else selectedIds.delete(b.value);
    b.closest('tr').classList.toggle('selected',checked);
  });
  updateBulkBar();
}
function toggleRow(chk) {
  if(chk.checked) selectedIds.add(chk.value); else selectedIds.delete(chk.value);
  chk.closest('tr').classList.toggle('selected',chk.checked);
  updateBulkBar();
}
function clearSelection() {
  selectedIds.clear();
  document.querySelectorAll('.rowChk').forEach(function(b){b.checked=false;b.closest('tr').classList.remove('selected');});
  var a=document.getElementById('chkAll'); if(a) a.checked=false;
  updateBulkBar();
}
function updateBulkBar() {
  var bar = document.getElementById('bulkBar');
  if(selectedIds.size>0){ bar.classList.add('visible'); document.getElementById('bulkCount').textContent=selectedIds.size+' rekod dipilih'; }
  else bar.classList.remove('visible');
}
function applyBulkStatus() {
  var status = document.getElementById('bulkStatus').value;
  if(!status){ showToast('Sila pilih status!','error'); return; }
  if(selectedIds.size===0){ showToast('Tiada rekod dipilih!','error'); return; }
  var telur = Telur.mula('Mengemas kini rekod…', 'ayam');
  var ids = [...selectedIds];

  // ← DULU: google.script.run.updateStatusBatch(ids, status, '')
  gasPost({ action: 'updateStatusBatch', ids: ids, status: status, notes: '' })
    .then(function(res) {
      if (!res.success) {
        telur.batal();
        showToast('❌ ' + res.error, 'error');
        return;
      }

      var failures = ids.length - res.count;
      if (Array.isArray(res.updatedIds) || failures === 0) {
        var updatedIds = new Set(res.updatedIds || ids);
        allData.forEach(function(row) {
          if (updatedIds.has(row._id)) {
            row._status = status;
            row._notes = '';
          }
        });
        applyFilter();
        renderDashboard();
      } else {
        loadAllData();
      }
      var summary = res.count + ' rekod dikemas kini';
      if (typeof res.emelDihantar === 'number') summary += ' · ' + res.emelDihantar + ' e-mel dihantar';
      if (res.emelGagal > 0) showToast('⚠️ ' + res.emelGagal + ' e-mel tidak dapat dihantar (tiada e-mel sah atau kuota harian habis).', 'error');
      if (failures > 0) {
        telur.batal();
        showToast('⚠️ ' + summary + ', ' + failures + ' gagal. ' + ((res.errors || [])[0] || ''), 'error');
      } else {
        telur.menetas('Selesai!', summary + ' → ' + status);
      }
    })
    .catch(function(err){ telur.batal(); showToast('❌ '+err.message,'error'); });
}

// ══════════════════════════════════════════════
//  MODAL TEMPAHAN
// ══════════════════════════════════════════════
function openModal(id) {
  var row = allData.find(function(r){return r._id===id;}); if(!row) return;
  currentModalId = id;
  document.getElementById('modalTitle').textContent = '📋 Tempahan — '+row._source;

  var FIELDS = [
    { pattern: /^timestamp$|cap masa|tarikh/i,                  label: 'Timestamp',       full: false },
    { pattern: /email/i,                                         label: 'Email Address',   full: false },
    { pattern: /nama\s*pembeli|nama\s*penuh|^nama$/i,           label: 'Nama Pembeli',    full: false },
    { pattern: /telefon|phone|whatsapp|hp/i,                    label: 'No. Telefon',     full: false },
    { pattern: /alamat/i,                                        label: 'Alamat Pembeli',  full: true  },
    { pattern: /tempahan\s*saya|jenis\s*tempahan|^tempahan$/i,  label: 'Tempahan',        full: false },
    { pattern: /no\s*tempahan|nombor\s*tempahan/i,              label: 'No. Tempahan',    full: false },
    { pattern: /jumlah\s*tempahan|kuantiti|quantity|bilangan/i, label: 'Jumlah Tempahan', full: false },
  ];

  var keys = Object.keys(row).filter(function(k){return !k.startsWith('_');});
  var matched=[]; var used=new Set();
  FIELDS.forEach(function(f){ var key=keys.find(function(k){return f.pattern.test(k)&&!used.has(k);}); if(key){matched.push({key:key,label:f.label,full:f.full});used.add(key);} });

  var buyerNameKey  = keys.find(function(k){return /nama\s*pembeli|nama\s*penuh|^nama$|name/i.test(k);});
  var buyerPhoneKey = keys.find(function(k){return /telefon|phone|whatsapp|hp|no\.\s*tel/i.test(k);});
  var buyerEmailKey = keys.find(function(k){return /email/i.test(k);});
  row._contactName  = buyerNameKey  ? String(row[buyerNameKey]  || '') : '';
  row._contactPhone = buyerPhoneKey ? String(row[buyerPhoneKey] || '') : '';
  row._contactEmail = buyerEmailKey ? String(row[buyerEmailKey] || '') : '';

  var html='<div class="field-grid">';
  matched.forEach(function(f){ html+='<div class="field-item'+(f.full?' field-full':'')+'"><div class="field-label">'+escHtml(f.label)+'</div><div class="field-value">'+escHtml(String(row[f.key]||'—'))+'</div></div>'; });
  html+='</div><hr class="divider"><div style="background:#f9fffe;border-radius:8px;padding:14px;border:1.5px solid #d1fae5;">'
    +'<div style="font-size:13px;font-weight:700;color:var(--green-dark);margin-bottom:10px;">⚙️ Kemaskini Status</div>'
    +'<div class="form-group"><label>Status Semasa</label><select id="modalStatus">'
    +['Baru','Disahkan','Sedang Diproses','Selesai','Tidak Ambil','Dibatalkan'].map(function(s){return '<option'+(row._status===s?' selected':'')+'>'+s+'</option>';}).join('')
    +'</select></div><div class="form-group"><label>Nota Admin (Pilihan)</label><textarea id="modalNotes" placeholder="Contoh: Pembeli akan ambil pada waktu pagi...">'+escHtml(row._notes||'')+'</textarea></div>'
    +(row._updatedAt?'<small style="color:var(--gray);font-size:11px;">Dikemaskini: '+escHtml(row._updatedAt)+' oleh '+escHtml(row._updatedBy || '')+'</small>':'')
    +'</div><hr class="divider"><div style="background:#fff;border-radius:8px;padding:14px;border:1.5px solid #e5e7eb;">'
    +'<div style="font-size:13px;font-weight:700;color:var(--green-dark);margin-bottom:10px;">📞 Hubungi Pembeli</div>'
    +'<div style="display:flex;flex-wrap:wrap;gap:8px;">'
    +'<button type="button" class="btn btn-primary btn-sm" data-klik="contactBuyerWhatsapp">📲 WhatsApp</button>'
    +'<button type="button" class="btn btn-outline btn-sm" data-klik="contactBuyerEmail">📧 Email</button>'
    +'<button type="button" class="btn btn-outline btn-sm" data-klik="copyBuyerMessage">📋 Copy Mesej</button>'
    +'</div></div>';

  document.getElementById('modalBody').innerHTML = html;
  document.getElementById('orderModal').showModal();
}

function closeModal() { document.getElementById('orderModal').close(); currentModalId=null; }

function getCurrentContactRow() {
  return allData.find(function(r){return r._id===currentModalId;}) || null;
}

function getCurrentModalStatus(row) {
  var statusEl = document.getElementById('modalStatus');
  return statusEl ? statusEl.value : (row && row._status) || 'Baru';
}

function buildBuyerMessage(row) {
  var name = row._contactName || 'Tuan/Puan';
  var product = row._source || 'tempahan anda';
  var status = getCurrentModalStatus(row);
  var message = 'Salam sejahtera ' + name + ',\n\n'
    + 'Makluman daripada Institut Teknologi Unggas (ITU) berkaitan tempahan ' + product + '.\n\n'
    + 'Status semasa tempahan anda: ' + status + '.\n\n';

  if (status === 'Selesai') {
    message += 'Tempahan anda telah selesai. ';
  } else if (status === 'Tidak Ambil') {
    message += 'Tempahan ini direkodkan sebagai tidak diambil/dituntut menurut rekod admin. ';
  } else if (status === 'Dibatalkan') {
    message += 'Tempahan anda telah dibatalkan. ';
  } else {
    message += 'Status tempahan anda telah dikemaskini. ';
  }

  return message + '\n\nTerima kasih.';
}

function normaliseMalaysiaPhone(phone) {
  var cleaned = String(phone || '').replace(/[\s\-()]/g, '');
  if (cleaned.charAt(0) === '+') cleaned = cleaned.substring(1);
  if (cleaned.charAt(0) === '0') cleaned = '60' + cleaned.substring(1);
  return /^60\d{8,11}$/.test(cleaned) ? cleaned : '';
}

function contactBuyerWhatsapp() {
  var row = getCurrentContactRow();
  if (!row) return;
  var phone = normaliseMalaysiaPhone(row._contactPhone);
  if (!phone) { showToast('❌ No. telefon pembeli tidak sah atau tiada.','error'); return; }
  window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(buildBuyerMessage(row)), '_blank');
}

function contactBuyerEmail() {
  var row = getCurrentContactRow();
  if (!row) return;
  var email = String(row._contactEmail || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showToast('❌ Email pembeli tidak sah atau tiada.','error'); return; }
  var subject = 'Kemaskini Status Tempahan ITU - ' + (row._source || 'Tempahan');
  window.location.href = 'mailto:' + email + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(buildBuyerMessage(row));
}

function copyBuyerMessage() {
  var row = getCurrentContactRow();
  if (!row) return;
  var message = buildBuyerMessage(row);
  navigator.clipboard.writeText(message)
    .then(function(){ showToast('✅ Mesej berjaya disalin!','success'); })
    .catch(function(){ showToast('❌ Gagal salin mesej.','error'); });
}

function saveStatus() {
  if(!currentModalId) return;
  var id = currentModalId;
  var status = document.getElementById('modalStatus').value;
  var notes  = document.getElementById('modalNotes').value;
  var saveButton = document.getElementById('btnSave');
  saveButton.disabled = true;
  saveButton.setAttribute('aria-busy', 'true');
  var rekod = allData.find(function(x){ return x._id === id; }) || {};
  var telur = Telur.mula('Menyimpan status…', /puyuh/i.test(rekod._source) ? 'puyuh' : 'ayam');

  // ← DULU: google.script.run.updateStatus(currentModalId, status, notes)
  gasPost({ action: 'updateStatus', id: id, status: status, notes: notes, skipEmail: false })
    .then(function(res) {
      if(res.success){
        var r=allData.find(function(x){return x._id===id;}); if(r){r._status=status;r._notes=notes;}
        if (currentModalId === id) closeModal(); applyFilter(); renderDashboard();
        if (res.emel === false) showToast('⚠️ Status disimpan, tetapi e-mel kepada pembeli tidak dapat dihantar (tiada e-mel sah atau kuota harian habis).', 'error');
        return telur.menetas('Status disimpan!', status + (res.emel === true ? ' · e-mel dihantar' : ''));
      }
      telur.batal(); showToast('❌ '+res.error,'error');
    })
    .catch(function(err){ telur.batal(); showToast('❌ '+err.message,'error'); })
    .finally(function() {
      saveButton.disabled = false;
      saveButton.removeAttribute('aria-busy');
    });
}


// ══════════════════════════════════════════════
//  DASHBOARD
// ══════════════════════════════════════════════
function renderDashboard() {
  var counts={};
  ['Baru','Disahkan','Sedang Diproses','Selesai','Tidak Ambil','Dibatalkan'].forEach(function(s){counts[s]=0;});
  allData.forEach(function(r){counts[r._status]=(counts[r._status]||0)+1;});

  var now=new Date(); var curM=String(now.getMonth()+1).padStart(2,'0'); var curY=String(now.getFullYear());
  var bulanIni=0;
  allData.forEach(function(r){ var tsKey=getTimestampKey(r); if(tsKey&&r[tsKey]){var p=String(r[tsKey]).split('/'); if(p.length>=3&&p[1]===curM&&p[2].startsWith(curY))bulanIni++;}});

  document.getElementById('statTotal').textContent   = allData.length;
  document.getElementById('statBaru').textContent    = counts['Baru']||0;
  document.getElementById('statProses').textContent  = (counts['Disahkan']||0)+(counts['Sedang Diproses']||0);
  document.getElementById('statSelesai').textContent = counts['Selesai']||0;
  document.getElementById('statBatal').textContent   = counts['Dibatalkan']||0;
  document.getElementById('statBulanIni').textContent= bulanIni;
  document.getElementById('statBulanLabel').textContent = MONTHS[parseInt(curM)]+' '+curY;
  renderActionWidget();

  var bySource={}; allData.forEach(function(r){bySource[r._source]=(bySource[r._source]||0)+1;});
  var colors=['#1a7a3c','#2563eb','#f5a623','#9333ea','#d63031','#0891b2'];
  document.getElementById('sourceGrid').innerHTML=Object.entries(bySource).map(function(entry,i){
    var n=entry[0], c=entry[1];
    return '<div style="background:#fff;border-radius:8px;padding:14px;border-left:4px solid '+colors[i%colors.length]+';box-shadow:var(--shadow);"><div style="font-size:22px;font-weight:800;">'+c+'</div><div style="font-size:12px;color:var(--gray);margin-top:3px;">'+escHtml(n)+'</div></div>';
  }).join('');

  var recent = allData.map(function(row) {
    var date = parseRowDate(row);
    return { row: row, time: date ? date.getTime() : -Infinity };
  }).sort(function(a, b) { return b.time - a.time; }).slice(0, 10).map(function(entry) { return entry.row; });
  document.getElementById('recentTbody').innerHTML=recent.map(function(row,i){
    var tsKey=getTimestampKey(row); var nameKey=getNameKey(row); var phoneKey=getPhoneKey(row);
    var ts=tsKey?String(row[tsKey]).substring(0,16):'—';
    var name=nameKey?String(row[nameKey]||'—'):'—';
    var phone=phoneKey?String(row[phoneKey]||''):'';
    return '<tr><td style="color:var(--gray);font-size:11px;">'+(i+1)+'</td><td><span class="source-tag">'+escHtml(row._source)+'</span></td><td style="font-size:12px;">'+escHtml(ts)+'</td><td><div style="font-weight:600;">'+escHtml(name)+'</div>'+(phone?'<div style="font-size:11px;color:var(--gray);">'+escHtml(phone)+'</div>':'')+'</td><td>'+makeBadge(row._status)+'</td><td><button class="btn btn-outline btn-sm" data-klik="openModal" data-s="'+escHtml(row._id)+'">✏️</button></td></tr>';
  }).join('')||'<tr class="no-data"><td colspan="6">Tiada data</td></tr>';
}

// ══════════════════════════════════════════════
//  MAKLUMBALAS
// ══════════════════════════════════════════════
function switchFbTab(tab, btn) {
  fbActiveTab = tab;
  document.querySelectorAll('.fb-tab').forEach(function(b){b.classList.remove('active');});
  btn.classList.add('active');
  fbCurrentPage = 1;
  applyFbFilter();
}

function applyFbFilter() {
  var search = (document.getElementById('fbSearch').value||'').toLowerCase();
  var rating = document.getElementById('fbRating').value;

  filteredFeedback = allFeedback.filter(function(row) {
    if (fbActiveTab !== 'all' && row._source !== fbActiveTab) return false;
    if (rating !== 'all') {
      var rKey = getRatingKey(row);
      if (!rKey) return false;
      if (String(row[rKey]||'').trim() !== rating) return false;
    }
    if (search) {
      if (!JSON.stringify(Object.values(row)).toLowerCase().includes(search)) return false;
    }
    return true;
  });

  fbCurrentPage = 1;
  renderFeedbackStats();
  _doRenderFeedback();
}

function renderFeedbackStats() {
  var total = filteredFeedback.length;
  var ratingSum = 0; var ratingCount = 0;
  filteredFeedback.forEach(function(row) {
    var rKey = getRatingKey(row);
    if (rKey && row[rKey]) { var v=parseInt(row[rKey]); if(!isNaN(v)){ratingSum+=v;ratingCount++;} }
  });
  var avg = ratingCount>0 ? (ratingSum/ratingCount).toFixed(1) : '—';

  var bySource={};
  filteredFeedback.forEach(function(row){bySource[row._source]=(bySource[row._source]||0)+1;});

  var html='<div class="fb-stat"><div class="fb-stat-num">'+total+'</div><div class="fb-stat-label">Jumlah Maklumbalas</div></div>'
    +'<div class="fb-stat"><div class="fb-stat-num">'+(avg==='—'?'—':'⭐ '+avg)+'</div><div class="fb-stat-label">Purata Rating</div></div>';
  Object.entries(bySource).forEach(function(entry){
    html+='<div class="fb-stat"><div class="fb-stat-num">'+entry[1]+'</div><div class="fb-stat-label">'+escHtml(entry[0])+'</div></div>';
  });
  document.getElementById('fbStatRow').innerHTML=html;
}

function renderFeedback() { applyFbFilter(); }

function _doRenderFeedback() {
  var start=(fbCurrentPage-1)*fbPerPage;
  var end=Math.min(start+fbPerPage, filteredFeedback.length);
  var page=filteredFeedback.slice(start,end);

  var container=document.getElementById('fbCardList');
  if(page.length===0){
    container.innerHTML='<div class="empty-state"><div class="big-icon">📭</div><p>Tiada maklumbalas dijumpai</p></div>';
  } else {
    container.innerHTML=page.map(function(row){
      var tsKey=getTimestampKey(row);
      var nameKey=getNameKey(row);
      var ratingKey=getRatingKey(row);
      var ts=tsKey?String(row[tsKey]).substring(0,16):'—';
      var name=nameKey?String(row[nameKey]||'Tidak Dinyatakan'):'Tidak Dinyatakan';
      var ratingVal=ratingKey?parseInt(row[ratingKey]):null;
      var ratingHtml='';
      if(ratingVal&&!isNaN(ratingVal)){
        var stars=''; for(var i=0;i<5;i++) stars+=i<ratingVal?'⭐':'☆';
        ratingHtml='<span class="rating-badge rating-'+ratingVal+'">'+stars+'</span>';
      }
      var previewKeys=Object.keys(row).filter(function(k){return !k.startsWith('_')&&k!==tsKey&&k!==nameKey&&k!==ratingKey;}).slice(0,4);
      return '<div class="fb-card" data-klik="openFbModal" data-s="'+escHtml(row._id)+'" style="cursor:pointer;">'
        +'<div class="fb-card-header">'
        +'<div><div class="fb-card-name">'+escHtml(name)+'</div>'
        +'<div class="fb-card-ts">'+escHtml(row._source)+' &nbsp;·&nbsp; '+escHtml(ts)+'</div></div>'
        +ratingHtml+'</div>'
        +'<div class="fb-card-body">'
        +previewKeys.map(function(k){
          return '<div class="result-field"><div class="fb-field-label">'+escHtml(k)+'</div><div class="fb-field-value">'+escHtml(truncate(String(row[k]||'—'),80))+'</div></div>';
        }).join('')
        +'</div></div>';
  }).join('');
}

  var totalPages=Math.ceil(filteredFeedback.length/fbPerPage);
  document.getElementById('fbPageInfo').textContent='Paparan '+(start+1)+'–'+end+' daripada '+filteredFeedback.length+' rekod';
  var ph=''; var sp=Math.max(1,fbCurrentPage-2); var ep=Math.min(totalPages,sp+4);
  for(var p=sp;p<=ep;p++) ph+='<button class="page-btn'+(p===fbCurrentPage?' active':'')+'" data-klik="goFbPage" data-n="'+p+'">'+p+'</button>';
  document.getElementById('fbPageButtons').innerHTML=ph;
  document.getElementById('fbBtnPrev').disabled=fbCurrentPage<=1;
  document.getElementById('fbBtnNext').disabled=fbCurrentPage>=totalPages;
}

function parseRowDate(row) {
  var tsKey = getTimestampKey(row);
  if (!tsKey || !row[tsKey]) return null;
  var raw = String(row[tsKey]).trim();
  var m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(+m[3], +m[2]-1, +m[1], +(m[4]||0), +(m[5]||0), +(m[6]||0));
  var parsed = new Date(raw);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function isOlderThanDays(row, days) {
  var d = parseRowDate(row);
  if (!d) return false;
  return (Date.now() - d.getTime()) > days * 24 * 60 * 60 * 1000;
}

function isMissingValue(row, keyFn) {
  var key = keyFn(row);
  return !key || !String(row[key] || '').trim();
}

function renderActionWidget() {
  var items = [
    { label: 'Tempahan Baru > 3 hari', rows: allData.filter(function(r){ return r._status === 'Baru' && isOlderThanDays(r, 3); }) },
    { label: 'Sedang Diproses > 7 hari', rows: allData.filter(function(r){ return r._status === 'Sedang Diproses' && isOlderThanDays(r, 7); }) },
    { label: 'Tidak Ambil', rows: allData.filter(function(r){ return r._status === 'Tidak Ambil'; }) },
    { label: 'Tiada No. Telefon', rows: allData.filter(function(r){ return isMissingValue(r, getPhoneKey); }) },
    { label: 'Tiada Email', rows: allData.filter(function(r){ return isMissingValue(r, getEmailKey); }) }
  ];

  var active = items.filter(function(item){ return item.rows.length > 0; });
  actionWidgetMatches = active.map(function(item){ return item.rows.map(function(r){ return r._id; }); });
  var el = document.getElementById('actionWidget');
  if (!active.length) {
    el.innerHTML = '<div style="color:var(--gray);font-size:13px;">Tiada tindakan segera.</div>';
    return;
  }

  el.innerHTML = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;">'
    + active.map(function(item, i) {
      return '<button type="button" class="btn btn-outline" style="justify-content:space-between;width:100%;padding:12px 14px;background:#fff;" data-klik="openActionItems" data-n="'+i+'">'
        + '<span>'+escHtml(item.label)+'</span><strong style="font-size:18px;color:var(--red);">'+item.rows.length+'</strong></button>';
    }).join('')
    + '</div>';
}

function openActionItems(index) {
  actionFilterIds = new Set(actionWidgetMatches[index] || []);
  ['searchInput'].forEach(function(id){document.getElementById(id).value='';});
  ['filterSource','filterStatus','filterMonth','filterYear'].forEach(function(id){document.getElementById(id).value='all';});
  showPage('orders');
}

function changeFbPage(dir) {
  fbCurrentPage=Math.max(1,Math.min(Math.ceil(filteredFeedback.length/fbPerPage),fbCurrentPage+dir));
  _doRenderFeedback();
}
function goFbPage(p){fbCurrentPage=p;_doRenderFeedback();}

function openFbModal(id) {
  var row=allFeedback.find(function(r){return r._id===id;}); if(!row) return;
  document.getElementById('fbModalTitle').textContent='⭐ '+row._source;
  var keys=Object.keys(row).filter(function(k){return !k.startsWith('_');});
  var ratingKey=getRatingKey(row);
  var html='<div class="field-grid">';
  keys.forEach(function(k){
    var val=row[k]; var display=escHtml(String(val||'—'));
    if(k===ratingKey&&val){
      var v=parseInt(val); var stars=''; for(var i=0;i<5;i++) stars+=i<v?'⭐':'☆';
      display='<span class="rating-badge rating-'+v+'">'+stars+' ('+v+')</span>';
    }
    html+='<div class="field-item field-full"><div class="field-label">'+escHtml(k)+'</div><div class="field-value">'+display+'</div></div>';
  });
  html+='</div>';
  document.getElementById('fbModalBody').innerHTML=html;
  document.getElementById('fbModal').showModal();
}
function closeFbModal(){document.getElementById('fbModal').close();}

// ══════════════════════════════════════════════
//  CHARTS
// ══════════════════════════════════════════════
function renderCharts() {
  var selYear=document.getElementById('statsYear').value;
  var data=selYear==='all'?allData:allData.filter(function(r){var tsKey=getTimestampKey(r); if(!tsKey||!r[tsKey]) return false; var p=String(r[tsKey]).split('/'); return p.length>=3&&p[2].startsWith(selYear);});

  var monthCounts={};
  data.forEach(function(r){var tsKey=getTimestampKey(r); if(tsKey&&r[tsKey]){var p=String(r[tsKey]).split('/'); if(p.length>=3){var key=p[2].substring(0,4)+'-'+String(parseInt(p[1])).padStart(2,'0'); monthCounts[key]=(monthCounts[key]||0)+1;}}});
  var sm=Object.keys(monthCounts).sort();
  var ml=sm.map(function(k){var p=k.split('-');return MONTHS[parseInt(p[1])]+' '+p[0];});

  destroyChart('chartMonthly');
  chartInstances['chartMonthly']=new Chart(document.getElementById('chartMonthly'),{type:'bar',data:{labels:ml,datasets:[{label:'Bilangan',data:sm.map(function(k){return monthCounts[k];}),backgroundColor:'#1a7a3c88',borderColor:'#1a7a3c',borderWidth:2,borderRadius:5}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}}}});

  var srcCounts={};data.forEach(function(r){srcCounts[r._source]=(srcCounts[r._source]||0)+1;});
  destroyChart('chartSource');
  chartInstances['chartSource']=new Chart(document.getElementById('chartSource'),{type:'doughnut',data:{labels:Object.keys(srcCounts),datasets:[{data:Object.values(srcCounts),backgroundColor:['#1a7a3c','#2563eb','#f5a623','#9333ea','#d63031','#0891b2']}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'}}}});

  var so=['Baru','Disahkan','Sedang Diproses','Selesai','Tidak Ambil','Dibatalkan'];
  var sc=['#3b82f6','#10b981','#f59e0b','#059669','#eab308','#ef4444'];
  var stC={};so.forEach(function(s){stC[s]=0;}); data.forEach(function(r){stC[r._status]=(stC[r._status]||0)+1;});
  destroyChart('chartStatus');
  chartInstances['chartStatus']=new Chart(document.getElementById('chartStatus'),{type:'bar',data:{labels:so,datasets:[{data:so.map(function(s){return stC[s];}),backgroundColor:sc.map(function(c){return c+'aa';}),borderColor:sc,borderWidth:2,borderRadius:5}]},options:{responsive:true,maintainAspectRatio:false,indexAxis:'y',plugins:{legend:{display:false}}}});

  var us=[...new Set(data.map(function(r){return r._source;}))];
  var smd={};us.forEach(function(s){smd[s]={};});
  data.forEach(function(r){var tsKey=getTimestampKey(r); if(tsKey&&r[tsKey]){var p=String(r[tsKey]).split('/'); if(p.length>=3){var key=p[2].substring(0,4)+'-'+String(parseInt(p[1])).padStart(2,'0'); if(smd[r._source])smd[r._source][key]=(smd[r._source][key]||0)+1;}}});
  var cols=['#1a7a3c','#2563eb','#f5a623','#9333ea'];
  destroyChart('chartSourceMonth');
  chartInstances['chartSourceMonth']=new Chart(document.getElementById('chartSourceMonth'),{type:'bar',data:{labels:ml,datasets:us.map(function(s,i){return {label:s,data:sm.map(function(k){return smd[s][k]||0;}),backgroundColor:cols[i%cols.length]+'aa',borderColor:cols[i%cols.length],borderWidth:1.5,borderRadius:3};})},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'}},scales:{x:{stacked:false},y:{beginAtZero:true}}}});
}
function destroyChart(id){if(chartInstances[id]){chartInstances[id].destroy();delete chartInstances[id];}}

// ══════════════════════════════════════════════
//  EXPORT
// ══════════════════════════════════════════════
function doExport() {
  var params = {
    source: document.getElementById('expSource').value,
    status: document.getElementById('expStatus').value,
    month:  document.getElementById('expMonth').value,
    year:   document.getElementById('expYear').value
  };
  showLoading(true, 'Menyediakan fail CSV…');

  // Export CSV via POST — GAS pulangkan {success, csv}
  gasCall({ action: 'exportCsv', filter: JSON.stringify(params) })
    .then(function(csv) {
      showLoading(false);
      if(csv && typeof csv === 'object' && csv.success === false){
        showToast('❌ ' + (csv.error || 'Akses tidak sah.'),'error');
        return;
      }
      if(!csv){ showToast('⚠️ Tiada data untuk dieksport','error'); return; }
      var csvStr = typeof csv === 'string' ? csv : (csv && typeof csv.csv === 'string' ? csv.csv : '');
      if(!csvStr){ showToast('⚠️ Tiada data untuk dieksport','error'); return; }
      var blob = new Blob(['\uFEFF'+csvStr], {type:'text/csv;charset=utf-8;'});
      var url  = URL.createObjectURL(blob);
      var a    = document.createElement('a');
      a.href   = url;
      a.download = 'HasilLadang_Export_'+new Date().toISOString().slice(0,10)+'.csv';
      a.click();
      URL.revokeObjectURL(url);
      showToast('✅ CSV berjaya dimuat turun!','success');
    })
    .catch(function(err){ showLoading(false); showToast('❌ '+err.message,'error'); });
}

// ══════════════════════════════════════════════
//  SIDEBAR MOBILE TOGGLE
// ══════════════════════════════════════════════
function toggleSidebar() {
  var sidebar  = document.querySelector('.sidebar');
  var overlay  = document.getElementById('sidebarOverlay');
  var isOpen   = sidebar.classList.contains('open');
  if (isOpen) { closeSidebar(); } else {
    sidebar.classList.add('open');
    overlay.classList.add('show');
  }
}
function closeSidebar() {
  document.querySelector('.sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('show');
}

// ══════════════════════════════════════════════
//  PAGE NAVIGATION
// ══════════════════════════════════════════════
var pageTitles={dashboard:'📊 Dashboard Utama',orders:'📋 Senarai Tempahan',stats:'📈 Statistik & Graf',feedback:'⭐ Maklumbalas Pembeli',export:'📤 Eksport Data',rekod:'➕ Rekod Tempahan'};
var fbLoaded=false;

function showPage(name) {
  document.querySelectorAll('.page').forEach(function(p){p.classList.remove('active');});
  document.querySelectorAll('.nav-item').forEach(function(n){n.classList.remove('active');});
  document.getElementById('page-'+name).classList.add('active');
  document.getElementById('nav-'+name).classList.add('active');
  document.getElementById('pageTitle').textContent=pageTitles[name];
  if(name==='stats') setTimeout(renderCharts,100);
  if(name==='orders') applyFilter();
  if(name==='feedback' && !fbLoaded){ fbLoaded=true; loadFeedbackData(); }
  else if(name==='feedback') _doRenderFeedback();
  closeSidebar(); // tutup sidebar bila tukar page (mobile)
}

// ══════════════════════════════════════════════
//  UTILS
// ══════════════════════════════════════════════
function makeBadge(status){
  var s=normalizeStatusClient(status);
  var map=[
    {m:/^baru$/i,c:'Baru'},{m:/^disah/i,c:'Disahkan'},
    {m:/^sedang|^dalam\s*proses|^proses/i,c:'SedangDiproses'},
    {m:/^selesai|^done|^complete/i,c:'Selesai'},
    {m:/^batal|^cancel/i,c:'Dibatalkan'},
    {m:/^tak\s*ambil|^tidak\s*ambil|^x\s*ambil/i,c:'TidakAmbil'},
  ];
  var found=map.find(function(x){return x.m.test(s);}); var cls=found?found.c:'Baru';
  return '<span class="badge badge-'+cls+'">'+escHtml(s)+'</span>';
}
function normalizeStatusClient(status){var s=String(status||'').trim();if(/^siap\s*kutip$/i.test(s))return 'Sedang Diproses';return /^tak\s*ambil$/i.test(s)?'Tidak Ambil':(s||'Baru');}
function escHtml(str){return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function truncate(str,n){return str.length>n?str.substring(0,n)+'…':str;}
function showLoading(show, message) {
  if (message) document.getElementById('loadingLabel').textContent = message;
  document.getElementById('loadingScreen').classList.toggle('hidden', !show);
}
var toastTimer;
function showToast(message, type) {
  var toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = ['show', type || ''].join(' ');
  if (toast.showPopover && !toast.matches(':popover-open')) toast.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function() {
    toast.className = '';
    if (toast.hidePopover && toast.matches(':popover-open')) toast.hidePopover();
  }, 3500);
}

// ══════════════════════════════════════════════
//  REKOD TEMPAHAN BAGI PIHAK PEMBELI
// ══════════════════════════════════════════════
(function() {
  var form = document.getElementById('rkForm');
  if (!form) return;
  var $r = function(id) { return document.getElementById(id); };
  var reqId = null, sibuk = false;
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function(x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
  }
  function kosongkanReq() { reqId = null; }
  form.addEventListener('input', kosongkanReq);
  form.addEventListener('change', kosongkanReq);
  $r('rkIc').addEventListener('input', function() {
    var v = this.value.replace(/\D/g, '').slice(0, 12);
    if (v.length > 8) v = v.slice(0,6)+'-'+v.slice(6,8)+'-'+v.slice(8); else if (v.length > 6) v = v.slice(0,6)+'-'+v.slice(6);
    this.value = v;
  });
  $r('rkProduk').addEventListener('change', function() {
    var o = this.options[this.selectedIndex];
    $r('rkMinHint').textContent = o && o.dataset.min ? 'Minimum ' + Number(o.dataset.min).toLocaleString('en-US') + ' ' + o.dataset.unit : '';
    if (o && o.dataset.min) $r('rkJumlah').min = o.dataset.min;
  });
  function papar(html, ralat) { $r('rkHasil').innerHTML = '<div class="rk-hasil' + (ralat ? ' ralat' : '') + '">' + html + '</div>'; }
  function semak() {
    var s = form.querySelector('input[name="rkSumber"]:checked');
    var d = {
      sumber: s ? s.value : '', nama: $r('rkNama').value.replace(/\s+/g, ' ').trim(),
      ic: $r('rkIc').value.replace(/\D/g, ''), tel: $r('rkTel').value.replace(/\D/g, ''),
      alamat: $r('rkAlamat').value.replace(/\s+/g, ' ').trim(), emel: $r('rkEmel').value.trim().toLowerCase(),
      produk: $r('rkProduk').value, jumlah: Number($r('rkJumlah').value)
    };
    var o = $r('rkProduk').options[$r('rkProduk').selectedIndex];
    if (!d.sumber) return [null, 'Sila pilih sumber tempahan.'];
    if (d.nama.length < 3) return [null, 'Sila isi nama penuh pembeli.'];
    if (d.ic.length !== 12) return [null, 'No. IC mesti 12 digit.'];
    if (!/^(60|0)\d{8,11}$/.test(d.tel)) return [null, 'No. telefon tidak sah.'];
    if (d.alamat.length < 5) return [null, 'Sila isi alamat pembeli.'];
    if (!d.produk) return [null, 'Sila pilih produk.'];
    if (!Number.isInteger(d.jumlah) || d.jumlah < Number(o.dataset.min)) return [null, 'Kuantiti minimum ialah ' + Number(o.dataset.min).toLocaleString('en-US') + ' ' + o.dataset.unit + '.'];
    if (d.emel && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(d.emel)) return [null, 'Format e-mel pembeli tidak sah.'];
    return [d, null];
  }
  form.addEventListener('submit', function(ev) {
    ev.preventDefault();
    if (sibuk) return;
    var r = semak();
    if (r[1]) { papar('❌ ' + escHtml(r[1]), true); return; }
    var d = r[0];
    if (!reqId) reqId = uuid();
    d.reqId = reqId;
    sibuk = true;
    var btn = $r('rkHantar'); btn.disabled = true; btn.textContent = '⏳ Merekod & menjana slip…';
    gasCall({ action: 'rekodTempahan', data: d }).then(function(res) {
      if (!res || !res.success) { papar('❌ ' + escHtml((res && res.error) || 'Tempahan tidak dapat direkod.'), true); return; }
      var wa = normaliseMalaysiaPhone(d.tel);
      var mesej = 'Salam sejahtera ' + d.nama + ',\n\nTempahan anda di Institut Teknologi Unggas (ITU) telah direkodkan.\n'
        + 'No. tempahan: ITU/' + res.noTempahan + '\nProduk: ' + res.produk + '\nKuantiti: ' + res.jumlah + ' ' + res.unit + '\n\n'
        + 'Sertai group Telegram tempahan untuk makluman: ' + res.telegram + '\n\nTiada bayaran diperlukan sekarang. Bayaran dibuat semasa mengambil tempahan di ITU.\n\nTerima kasih.';
      var html = '✅ Tempahan direkod' + (res.ulang ? ' (rekod sama, tidak berganda)' : '') + '<div class="no">ITU/' + escHtml(res.noTempahan) + '</div>'
        + '<div>' + escHtml(res.produk) + ' · ' + escHtml(String(res.jumlah)) + ' ' + escHtml(res.unit) + '</div>'
        + '<div class="rk-hint" style="font-size:12px;margin-top:6px;">' + (res.emel ? '📧 Slip telah dihantar ke e-mel pembeli.' : (d.emel ? '⚠️ Slip siap tetapi e-mel belum dihantar (sistem akan cuba semula).' : 'ℹ️ Tiada e-mel pembeli. Hantar maklumat melalui WhatsApp.')) + '</div>'
        + '<div class="rk-tindakan">'
        + (res.slipUrl ? '<a class="btn btn-outline" target="_blank" rel="noopener" href="' + escHtml(res.slipUrl) + '">📄 Buka Slip PDF</a>' : '')
        + (wa ? '<a class="btn btn-primary" target="_blank" rel="noopener" href="https://wa.me/' + wa + '?text=' + encodeURIComponent(mesej) + '">💬 WhatsApp Pembeli</a>' : '')
        + '<button type="button" class="btn btn-outline" id="rkSalin">📋 Salin Mesej</button>'
        + '<button type="button" class="btn btn-outline" id="rkBaru">➕ Rekod Lain</button></div>';
      papar(html, false);
      $r('rkSalin').addEventListener('click', function() { navigator.clipboard.writeText(mesej).then(function() { showToast('✅ Mesej disalin.', 'success'); }); });
      $r('rkBaru').addEventListener('click', function() { form.reset(); $r('rkMinHint').textContent = ''; $r('rkHasil').innerHTML = ''; reqId = null; $r('rkNama').focus(); });
      try { loadAllData(); } catch (e) {}
    }).catch(function(err) {
      papar('❌ ' + escHtml(err.message) + '. Jika tidak pasti sama ada tempahan masuk, tekan Rekod sekali lagi — sistem tidak akan merekod dua kali.', true);
    }).finally(function() {
      sibuk = false; btn.disabled = false; btn.textContent = '💾 Rekod Tempahan';
    });
  });
})();


// ══════════════════════════════════════════════
//  PENGHANTAR ACARA (ganti onclick sebaris — CSP tanpa 'unsafe-inline')
//  data-klik / data-input / data-ubah = nama fungsi (senarai dibenarkan sahaja)
//  data-s = argumen teks, data-n = argumen nombor, data-this = hantar elemen, data-checked = hantar el.checked
// ══════════════════════════════════════════════
(function() {
  var DIBENARKAN = ["applyBulkStatus", "applyFilter", "changeFbPage", "changePage", "clearFilter", "clearSelection", "closeFbModal", "closeLogoutModal", "closeModal", "closeSidebar", "confirmLogout", "contactBuyerEmail", "contactBuyerWhatsapp", "copyBuyerMessage", "doExport", "doLogout", "goFbPage", "goPage", "openActionItems", "openFbModal", "openModal", "refreshData", "renderCharts", "renderFeedback", "saveStatus", "showPage", "switchFbTab", "toggleAll", "toggleRow", "toggleSidebar"];
  function jalan(el, nama) {
    if (DIBENARKAN.indexOf(nama) < 0 || typeof window[nama] !== 'function') return;
    var a = [];
    if (el.dataset.checked) a.push(el.checked);
    if (el.dataset.s !== undefined) a.push(el.dataset.s);
    if (el.dataset.n !== undefined) a.push(Number(el.dataset.n));
    if (el.dataset.this) a.push(el);
    window[nama].apply(el, a);
  }
  [['click', 'klik'], ['input', 'input'], ['change', 'ubah']].forEach(function(p) {
    document.addEventListener(p[0], function(e) {
      var el = e.target.closest('[data-' + p[1] + ']');
      if (el) jalan(el, el.dataset[p[1]]);
    });
  });
})();
