'use strict';
// Animasi telur STPU: jatuh, bergoyang selagi kerja belum siap, kemudian menetas di tengah skrin.
// Fail yang sama digunakan oleh tempah, daftar dan admin.
let bilObjek = 0;
// Lukisan SVG tetap; tiada data pengguna dimasukkan ke sini.
function lukisObjek(jenis) {
  const id = 'o' + (++bilObjek), puyuh = jenis.endsWith('puyuh'), anak = jenis.startsWith('anak');
  const kulit = puyuh ? ['#fff8e6', '#e9dcb8', '#a28f62'] : ['#ffe9d2', '#e8b184', '#a9683c'];
  const bulu = puyuh ? ['#e8b67c', '#b97c42', '#75451f'] : ['#fff3a6', '#ffd02e', '#e39a0a'];
  const warna = function(n, w) { return '<radialGradient id="' + id + n + '" cx="36%" cy="26%" r="82%"><stop offset="0" stop-color="' + w[0] + '"/><stop offset=".52" stop-color="' + w[1] + '"/><stop offset="1" stop-color="' + w[2] + '"/></radialGradient>'; };
  const bintik = function(senarai) { return !puyuh ? '' : '<g fill="#4a3320" opacity=".82">' + senarai.map(function(b) { return '<ellipse cx="' + b[0] + '" cy="' + b[1] + '" rx="' + b[2] + '" ry="' + b[3] + '"/>'; }).join('') + '</g>'; };
  let isi;
  if (anak) {
    isi = '<path d="M54 16C48 4 60 0 60 12C64 0 74 6 66 17Z" fill="' + bulu[2] + '"/>' +
      '<ellipse cx="17" cy="84" rx="12" ry="20" fill="' + bulu[2] + '" transform="rotate(24 17 84)"/><ellipse cx="103" cy="84" rx="12" ry="20" fill="' + bulu[2] + '" transform="rotate(-24 103 84)"/>' +
      '<circle cx="60" cy="62" r="48" fill="url(#' + id + 'b)"/>' +
      (puyuh ? '<g fill="none" stroke="#4a2c14" stroke-width="7" stroke-linecap="round" opacity=".8"><path d="M60 17V36M41 21C36 28 34 34 33 41M79 21C84 28 86 34 87 41"/></g>' : '') +
      '<g fill="#20160c"><circle cx="42" cy="58" r="6.5"/><circle cx="78" cy="58" r="6.5"/></g><g fill="#fff"><circle cx="44" cy="55.500" r="2.300"/><circle cx="80" cy="55.500" r="2.300"/></g>' +
      '<path d="M49 69L60 62L71 69L60 80Z" fill="#f0781e"/><path d="M49 69L71 69L60 80Z" fill="#c9560c"/>' +
      '<path d="M9 88L25 102L42 87L60 104L78 87L95 102L111 88C115 122 90 146 60 146C30 146 5 122 9 88Z" fill="url(#' + id + 'k)"/>' +
      bintik([[30, 116, 7, 5], [60, 122, 8, 6], [90, 114, 6, 7], [46, 134, 3, 3], [76, 134, 3, 3]]);
  } else {
    isi = '<path d="M60 6C88 6 110 56 110 92C110 125 88 145 60 145C32 145 10 125 10 92C10 56 32 6 60 6Z" fill="url(#' + id + 'k)"/>' +
      bintik([[58, 24, 6, 4], [72, 38, 5, 7], [86, 66, 8, 6], [56, 74, 9, 6], [28, 82, 6, 8], [92, 98, 6, 8], [68, 108, 10, 7], [38, 116, 8, 6], [58, 54, 2.5, 2.5], [76, 86, 3, 3], [46, 96, 3, 3], [56, 130, 3, 3], [84, 122, 3, 3]]) +
      '<ellipse cx="40" cy="42" rx="10" ry="17" fill="#fff" opacity=".5" transform="rotate(24 40 42)"/>';
  }
  return '<svg viewBox="0 0 120 150" aria-hidden="true"><defs>' + warna('k', kulit) + warna('b', bulu) + '</defs>' + isi + '</svg>';
}

const Telur = (function() {
  let kotak, giliran = 0;
  const tunggu = function(ms) { return new Promise(function(r) { setTimeout(r, ms); }); };
  const tenang = function() { return matchMedia('(prefers-reduced-motion: reduce)').matches; };

  function sedia() {
    if (kotak) return;
    kotak = document.createElement('dialog');
    kotak.className = 'telur-skrin';
    kotak.setAttribute('aria-labelledby', 'telurTajuk');
    kotak.innerHTML = '<div class="telur-isi"><div class="telur-pentas" aria-hidden="true"><i class="telur-kilat"></i><div class="telur-serpih">' + '<i></i>'.repeat(18) + '</div>' +
      '<div class="telur-badan"><div class="telur-anak"></div><div class="telur-kulit bawah"></div><div class="telur-kulit atas"></div></div><i class="telur-bayang"></i></div>' +
      '<strong id="telurTajuk" role="status"></strong><span id="telurTeks"></span></div>';
    kotak.querySelectorAll('.telur-serpih i').forEach(function(s, n) {
      const sudut = n / 18 * Math.PI * 2, jauh = 130 + n * 53 % 100;
      s.style.setProperty('--x', Math.round(Math.cos(sudut) * jauh) + 'px');
      s.style.setProperty('--y', Math.round(Math.sin(sudut) * jauh) + 'px');
      s.style.setProperty('--r', (n * 97 % 720) + 'deg');
    });
    kotak.addEventListener('cancel', function(e) { e.preventDefault(); }); // jangan tertutup semasa menyimpan
    document.body.appendChild(kotak);
  }

  // Telur.mula('Menyimpan…', 'ayam' | 'puyuh') -> { menetas(tajuk, teks): Promise, batal() }
  function mula(teks, baka) {
    sedia();
    const saya = ++giliran, tamat = function() { return saya !== giliran; };
    const jenis = baka === 'puyuh' ? 'puyuh' : 'ayam';
    kotak.querySelector('.telur-anak').innerHTML = lukisObjek('anak-' + jenis);
    kotak.querySelector('.telur-kulit.atas').innerHTML = lukisObjek('telur-' + jenis);
    kotak.querySelector('.telur-kulit.bawah').innerHTML = lukisObjek('telur-' + jenis);
    kotak.querySelector('#telurTajuk').textContent = teks;
    kotak.querySelector('#telurTeks').textContent = '';
    kotak.onclick = null;
    kotak.dataset.babak = 'jatuh';
    if (!kotak.open) kotak.showModal();
    const mulaPada = Date.now();
    const goyang = tunggu(tenang() ? 0 : 650).then(function() { if (!tamat() && kotak.dataset.babak === 'jatuh') kotak.dataset.babak = 'goyang'; });
    return {
      menetas: async function(tajuk, butiran) {
        await goyang;
        await tunggu(Math.max(0, 1300 - (Date.now() - mulaPada))); // telur sempat bergoyang walaupun server laju
        if (tamat()) return;
        kotak.dataset.babak = 'menetas';
        kotak.querySelector('#telurTajuk').textContent = tajuk;
        kotak.querySelector('#telurTeks').textContent = butiran || '';
        await tunggu(700);
        await Promise.race([tunggu(1300), new Promise(function(r) { kotak.onclick = r; })]); // tekan untuk langkau
        if (tamat()) return;
        giliran++;
        kotak.close();
      },
      batal: function() { if (tamat()) return; giliran++; kotak.close(); }
    };
  }
  return { mula: mula };
})();
