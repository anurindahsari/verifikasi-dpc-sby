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

// Ketua bidang sesuai SK DPD V HISWANA MIGAS No. 083/Kpts/DPD.V/HM/2026
const KETUA_BIDANG = [
  { bidang: 'Bidang SPBU', ketua: 'Farizal Dwi Wicaksana, S.E.', isi: ['SPBU'] },
  { bidang: 'Bidang LPG PSO', ketua: 'Aristiawan Dimas, S.T.', isi: ['LPG PSO'] },
  { bidang: 'Bidang LPG NPSO', ketua: 'Mira Laksmi Muriani, S.E.', isi: ['LPG NON-PSO'] },
  { bidang: 'Bidang SPPBE & BPT', ketua: 'Go Bowie Iskandar, S.E.', isi: ['SPPBE'] },
  { bidang: 'Bidang Transportir & Bunker Service', ketua: 'Rachmat Calief Zulfikar, MBA.', isi: ['TRANSPORTIR', 'BUNKER SERVIS'] },
  { bidang: 'Bidang Pelumas', ketua: 'Sia Budianto Eko Cahyono, S.T.', isi: ['PELUMAS'] },
  { bidang: 'Bidang Aspal', ketua: 'Mulianti, S.T., M.T.', isi: ['ASPAL'] }
];
function ketuaDari(bidangUsaha) {
  const b = String(bidangUsaha || '').trim().toUpperCase();
  return KETUA_BIDANG.find(k => k.isi.indexOf(b) >= 0) || { bidang: 'Belum ada bidangnya di SK', ketua: '', isi: [] };
}

// Nama badan usaha tanpa keterangan "pecahan" (WA & halaman anggota); keterangannya hanya untuk catatan admin
function pecahanDari(s) {
  const t = String(s == null ? '' : s).trim();
  const m = t.match(/\s*(?:[-–(]\s*)?pecahan\b\s*([^)]*)\)?\s*$/i);
  return m && m.index > 0 ? { nama: t.slice(0, m.index).trim(), catatan: m[1].trim() } : { nama: t, catatan: '' };
}
function tanpaPecahan(s) { return pecahanDari(s).nama; }
