// Selalu pakai HTTPS (link anggota dibuat dari alamat halaman ini)
if (location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  location.replace('https://' + location.host + location.pathname + location.search + location.hash);
}

// Panggilan ke backend Google Apps Script
async function api(action, payload) {
  const url = (window.APP_CONFIG || {}).API_URL || '';
  if (!/^https?:\/\//.test(url)) throw new Error('Alamat server belum diatur (config.js).');
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action: action }, payload || {}))
    });
  } catch (e) {
    throw new Error('Tidak bisa terhubung. Periksa koneksi internet lalu coba lagi.');
  }
  let j;
  try { j = await res.json(); } catch (e) { throw new Error('Server sedang sibuk. Coba lagi sebentar.'); }
  if (!j.ok) { const err = new Error(j.error || 'Terjadi kesalahan.'); err.code = j.code; throw err; }
  return j;
}

function $(id) { return document.getElementById(id); }
function show(el, on) { (typeof el === 'string' ? $(el) : el).classList.toggle('hidden', !on); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
