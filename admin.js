(function () {
  const S = {
    kode: '', me: null, rows: [], rekap: [], ringkasan: null, adminsMini: [], admins: [],
    settings: { template: '', pengingat: '', batas: '' },
    filter: 'Semua', bidang: '', kota: '', pj: '', q: '', limit: 60, cur: null, sel: new Set()
  };
  const STATUS = [
    ['Semua', 'Semua data', ''],
    ['Belum dikirim', 'Belum dikirim', 'b-belum'],
    ['Terkirim', 'Terkirim', 'b-kirim'],
    ['Dikonfirmasi', 'Dikonfirmasi benar', 'b-benar'],
    ['Ada koreksi', 'Perlu ditinjau', 'b-koreksi'],
    ['Disetujui', 'Koreksi disetujui', 'b-setuju'],
    ['Ditolak', 'Koreksi ditolak', 'b-tolak'],
    ['Nomor kosong', 'Tanpa nomor WA', 'b-tolak'],
    ['Tidak lengkap', 'Data tidak lengkap', 'b-tolak'],
    ['Email default', 'Email default SPBU', 'b-tolak'],
    ['Tidak aktif', 'Dilaporkan tidak aktif', 'b-tolak'],
    ['Ganti pemilik', 'Dilaporkan ganti pemilik', 'b-koreksi']
  ];
  const sudahKirim = r => !!r.dikirimOleh || r.status !== 'Belum dikirim';
  // tanpa nomor WA: dipisahkan dari pembagian dan dari daftar kirim
  // dipegang admin lain: tidak bisa dikirim/diubah sebelum diambil alih (berlaku juga untuk super admin)
  const milikLain = r => r.lain || !!(r.pjId && S.me && r.pjId !== S.me.id);
  const noWa = r => r.lain ? (r.kurang || []).indexOf('No. WA') >= 0 : !r.wa;
  const kurang = r => r.kurang || [];
  // status "Belum dikirim"/"Terkirim" sudah terwakili tanda kirim, jadi badge hanya untuk status jawaban
  const stBadge = r => ['Belum dikirim', 'Terkirim'].indexOf(r.status) >= 0 ? '' : '<span class="badge ' + badgeCls(r.status) + '">' + esc(r.status) + '</span>';
  const DIJAWAB = ['Dikonfirmasi', 'Ada koreksi', 'Disetujui', 'Ditolak'];
  const badgeCls = s => (STATUS.find(x => x[0] === s) || [0, 0, 'b-belum'])[2];
  const siteBase = () => new URL('./', location.href).href.replace(/\/$/, '');
  const sup = () => !!(S.me && S.me.super);
  // tab Ringkasan hanya untuk Arinta
  const bolehRingkasan = () => !!(S.me && S.me.super && /arinta/i.test(S.me.nama));

  function toast(msg) {
    document.querySelectorAll('.toast').forEach(x => x.remove());
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }
  function err(id, msg) { const el = $(id); el.textContent = msg || ''; show(el, !!msg); }
  function lokal(wa) { return wa && wa.indexOf('62') === 0 ? '0' + wa.slice(2) : (wa || ''); }
  function fmtHp(wa) { return lokal(wa).replace(/(\d{4})(\d{4})(\d+)/, '$1 $2 $3'); }
  function hariLalu(t) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t || ''); if (!m) return '';
    const n = Math.floor((Date.now() - new Date(+m[1], m[2] - 1, +m[3]).getTime()) / 864e5);
    return n <= 0 ? 'hari ini' : n + ' hari lalu';
  }

  function daftarUsaha(r) {
    const g = r.grup && r.grup.length > 1 ? r.grup : [r.usaha];
    if (g.length === 1) return g[0];
    if (g.length <= 3) return g.slice(0, -1).join(', ') + ' dan ' + g[g.length - 1];
    return g.length + ' badan usaha (' + g.slice(0, 3).join(', ') + ', dan ' + (g.length - 3) + ' lainnya)';
  }
  function isiPesan(tpl, r) {
    const nama = r.nama || ('Pimpinan ' + r.usaha);
    if (!S.settings.batas) tpl = tpl.split('\n').filter(l => l.indexOf('{batas}') < 0).join('\n').replace(/\n{3,}/g, '\n\n');
    return tpl.replace(/\{nama\}/g, nama).replace(/\{usaha\}/g, daftarUsaha(r))
      .replace(/\{link\}/g, siteBase() + '/?t=' + r.token).replace(/\{batas\}/g, S.settings.batas);
  }
  const perluPengingat = r => r.status === 'Terkirim';
  const pesan = r => isiPesan(perluPengingat(r) ? S.settings.pengingat : S.settings.template, r);

  /* ---------- login ---------- */
  function terima(r) {
    // "Dibuka" tidak ditampilkan terpisah: cukup "Terkirim"
    r.rows.forEach(x => { if (x.status === 'Dibuka') x.status = 'Terkirim'; });
    // nama tanpa "pecahan" (juga bila server belum mengirimnya terpisah)
    r.rows.forEach(x => {
      const p = pecahanDari(x.usaha); if (p.catatan) { x.usaha = p.nama; x.pecahan = x.pecahan || p.catatan; }
      if (x.baru && x.baru.usaha) x.baru.usaha = tanpaPecahan(x.baru.usaha);
      if (x.grup) x.grup = x.grup.map(tanpaPecahan);
      if (x.emailDefault === undefined) x.emailDefault = /^spbu[\s._-]?\d{4,9}@/i.test(String(x.email || '').trim());
    });
    if (r.ringkasan && r.ringkasan.status) {
      const st = r.ringkasan.status;
      st['Terkirim'] = (st['Terkirim'] || 0) + (st['Dibuka'] || 0); delete st['Dibuka'];
    }
    (r.rekap || []).forEach(x => { x.terkirim = (x.belumDibuka || 0) + (x.dibuka || 0); });
    S.rows = r.rows; S.settings = r.settings; S.me = r.me; S.rekap = r.rekap || [];
    S.ringkasan = r.ringkasan; S.adminsMini = r.admins || []; S.versi = r.versi || 0;
    const ada = new Set(S.rows.map(x => x.id));
    S.sel.forEach(id => { if (!ada.has(id)) S.sel.delete(id); });
  }
  function renderSemua() { fillFilters(); render(); if (bolehRingkasan()) renderRingkasan(); bersihkanNoWa(); }
  async function login(kode, silent) {
    S.kode = kode;
    show('app-loading', true);
    try {
      terima(await api('admin.list', { kode: kode }));
      simpanSesi(kode);
      show('v-login', false); show('v-app', true);
      $('who').textContent = S.me.nama + (sup() ? ' · Super admin' : ''); show('who', true); show('b-keluar', true);
      show('tab-kelola', sup()); show('tab-rekap', bolehRingkasan()); show('b-setting', sup()); show('bulk', sup()); show('link-box', sup());
      renderSemua();
      muatMasukan();
    } catch (e) {
      // keluar hanya bila kode memang tidak berlaku; gangguan jaringan/server tidak membuat admin keluar
      if (e.code === 'AUTH') hapusSesi();
      else if (silent) { toast(e.message + ' Mencoba lagi…'); setTimeout(() => login(kode, true), 4000); return; }
      show('v-app', false); show('v-login', true);
      if (!silent) err('login-err', e.message);
    } finally {
      show('app-loading', false);
    }
  }
  $('f-login').addEventListener('submit', e => {
    e.preventDefault(); err('login-err');
    $('b-login').disabled = true;
    login($('l-kode').value.trim()).finally(() => { $('b-login').disabled = false; });
  });
  $('b-keluar').addEventListener('click', () => { hapusSesi(); location.reload(); });

  async function reload(quiet) {
    show('app-loading', true);
    try { terima(await api('admin.list', { kode: S.kode })); renderSemua(); if (!quiet) toast('Data diperbarui'); }
    catch (e) { toast(e.message); if (e.code === 'AUTH') setTimeout(() => location.reload(), 1500); }
    finally { show('app-loading', false); }
  }
  $('b-reload').addEventListener('click', () => reload());

  /* ---------- daftar ---------- */
  function fillFilters() {
    const set = [...new Set(S.rows.map(r => r.bidang).filter(Boolean))];
    $('f-bidang').innerHTML = '<option value="">Semua bidang</option>' + set.map(b => '<option>' + esc(b) + '</option>').join('');
    $('f-bidang').value = S.bidang;
    const kota = [...new Set(S.rows.map(r => r.kota).filter(Boolean))].sort((a, b) => (a === 'Tidak tercantum') - (b === 'Tidak tercantum') || a.localeCompare(b));
    $('f-kota').innerHTML = '<option value="">Semua kota/kab.</option>' + kota.map(k => '<option>' + esc(k) + '</option>').join('');
    $('f-kota').value = S.kota;
    const nama = [...new Set(S.rekap.map(x => x.nama).concat(S.rows.map(r => r.pj)).filter(n => n && n !== S.me.nama))];
    $('f-pj').innerHTML = '<option value="">Semua penanggung jawab</option>' +
      '<option value="__bisa">Bisa saya kirim (belum dipegang + bagian saya)</option>' +
      '<option value="__belum">Belum dipegang siapa pun</option><option value="__saya">Bagian saya</option>' +
      nama.map(n => '<option value="n:' + esc(n) + '">Bagian ' + esc(n) + '</option>').join('');
    $('f-pj').value = S.pj;
  }
  function lolosDasar(r) {
    if (S.bidang && r.bidang !== S.bidang) return false;
    if (S.kota && r.kota !== S.kota) return false;
    if (S.pj === '__belum') { if (r.pjId) return false; }
    else if (S.pj === '__saya') { if (r.pjId !== S.me.id) return false; }
    else if (S.pj === '__bisa') { if (r.pjId && r.pjId !== S.me.id) return false; }
    else if (S.pj && S.pj.indexOf('n:') === 0 && r.pj !== S.pj.slice(2)) return false;
    return true;
  }
  function cocok(r) {
    if (!lolosDasar(r)) return false;
    if (S.filter === 'Nomor kosong') { if (!noWa(r)) return false; }
    else if (S.filter === 'Tidak lengkap') { if (!kurang(r).length) return false; }
    else if (S.filter === 'Email default') { if (!r.emailDefault) return false; }
    else if (S.filter === 'Tidak aktif') { if (!r.tidakAktif) return false; }
    else if (S.filter === 'Ganti pemilik') { if (!r.gantiPemilik) return false; }
    else if (S.filter !== 'Semua' && r.status !== S.filter) return false;
    if (S.q) {
      const hay = [r.usaha, r.pecahan, r.nama, r.wa, lokal(r.wa), r.spbu, r.spbu.replace(/\D/g, ''), r.alamat, r.email, r.pj, r.kota].join(' ').toLowerCase();
      if (S.q.split(/\s+/).some(w => hay.indexOf(w) < 0)) return false;
    }
    return true;
  }
  function hitungStatus(rows) {
    const o = {};
    STATUS.forEach(([k]) => { o[k] = k === 'Semua' ? rows.length : k === 'Nomor kosong' ? rows.filter(noWa).length : k === 'Tidak lengkap' ? rows.filter(r => kurang(r).length).length : k === 'Email default' ? rows.filter(r => r.emailDefault).length : k === 'Tidak aktif' ? rows.filter(r => r.tidakAktif).length : k === 'Ganti pemilik' ? rows.filter(r => r.gantiPemilik).length : rows.filter(r => r.status === k).length; });
    return o;
  }
  function renderStats() {
    const n = hitungStatus(S.rows.filter(lolosDasar));
    $('stats').innerHTML = STATUS.map(([k, label]) =>
      '<button type="button" class="stat' + (S.filter === k ? ' on' : '') + '" data-f="' + esc(k) + '"><b>' + n[k] + '</b><span>' + esc(label) + '</span></button>').join('');
  }
  // yang belum ada yang mengirimi pesan selalu di atas; yang sudah turun ke bawah
  function tampil() {
    return S.rows.filter(cocok).map((r, i) => [r, i])
      .sort((a, b) => (noWa(a[0]) - noWa(b[0])) || (sudahKirim(a[0]) - sudahKirim(b[0])) || (milikLain(a[0]) - milikLain(b[0])) || (a[1] - b[1]))
      .map(x => x[0]);
  }
  function render() {
    renderStats();
    const list = tampil();
    const perWa = {};
    S.rows.forEach(r => { if (r.wa) perWa[r.wa] = (perWa[r.wa] || 0) + 1; });
    $('count').textContent = list.length + ' badan usaha' + (list.length > S.limit ? ' · menampilkan ' + S.limit + ' pertama' : '');
    $('list').innerHTML = list.slice(0, S.limit).map(r => {
      const meta = esc([r.bidang, r.kota, r.spbu ? 'No. SPBU ' + r.spbu : ''].filter(Boolean).join(' · ')) +
        (r.pecahan ? ' · <span class="pecahan" title="Catatan admin: tidak ditampilkan di WA dan halaman anggota">Pecahan: ' + esc(r.pecahan) + '</span>' : '');
      const pjTag = noWa(r) && !sudahKirim(r) ? '<span class="pj none">Tidak dibagi</span>' : r.pj ? '<span class="pj">' + esc(r.pj === S.me.nama ? 'Saya' : r.pj) + '</span>' : '<span class="pj none">Belum dipegang</span>';
      const oleh = r.dikirimOleh ? (r.dikirimOleh === S.me.nama ? 'Anda' : r.dikirimOleh) : '';
      const kirimInfo = noWa(r) && !sudahKirim(r)
        ? '<div class="ktag nowa">✕ TIDAK ADA NOMOR WA' + (r.catatanAdmin && /WhatsApp/.test(r.catatanAdmin) ? ' · ' + esc(r.catatanAdmin) : '') + '</div>'
        : sudahKirim(r)
        ? '<div class="ktag sudah">✓ SUDAH DIKIRIM' + (oleh ? ' oleh ' + esc(oleh) : '') +
          (r.dikirim ? ' · ' + esc(r.dikirim) + (hariLalu(r.dikirim) ? ' (' + esc(hariLalu(r.dikirim)) + ')' : '') : '') + '</div>'
        : '<div class="ktag belum">● BELUM ADA YANG MENGIRIM</div>';
      const kr = (kurang(r).length ? '<div class="kurang">Data belum lengkap: ' + esc(kurang(r).join(', ')) + '</div>' : '') +
        (r.emailDefault ? '<div class="kurang">Email default SPBU' + (r.email ? ' (' + esc(r.email) + ')' : '') + ' · catatan admin, tidak ditampilkan ke anggota</div>' : '');
      const rowCls = noWa(r) && !sudahKirim(r) ? ' k-nowa' : sudahKirim(r) ? ' k-sudah' : ' k-belum';
      if (milikLain(r)) {
        const isiL = '<div>' + kirimInfo + '<h3>' + esc(r.usaha) + stBadge(r) + pjTag + '</h3>' + '<div class="meta">' + meta + '</div>' + kr + '</div>';
        return '<div class="row lain' + rowCls + (S.sel.has(r.id) ? ' sel' : '') + '" data-id="' + r.id + '">' +
          (sup() ? '<label class="pick"><input type="checkbox" data-a="sel"' + (S.sel.has(r.id) ? ' checked' : '') + ' aria-label="Pilih ' + esc(r.usaha) + '">' + isiL + '</label>' : isiL) +
          '<div class="btns"><span class="meta">Bagian ' + esc(r.pj) + '</span><button class="btn btn-sm btn-ghost" data-a="ambil">Ambil alih</button></div></div>';
      }
      const info = [];
      if (r.dijawab) info.push('Dijawab ' + r.dijawab);
      if (r.diproses) info.push((r.status === 'Ditolak' ? 'Ditolak ' : 'Disetujui ') + r.diproses + (r.diprosesOleh ? ' oleh ' + r.diprosesOleh : ''));
      const labelWa = r.status === 'Belum dikirim' ? 'Kirim WA' : perluPengingat(r) ? 'Kirim pengingat' : 'Kirim ulang WA';
      const grp = r.grup ? '<div class="grp">Nomor ini terdaftar untuk ' + r.grup.length + ' badan usaha · 1 pesan untuk semua</div>' : '';
      const lapor = (r.tidakAktif ? '<div class="lapor">⚠ Dilaporkan anggota: badan usaha sudah <b>tidak aktif</b></div>' : '') +
        (r.gantiPemilik ? '<div class="lapor">⚠ Dilaporkan anggota: <b>sudah ganti kepemilikan</b> · owner baru: ' + esc(r.ownerBaru || '–') + (r.telpOwnerBaru ? ' · ' + esc(fmtHp(r.telpOwnerBaru)) : '') + '</div>' : '');
      const riw = r.status === 'Disetujui' ? blokRiwayat(r) : '';
      const isi = '<div>' + kirimInfo + '<h3>' + esc(r.usaha) + stBadge(r) + pjTag + '</h3>' +
        '<div class="meta">' + meta + '</div>' +
        '<div class="who">' + (r.nama ? esc(r.nama) : '<span style="color:var(--muted)">Nama pemilik kosong</span>') + ' · ' +
        (r.wa ? esc(fmtHp(r.wa)) : '<span class="bad">Nomor WA kosong</span>') + '</div>' + grp + lapor + riw + kr +
        (info.length ? '<div class="meta">' + esc(info.join(' · ')) + '</div>' : '') + '</div>';
      return '<div class="row' + rowCls + (S.sel.has(r.id) ? ' sel' : '') + '" data-id="' + r.id + '">' +
        (sup() ? '<label class="pick"><input type="checkbox" data-a="sel"' + (S.sel.has(r.id) ? ' checked' : '') + ' aria-label="Pilih ' + esc(r.usaha) + '">' + isi + '</label>' : isi) +
        '<div class="btns">' +
        (r.status === 'Ada koreksi' ? '<button class="btn btn-sm btn-yellow" data-a="review">Tinjau koreksi</button>' : '') +
        (r.status === 'Disetujui' ? '<button class="btn btn-sm btn-ghost" data-a="unapprove">Kembalikan ke Perlu ditinjau</button>' : '') +
        (r.wa ? '<button class="btn btn-sm btn-wa" data-a="wa">' + labelWa + '</button>' +
          '<button class="btn btn-sm btn-ghost" data-a="copy">Salin pesan</button>' : '') +
        '<button class="btn btn-sm btn-ghost" data-a="recip">' + (r.wa ? 'Ubah penerima' : 'Isi nomor WA') + '</button>' +
        (r.wa && S.versi >= 6 ? '<button class="btn btn-sm btn-ghost" data-a="nowa">Bukan nomor WA</button>' : '') +
        '</div></div>';
    }).join('') || '<div class="card" style="text-align:center;color:var(--muted)">Tidak ada data untuk filter ini.</div>';
    show('b-more', list.length > S.limit);
    renderSel();
  }
  function renderSel() {
    if (!sup()) return;
    const list = tampil();
    $('sel-n').textContent = S.sel.size + ' dipilih';
    $('b-bagi').disabled = !S.sel.size;
    $('sel-all').checked = list.length > 0 && list.every(r => S.sel.has(r.id));
  }

  $('stats').addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    S.filter = b.dataset.f; S.limit = 60; render();
  });
  $('f-bidang').addEventListener('change', e => { S.bidang = e.target.value; S.limit = 60; render(); });
  $('f-pj').addEventListener('change', e => { S.pj = e.target.value; S.limit = 60; render(); });
  $('f-kota').addEventListener('change', e => { S.kota = e.target.value; S.limit = 60; render(); });
  let qt;
  $('q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { S.q = e.target.value.trim().toLowerCase(); S.limit = 60; render(); }, 150); });
  $('b-more').addEventListener('click', () => { S.limit += 60; render(); });

  const byId = id => S.rows.find(r => r.id === Number(id));
  $('list').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const row = b.closest('.row'); if (!row) return;
    const r = byId(row.dataset.id);
    if (!r) return;
    const a = b.dataset.a;
    if (a === 'ambil') { e.preventDefault(); ambilAlih(r); return; }
    if (a === 'sel' && r.lain) return;
    if (a !== 'sel' && milikLain(r)) return;
    if (a === 'sel') {
      if (b.checked) S.sel.add(r.id); else S.sel.delete(r.id);
      row.classList.toggle('sel', b.checked); renderSel(); return;
    }
    e.preventDefault();
    if (a === 'wa') kirim(r);
    else if (a === 'copy') salin(r);
    else if (a === 'recip') bukaRecip(r);
    else if (a === 'review') bukaReview(r);
    else if (a === 'nowa') tandaiNoWa(r);
    else if (a === 'unapprove') kembalikan(r);
  });
  $('sel-all').addEventListener('change', e => {
    tampil().forEach(r => { if (r.lain) return; if (e.target.checked) S.sel.add(r.id); else S.sel.delete(r.id); });
    render();
  });

  /* ---------- kirim WA ---------- */
  function kirim(r) {
    if (!r.wa || milikLain(r)) return;
    const jenis = perluPengingat(r) ? 'pengingat' : 'pesan';
    window.open('https://wa.me/' + r.wa + '?text=' + encodeURIComponent(pesan(r)), '_blank', 'noopener');
    const grup = S.rows.filter(x => !x.lain && x.wa === r.wa && (x === r || !x.pjId || x.pjId === S.me.id));
    const lama = grup.map(x => ({ x: x, status: x.status, dikirim: x.dikirim, dikirimOleh: x.dikirimOleh, pjId: x.pjId, pj: x.pj }));
    grup.forEach(x => {
      if (x.status === 'Belum dikirim') x.status = 'Terkirim';
      x.dikirim = new Date().toISOString().slice(0, 10) + ' (baru saja)';
      if (!x.dikirimOleh) x.dikirimOleh = S.me.nama;
      if (!x.pjId) { x.pjId = S.me.id; x.pj = S.me.nama; }
    });
    render();
    api('admin.markSent', { kode: S.kode, id: r.id, jenis: jenis })
      .then(res => { (res.rows || []).forEach(u => { const x = byId(u.id); if (x) Object.assign(x, { status: u.status === 'Dibuka' ? 'Terkirim' : u.status, dikirimOleh: u.dikirimOleh, pjId: u.pjId, pj: u.pj }); }); render(); })
      .catch(e => { lama.forEach(l => Object.assign(l.x, { status: l.status, dikirim: l.dikirim, dikirimOleh: l.dikirimOleh, pjId: l.pjId, pj: l.pj })); render(); toast('Belum tersimpan: ' + e.message); });
  }
  $('b-next').addEventListener('click', () => {
    const boleh = x => !milikLain(x) && x.status === 'Belum dikirim' && x.wa;
    const r = tampil().find(boleh);
    if (!r) { toast('Tidak ada data belum dikirim (bagian Anda / belum dipegang) untuk filter ini.'); return; }
    kirim(r);
    toast('Membuka WA untuk ' + r.usaha);
  });
  async function salin(r) {
    const txt = pesan(r);
    try { await navigator.clipboard.writeText(txt); toast('Pesan disalin'); }
    catch (e) { window.prompt('Salin pesan ini:', txt); }
  }

  /* ---------- modal umum ---------- */
  function modal(id, on) { show(id, on); if (on) { const f = $(id).querySelector('input:not([type=radio]):not([type=checkbox]),textarea,select'); if (f) f.focus(); } }
  document.querySelectorAll('.modal').forEach(m => {
    m.addEventListener('click', e => { if (e.target === m || e.target.hasAttribute('data-close')) modal(m.id, false); });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.modal:not(.hidden)').forEach(m => modal(m.id, false)); });

  /* ---------- ubah penerima ---------- */
  function bukaRecip(r) {
    S.cur = r; err('recip-err');
    $('m-recip-usaha').textContent = r.usaha;
    $('r-nama').value = r.nama || '';
    $('r-wa').value = lokal(r.wa);
    modal('m-recip', true);
  }
  $('f-recip').addEventListener('submit', async e => {
    e.preventDefault();
    const r = S.cur; $('b-recip').disabled = true; err('recip-err');
    try {
      const x = await api('admin.updateRecipient', { kode: S.kode, id: r.id, nama: $('r-nama').value.trim(), wa: $('r-wa').value });
      r.nama = $('r-nama').value.trim(); r.wa = x.wa; if (!r.telp) r.telp = x.wa;
      modal('m-recip', false); render(); toast('Penerima disimpan');
    } catch (ex) { err('recip-err', ex.message); }
    finally { $('b-recip').disabled = false; }
  });

  /* ---------- riwayat perubahan & kembalikan ke perlu ditinjau ---------- */
  const LABEL_KOLOM = { usaha: 'Nama badan usaha', nama: 'Nama pemilik', telp: 'No. telepon', alamat: 'Alamat usaha', email: 'Alamat <i>email</i>' };
  function blokRiwayat(r) {
    const h = r.riwayat;
    if (!h || !h.lama) return '<div class="riw"><b>Riwayat perubahan</b><div class="meta">Disetujui ' + esc(r.diproses || '') + (r.diprosesOleh ? ' oleh ' + esc(r.diprosesOleh) : '') +
      '. Rincian data sebelumnya tidak tersimpan karena disetujui sebelum fitur riwayat tersedia.</div></div>';
    const tampil = (k, v) => k === 'telp' ? lokal(String(v || '')) : String(v || '');
    const beda = Object.keys(LABEL_KOLOM).filter(k => tampil(k, h.lama[k]).trim() !== tampil(k, h.baru[k]).trim());
    return '<div class="riw"><b>Riwayat perubahan</b> <span class="meta">· disetujui ' + esc(h.waktu || '') + (h.oleh ? ' oleh ' + esc(h.oleh) : '') + '</span>' +
      (beda.length ? '<ul>' + beda.map(k => '<li><span class="meta">' + LABEL_KOLOM[k] + ':</span> <s>' + (esc(tampil(k, h.lama[k])) || '<i>kosong</i>') + '</s> → <b>' +
        (esc(tampil(k, h.baru[k])) || '<i>kosong</i>') + '</b></li>').join('') + '</ul>' : '<div class="meta">Tidak ada data yang berubah.</div>') + '</div>';
  }
  async function kembalikan(r) {
    if (!window.confirm('Kembalikan ' + r.usaha + ' ke "Perlu ditinjau"?\n\n' + (r.riwayat && r.riwayat.lama
      ? 'Data di sheet (tab VERIFIKASI dan tab asal) dikembalikan ke data sebelum disetujui. Perbaikan dari anggota tetap tersimpan untuk ditinjau ulang.'
      : 'Data sebelum disetujui tidak tersimpan, jadi isi sheet tetap seperti sekarang; hanya statusnya yang kembali ke Perlu ditinjau.'))) return;
    try {
      const x = await api('admin.unapprove', { kode: S.kode, id: r.id });
      toast(x.dataDikembalikan ? 'Dikembalikan ke Perlu ditinjau, data lama dipulihkan' : 'Dikembalikan ke Perlu ditinjau');
      await reload(true);
    } catch (ex) { toast(ex.message); }
  }

  /* ---------- tinjau koreksi ---------- */
  const KOLOM = [['usaha', 'Nama badan usaha'], ['nama', 'Nama pemilik'], ['alamat', 'Alamat usaha'], ['telp', 'No. telepon'], ['email', 'Alamat <i>email</i>']];
  function bukaReview(r) {
    S.cur = r; err('review-err'); $('rv-alasan').value = '';
    $('m-review-sub').textContent = r.usaha + ' · dikirim ' + (r.dijawab || '');
    $('diff').innerHTML = KOLOM.map(([k, label]) => {
      const lama = k === 'telp' ? lokal(r.telp) : (r[k] || '');
      const baru = k === 'telp' ? lokal(r.baru.telp) : (r.baru[k] || '');
      const beda = String(lama).trim() !== String(baru).trim();
      return '<tr class="' + (beda ? 'chg' : '') + '"><td>' + label + '</td><td>' + (esc(lama) || '<i style="color:var(--muted)">kosong</i>') +
        '</td><td class="new">' + (esc(baru) || '<i style="color:var(--muted)">kosong</i>') + '</td></tr>';
    }).join('');
    const n = $('review-note');
    n.textContent = r.baru.catatan ? 'Catatan anggota: ' + r.baru.catatan : '';
    show(n, !!r.baru.catatan);
    const lp = $('review-lapor');
    lp.innerHTML = (r.tidakAktif ? '<div>⚠ Anggota melaporkan badan usaha ini <b>sudah tidak aktif</b>.</div>' : '') +
      (r.gantiPemilik ? '<div>⚠ Anggota melaporkan badan usaha ini <b>sudah ganti kepemilikan</b>. Owner baru: <b>' + esc(r.ownerBaru || '–') + '</b>' +
        (r.telpOwnerBaru ? ', telepon <b>' + esc(fmtHp(r.telpOwnerBaru)) + '</b>' : '') + '. Jika disetujui, nama pemilik diganti menjadi owner baru.</div>' : '');
    show(lp, !!(r.tidakAktif || r.gantiPemilik));
    modal('m-review', true);
  }
  async function proses(action) {
    const r = S.cur; $('b-setuju').disabled = $('b-tolak').disabled = true; err('review-err');
    try {
      await api(action, { kode: S.kode, id: r.id, alasan: $('rv-alasan').value.trim() });
      modal('m-review', false);
      toast(action === 'admin.approve' ? 'Disetujui, sheet sudah diperbarui' : 'Perbaikan ditolak');
      await reload(true);
    } catch (ex) { err('review-err', ex.message); }
    finally { $('b-setuju').disabled = $('b-tolak').disabled = false; }
  }
  $('b-setuju').addEventListener('click', () => proses('admin.approve'));
  $('b-tolak').addEventListener('click', () => proses('admin.reject'));

  /* ---------- pengaturan pesan ---------- */
  function preview() {
    const contoh = S.rows.find(r => r.wa) || { usaha: 'PT CONTOH', nama: 'Budi', token: 'contoh' };
    const simpan = S.settings;
    S.settings = { template: $('s-tpl').value, pengingat: $('s-ing').value, batas: $('s-batas').value.trim() };
    $('s-prev').textContent = isiPesan(S.settings.template, contoh);
    $('s-prev2').textContent = isiPesan(S.settings.pengingat, contoh);
    S.settings = simpan;
  }
  $('b-setting').addEventListener('click', () => {
    $('s-tpl').value = S.settings.template; $('s-ing').value = S.settings.pengingat; $('s-batas').value = S.settings.batas; err('set-err');
    preview(); modal('m-set', true);
  });
  ['s-tpl', 's-ing', 's-batas'].forEach(id => $(id).addEventListener('input', preview));
  $('f-set').addEventListener('submit', async e => {
    e.preventDefault();
    if ($('s-tpl').value.indexOf('{link}') < 0 || $('s-ing').value.indexOf('{link}') < 0) { err('set-err', 'Kedua pesan wajib berisi {link}.'); return; }
    $('b-set').disabled = true;
    try {
      const x = await api('admin.saveSettings', { kode: S.kode, template: $('s-tpl').value, pengingat: $('s-ing').value, batas: $('s-batas').value.trim() });
      S.settings = x.settings; modal('m-set', false); toast('Pesan disimpan');
    } catch (ex) { err('set-err', ex.message); }
    finally { $('b-set').disabled = false; }
  });

  /* ---------- bagi data ---------- */
  const targetAdmin = () => S.adminsMini;
  $('b-bagi').addEventListener('click', () => {
    const adm = targetAdmin();
    $('bg-n').textContent = S.sel.size;
    $('bg-satu').innerHTML = adm.map(a => '<option value="' + a.id + '">' + esc(a.nama) + (a.peran === 'Admin' ? '' : ' (super admin)') + '</option>').join('');
    $('bg-rata').innerHTML = adm.map(a => '<label class="chk"><input type="checkbox" value="' + a.id + '"' + (a.peran === 'Admin' ? ' checked' : '') + '> ' + esc(a.nama) + '</label>').join('');
    document.querySelector('input[name=bg-mode][value=satu]').checked = true;
    err('bagi-err'); infoBagi(); modal('m-bagi', true);
  });
  function modeBagi() { return document.querySelector('input[name=bg-mode]:checked').value; }
  function infoBagi() {
    const n = S.sel.size, m = modeBagi();
    const k = [...$('bg-rata').querySelectorAll('input:checked')].length;
    $('bg-info').textContent = m === 'rata' ? (k ? 'Sekitar ' + Math.ceil(n / k) + ' data per admin, dibagi berurutan per bidang.' : 'Pilih minimal satu admin.')
      : m === 'kosong' ? n + ' data akan dikembalikan ke “Belum dibagi”.' : n + ' data akan menjadi bagian admin yang dipilih.';
  }
  $('f-bagi').addEventListener('change', infoBagi);
  $('f-bagi').addEventListener('submit', async e => {
    e.preventDefault(); err('bagi-err');
    const ids = S.rows.filter(r => S.sel.has(r.id)).map(r => r.id);
    const m = modeBagi();
    let pairs;
    if (m === 'satu') pairs = ids.map(id => [id, Number($('bg-satu').value)]);
    else if (m === 'kosong') pairs = ids.map(id => [id, 0]);
    else {
      const t = [...$('bg-rata').querySelectorAll('input:checked')].map(x => Number(x.value));
      if (!t.length) { err('bagi-err', 'Pilih minimal satu admin.'); return; }
      const per = Math.ceil(ids.length / t.length);   // blok berurutan: data sebidang cenderung ke admin yang sama
      pairs = ids.map((id, i) => [id, t[Math.min(t.length - 1, Math.floor(i / per))]]);
    }
    $('b-bagi-ok').disabled = true;
    try {
      const x = await api('admin.assign', { kode: S.kode, pairs: pairs });
      modal('m-bagi', false); S.sel.clear();
      toast('Tersimpan: ' + Object.keys(x.hasil).map(k => k + ' ' + x.hasil[k]).join(', '));
      await reload(true);
    } catch (ex) { err('bagi-err', ex.message); }
    finally { $('b-bagi-ok').disabled = false; }
  });

  /* ---------- nomor bukan WhatsApp ---------- */
  async function tandaiNoWa(r) {
    const n = S.rows.filter(x => x.wa === r.wa).length;
    if (!window.confirm('Tandai ' + fmtHp(r.wa) + ' sebagai bukan nomor WhatsApp?\n\n' + (n > 1 ? n + ' badan usaha dengan nomor ini' : r.usaha) +
      ' akan dipindah ke "Tanpa nomor WA", status kirimnya dibatalkan, dan dikeluarkan dari pembagian admin.')) return;
    try {
      await api('admin.tanpaWa', { kode: S.kode, id: r.id });
      toast('Ditandai: bukan nomor WhatsApp');
      await reload(true);
    } catch (ex) { toast(ex.message); }
  }
  // super admin: badan usaha tanpa nomor WA yang masih tercatat dipegang admin otomatis dikeluarkan dari pembagian
  let sudahBersih = false;
  async function bersihkanNoWa() {
    if (sudahBersih || !sup()) return;
    sudahBersih = true;
    const pairs = S.rows.filter(r => !r.wa && r.pjId && !sudahKirim(r)).map(r => [r.id, 0]);
    if (!pairs.length) return;
    try { await api('admin.assign', { kode: S.kode, pairs: pairs }); toast(pairs.length + ' badan usaha tanpa nomor WA dikeluarkan dari pembagian'); await reload(true); }
    catch (ex) { /* dicoba lagi saat masuk berikutnya */ sudahBersih = false; }
  }

  /* ---------- bagi semua kontak otomatis (per nomor WA, berbobot) ---------- */
  function rencanaAuto() {
    const cakup = document.querySelector('input[name=au-cakup]:checked').value;
    const porsi = [...$('au-list').querySelectorAll('input')].map(x => ({ id: Number(x.dataset.id), nama: x.dataset.nama, w: Math.max(0, Number(String(x.value).replace(',', '.')) || 0) }))
      .filter(a => a.w > 0);
    const grup = {};
    S.rows.forEach(r => { const k = r.wa ? 'w' + r.wa : 'r' + r.id; (grup[k] = grup[k] || []).push(r); });
    const kontak = Object.values(grup).filter(g => g[0].wa && !g.some(sudahKirim) && (cakup === 'semua' || !g.some(r => r.pjId)));
    // urut per kota lalu bidang agar rapi; dibagi ke admin dengan beban/porsi terkecil
    kontak.sort((a, b) => (a[0].kota || '').localeCompare(b[0].kota || '') || (a[0].bidang || '').localeCompare(b[0].bidang || '') || a[0].id - b[0].id);
    const beban = {}; porsi.forEach(a => { beban[a.id] = { k: 0, b: 0 }; });
    const pairs = [];
    if (porsi.length) kontak.forEach(g => {
      let best = porsi[0];
      porsi.forEach(a => { if ((beban[a.id].k + 1) / a.w < (beban[best.id].k + 1) / best.w - 1e-9) best = a; });
      beban[best.id].k++; beban[best.id].b += g.length;
      g.forEach(r => pairs.push([r.id, best.id]));
    });
    S.rows.forEach(r => { if (!r.wa && r.pjId && !sudahKirim(r)) pairs.push([r.id, 0]); });   // tanpa nomor WA: keluarkan dari pembagian
    return { porsi, kontak, beban, pairs };
  }
  function infoAuto() {
    const p = rencanaAuto();
    $('au-list').querySelectorAll('[data-hasil]').forEach(el => {
      const x = p.beban[el.dataset.hasil];
      el.textContent = x ? '± ' + x.k + ' kontak (' + x.b + ' badan usaha)' : '—';
    });
    $('au-info').textContent = p.kontak.length + ' kontak akan dibagi. ' + S.rows.filter(r => !r.wa).length + ' badan usaha tanpa nomor WA tidak ikut dibagi.';
  }
  $('b-auto').addEventListener('click', () => {
    $('au-list').innerHTML = S.adminsMini.map(a =>
      '<div class="aurow"><span><b>' + esc(a.nama) + '</b>' + (a.peran === 'Admin' ? '' : ' <span class="meta">super admin</span>') + '</span>' +
      '<input type="text" inputmode="decimal" data-id="' + a.id + '" data-nama="' + esc(a.nama) + '" value="' + (/arinta/i.test(a.nama) ? '0,5' : '1') + '" aria-label="Porsi ' + esc(a.nama) + '">' +
      '<span class="meta" data-hasil="' + a.id + '"></span></div>').join('');
    err('auto-err'); infoAuto(); modal('m-auto', true);
  });
  $('f-auto').addEventListener('input', infoAuto);
  $('f-auto').addEventListener('change', infoAuto);
  $('f-auto').addEventListener('submit', async e => {
    e.preventDefault(); err('auto-err');
    const p = rencanaAuto();
    if (!p.porsi.length) { err('auto-err', 'Isi porsi minimal satu admin.'); return; }
    if (!p.pairs.length) { err('auto-err', 'Tidak ada kontak yang perlu dibagi.'); return; }
    $('b-auto-ok').disabled = true;
    try {
      await api('admin.assign', { kode: S.kode, pairs: p.pairs });
      modal('m-auto', false);
      toast('Tersimpan: ' + p.porsi.map(a => a.nama + ' ' + p.beban[a.id].k + ' kontak').join(', '));
      await reload(true);
    } catch (ex) { err('auto-err', ex.message); }
    finally { $('b-auto-ok').disabled = false; }
  });

  /* ---------- ambil alih bagian admin lain ---------- */
  async function ambilAlih(r) {
    const n = r.wa ? S.rows.filter(x => x.wa && x.wa === r.wa).length : 1;
    if (!window.confirm('Ambil alih ' + r.usaha + ' dari ' + (r.pj || 'admin lain') + '?' + (n > 1 ? '\n\n' + n + ' badan usaha dengan nomor WA yang sama ikut pindah.' : '') +
      '\n\nSetelah ini, badan usaha tersebut menjadi bagian Anda dan ' + (r.pj || 'admin lain') + ' tidak bisa lagi mengirim WA atau meninjaunya.')) return;
    try {
      await api('admin.ambil', { kode: S.kode, id: r.id });
      toast('Sekarang menjadi bagian Anda');
      await reload(true);
    } catch (ex) { toast(ex.message); }
  }

  /* ---------- sesi: tetap masuk 1 hari ---------- */
  const SATU_HARI = 24 * 60 * 60 * 1000;
  function simpanSesi(kode) {
    try { localStorage.setItem('adm_sesi', JSON.stringify({ kode: kode, exp: Date.now() + SATU_HARI })); } catch (e) {}
    try { sessionStorage.setItem('adm', kode); } catch (e) {}
  }
  function hapusSesi() {
    try { localStorage.removeItem('adm_sesi'); } catch (e) {}
    try { sessionStorage.removeItem('adm'); } catch (e) {}
  }

  /* ---------- masukan pengurus ---------- */
  S.masukan = [];
  const fmtNo = v => v ? fmtHp(String(v).replace(/^0/, '62')) : '';
  async function muatMasukan() {
    try { S.masukan = (await api('admin.masukan', { kode: S.kode })).rows; } catch (e) { return; }
    const n = S.masukan.filter(m => m.status === 'Baru').length;
    $('masuk-n').textContent = n; show('masuk-n', n > 0);
    renderMasukan();
  }
  function renderMasukan() {
    const f = $('m-filter').value;
    const list = S.masukan.filter(m => !f || m.status === f);
    const baris = (key, label, isi, kini) => isi ? '<label class="chk" style="font-weight:500"><input type="checkbox" data-k="' + key + '" checked> <span>' +
      label + ': <b>' + esc(isi) + '</b> <span class="meta">(sekarang: ' + (kini ? esc(kini) : '<i>kosong</i>') + ')</span></span></label>' : '';
    $('masuk-list').innerHTML = list.map(m => {
      const k = m.kini || {};
      const isi = m.status === 'Baru'
        ? baris('nama', 'Nama <i>owner</i>', m.nama, k.nama) + baris('telp', 'Telepon', m.telp, k.telp) + baris('email', '<i>Email</i>', m.email, k.email)
        : [m.nama ? 'Nama <i>owner</i>: <b>' + esc(m.nama) + '</b>' : '', m.telp ? 'Telepon: <b>' + esc(m.telp) + '</b>' : '', m.email ? '<i>Email</i>: <b>' + esc(m.email) + '</b>' : ''].filter(Boolean).join(' · ');
      return '<div class="row" data-no="' + m.no + '"><div><h3>' + esc(m.usaha) + ' <span class="badge ' + (m.status === 'Baru' ? 'b-koreksi' : m.status === 'Dipakai' ? 'b-setuju' : 'b-tolak') + '">' +
        (m.status === 'Baru' ? 'Menunggu' : m.status) + '</span></h3>' +
        '<div class="meta">' + esc([m.bidang, ketuaDari(m.bidang).ketua ? 'Ketua bidang: ' + ketuaDari(m.bidang).ketua : ''].filter(Boolean).join(' · ')) + '</div>' +
        '<div class="meta">Diisi oleh <b>' + esc(m.pengirim) + '</b> · ' + esc(m.waktu) + (m.diproses ? ' · diproses ' + esc(m.diproses) + ' oleh ' + esc(m.diprosesOleh) : '') + '</div>' +
        '<div style="margin-top:6px">' + isi + '</div></div>' +
        (m.status === 'Baru' ? '<div class="btns"><button class="btn btn-sm btn-primary" data-m="pakai">Pakai yang dicentang</button><button class="btn btn-sm btn-ghost" data-m="abaikan">Abaikan</button></div>' : '') +
        '</div>';
    }).join('') || '<div class="card" style="text-align:center;color:var(--muted)">Belum ada masukan' + (f === 'Baru' ? ' yang menunggu' : '') + '.</div>';
  }
  $('m-filter').addEventListener('change', renderMasukan);
  $('b-masuk-muat').addEventListener('click', muatMasukan);
  $('masuk-list').addEventListener('click', async e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const row = b.closest('[data-no]'); const no = Number(row.dataset.no);
    const kolom = [...row.querySelectorAll('input[data-k]:checked')].map(x => x.dataset.k);
    if (b.dataset.m === 'pakai' && !kolom.length) { toast('Centang minimal satu kolom yang dipakai.'); return; }
    b.disabled = true;
    try {
      await api('admin.masukanProses', { kode: S.kode, no: no, aksi: b.dataset.m, kolom: kolom });
      toast(b.dataset.m === 'pakai' ? 'Dipakai: data & sheet sudah diperbarui' : 'Masukan diabaikan');
      await muatMasukan(); await reload(true);
    } catch (ex) { toast(ex.message); b.disabled = false; }
  });
  // link & pesan untuk grup pengurus (super admin)
  let kunciPengurus = '';
  const urlPengurus = () => location.origin + '/isi?k=' + kunciPengurus;
  async function muatLink(baru) {
    try { kunciPengurus = (await api('admin.linkPengurus', { kode: S.kode, baru: !!baru })).kunci; $('link-url').value = urlPengurus(); }
    catch (e) { toast(e.message); }
  }
  async function pesanGrup() {
    const rows = (await api('pengurus.list', { k: kunciPengurus })).rows;
    const semua = S.rows || [];
    const per = KETUA_BIDANG.concat([{ bidang: 'Belum ada bidangnya di SK', ketua: '' }])
      .map(k => [k, rows.filter(r => ketuaDari(r.bidang).bidang === k.bidang).length, semua.filter(r => ketuaDari(r.bidang).bidang === k.bidang).length]).filter(x => x[1]);
    const jam = new Date().getHours();
    const salam = jam < 11 ? 'pagi' : jam < 15 ? 'siang' : jam < 18 ? 'sore' : 'malam';
    return ['Kepada Yth. Bapak/Ibu Pengurus *HISWANA MIGAS DPC SURABAYA*,', '',
      "_Assalamu'alaikum Warahmatullahi Wabarakatuh._", 'Selamat ' + salam + ' Bapak/Ibu,', '',
      'Dalam rangka verifikasi data anggota untuk program Hai Hiswana DPP, masih terdapat data anggota yang kosong (nama _owner_, nomor telepon, atau _email_) dan perlu dilengkapi, dengan rincian per bidang sebagai berikut:', '',
      per.map(([k, n, t]) => '• *' + k.bidang + '*' + (k.ketua ? ' (Ketua: ' + k.ketua + ')' : '') + ': ' + n + (t ? ' dari ' + t : '') + ' badan usaha').join('\n'), '',
      'Mohon bantuan Bapak/Ibu untuk melengkapinya melalui link berikut. Cukup pilih badan usaha yang diketahui, lalu isi data yang tersedia (boleh sebagian):', urlPengurus(), '',
      'Terima kasih atas perhatian dan bantuannya.', "_Wassalamu'alaikum Warahmatullahi Wabarakatuh._"].join('\n');
  }
  async function salinTeks(txt) { try { await navigator.clipboard.writeText(txt); toast('Disalin'); } catch (e) { window.prompt('Salin teks ini:', txt); } }
  $('b-link-salin').addEventListener('click', () => salinTeks(urlPengurus()));
  $('b-link-pesan').addEventListener('click', async () => { try { salinTeks(await pesanGrup()); } catch (e) { toast(e.message); } });
  $('b-link-baru').addEventListener('click', async () => {
    if (!window.confirm('Buat link baru? Link lama yang sudah dibagikan tidak bisa dipakai lagi.')) return;
    await muatLink(true); toast('Link baru dibuat');
  });

  /* ---------- tab ---------- */
  document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === t));
    ['t-data', 't-rekap', 't-kelola', 't-masuk'].forEach(id => show(id, id === t.dataset.tab));
    if (t.dataset.tab === 't-kelola') muatAdmin();
    if (t.dataset.tab === 't-masuk') { muatMasukan(); if (sup()) muatLink(); }
  }));

  /* ---------- ringkasan ---------- */
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function sel(v, isPct) { return isPct ? '<td class="pct"><span class="bar" style="width:' + Math.round(v * 0.5) + 'px"></span>' + v + '%</td>' : '<td>' + (v || 0) + '</td>'; }
  function renderRingkasan() {
    const g = S.ringkasan; if (!g) return;
    const st = g.status || {};
    const jawab = DIJAWAB.reduce((t, k) => t + (st[k] || 0), 0);
    const kirim = g.total - (st['Belum dikirim'] || 0);
    $('pg-ok').style.width = pct(jawab, g.total) + '%';
    $('pg-sent').style.width = (pct(kirim, g.total) - pct(jawab, g.total)) + '%';
    $('pg-text').innerHTML = '<b>' + jawab + ' dari ' + g.total + '</b> badan usaha sudah merespons (' + pct(jawab, g.total) + '%). ' +
      kirim + ' sudah dikirimi WA (' + pct(kirim, g.total) + '%). ' +
      '<span style="color:var(--green)">■</span> merespons · <span style="color:#9DB4F0">■</span> dikirim, belum merespons';
    const kotak = [
      ['Total badan usaha', g.total], ['Belum dipegang admin', g.belumDibagi], ['Nomor WA kosong', g.nomorKosong],
      ['Belum dikirim', st['Belum dikirim'] || 0], ['Terkirim', st['Terkirim'] || 0],
      ['Dikonfirmasi benar', (st['Dikonfirmasi'] || 0)], ['Koreksi menunggu', st['Ada koreksi'] || 0], ['Koreksi disetujui', st['Disetujui'] || 0]
    ];
    $('pg-stats').innerHTML = kotak.map(([l, n]) => '<div class="stat" style="cursor:default"><b>' + n + '</b><span>' + l + '</span></div>').join('');

    $('t-bidang').innerHTML = '<thead><tr><th>Bidang</th><th>Total</th><th>Dikirim</th><th>Merespons</th><th>Benar</th><th>Koreksi menunggu</th><th>% respons</th></tr></thead><tbody>' +
      g.bidang.map(b => '<tr><td><b>' + esc(b.bidang) + '</b></td>' + sel(b.total) + sel(b.terkirim) + sel(b.dijawab) + sel(b.benar) + sel(b.koreksi) + sel(pct(b.dijawab, b.total), true) + '</tr>').join('') + '</tbody>';

    $('t-kota').innerHTML = '<thead><tr><th>Kota/kabupaten</th><th>Total</th><th>Dikirim</th><th>Merespons</th><th>Benar</th><th>Koreksi menunggu</th><th>% respons</th></tr></thead><tbody>' +
      (g.kota || []).map(b => '<tr><td><b>' + esc(b.nama) + '</b></td>' + sel(b.total) + sel(b.terkirim) + sel(b.dijawab) + sel(b.benar) + sel(b.koreksi) + sel(pct(b.dijawab, b.total), true) + '</tr>').join('') + '</tbody>';
    const R = S.rekap;
    const kol = [['dataDipegang', 'Data dipegang'], ['belumDikirim', 'Belum dikirim'], ['kirim', 'WA dikirim'], ['kirimHariIni', 'Hari ini'],
      ['pengingat', 'Pengingat / ulang'], ['terkirim', 'Terkirim'], ['benar', 'Konfirmasi benar'],
      ['koreksi', 'Koreksi menunggu'], ['disetujui', 'Koreksi disetujui'], ['dijawab', 'Total respons'], ['__pct', '% respons'], ['diproses', 'Koreksi ditinjau']];
    const tot = R.reduce((t, x) => { kol.forEach(([k]) => { if (k !== '__pct') t[k] = (t[k] || 0) + (x[k] || 0); }); return t; }, {});
    const baris = (nama, x, cls) => '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + nama + '</td>' +
      kol.map(([k]) => k === '__pct' ? sel(pct(x.dijawab, x.dataDipegang), true) : sel(x[k])).join('') + '</tr>';
    $('rekap').innerHTML = '<thead><tr><th>Admin</th>' + kol.map(k => '<th>' + k[1] + '</th>').join('') + '</tr></thead><tbody>' +
      R.map(x => baris('<b>' + esc(x.nama) + '</b>' + (S.me && x.nama === S.me.nama ? ' <span class="pj">Anda</span>' : ''), x)).join('') +
      baris('Total', tot, 'total') + '</tbody>';
  }

  /* ---------- kelola admin ---------- */
  async function muatAdmin() {
    if (!sup()) return;
    try { const r = await api('admin.admins', { kode: S.kode }); S.admins = r.admins; renderAdmins(); }
    catch (e) { toast(e.message); }
  }
  function renderAdmins() {
    const isSup = a => a.peran === 'Super admin' || a.peran === 'Admin utama';
    $('admins').innerHTML = S.admins.map(a => '<div class="row' + (a.aktif ? '' : ' off') + '" data-aid="' + a.id + '">' +
      '<div><h3>' + esc(a.nama) + '<span class="badge ' + (isSup(a) ? 'b-buka' : 'b-kirim') + '">' + esc(isSup(a) ? 'Super admin' : 'Admin') + '</span>' +
      (a.aktif ? '' : '<span class="badge b-tolak">Nonaktif</span>') + (a.id === S.me.id ? '<span class="pj">Anda</span>' : '') + '</h3>' +
      '<div class="meta">' + esc([a.wa ? fmtHp(a.wa) : 'Tanpa nomor WA', a.loginTerakhir ? 'Terakhir masuk ' + a.loginTerakhir : 'Belum pernah masuk'].join(' · ')) + '</div></div>' +
      '<div class="btns"><button class="btn btn-sm btn-ghost" data-k="reset">Buat & kirim kode baru</button>' +
      (a.id === S.me.id ? '' : '<button class="btn btn-sm ' + (a.aktif ? 'btn-danger' : 'btn-ghost') + '" data-k="aktif">' + (a.aktif ? 'Nonaktifkan' : 'Aktifkan lagi') + '</button>') +
      '</div></div>').join('');
  }
  $('admins').addEventListener('click', async e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    const a = S.admins.find(x => x.id === Number(b.closest('[data-aid]').dataset.aid));
    if (b.dataset.k === 'reset') {
      if (!confirm('Buat kode baru untuk ' + a.nama + '? Kode lamanya langsung tidak berlaku.')) return;
      try {
        const r = await api('admin.resetCode', { kode: S.kode, id: a.id }); S.admins = r.admins; renderAdmins();
        if (a.id === S.me.id) { S.kode = r.kode; simpanSesi(r.kode); }
        tampilKode(r.admin, r.kode);
      } catch (ex) { toast(ex.message); }
    } else {
      if (a.aktif && !confirm('Nonaktifkan ' + a.nama + '? Ia tidak bisa masuk lagi sampai diaktifkan. Datanya tetap tersimpan dan bisa dibagikan ke admin lain.')) return;
      try { const r = await api('admin.setActive', { kode: S.kode, id: a.id, aktif: !a.aktif }); S.admins = r.admins; renderAdmins(); reload(true); }
      catch (ex) { toast(ex.message); }
    }
  });
  $('f-add').addEventListener('submit', async e => {
    e.preventDefault(); err('add-err'); $('b-add').disabled = true;
    try {
      const r = await api('admin.addAdmin', { kode: S.kode, nama: $('a-nama').value.trim(), wa: $('a-wa').value.trim(), peran: $('a-peran').value });
      S.admins = r.admins; renderAdmins(); $('f-add').reset(); tampilKode(r.admin, r.kode); reload(true);
    } catch (ex) { err('add-err', ex.message); }
    finally { $('b-add').disabled = false; }
  });
  let kodeCur = null;
  function pesanAkses() {
    return 'Halo ' + kodeCur.admin.nama + ',\n\nBerikut akses admin *Verifikasi Data Anggota HISWANA MIGAS DPC SURABAYA*:\n' +
      siteBase() + '/admin\n\nKode akses: *' + kodeCur.kode + '*\n\nKode ini khusus untuk Anda. Mohon tidak dibagikan ke orang lain.';
  }
  function tampilKode(admin, kode) {
    kodeCur = { admin: admin, kode: kode };
    $('k-nama').textContent = admin.nama; $('k-kode').textContent = kode; $('k-wa').value = lokal(admin.wa);
    modal('m-kode', true);
  }
  $('b-kwa').addEventListener('click', () => {
    const d = $('k-wa').value.replace(/\D/g, '');
    const wa = d.indexOf('62') === 0 ? d : d[0] === '0' ? '62' + d.slice(1) : d[0] === '8' ? '62' + d : '';
    if (!/^628\d{7,11}$/.test(wa)) { toast('Isi nomor WhatsApp admin dulu.'); return; }
    window.open('https://wa.me/' + wa + '?text=' + encodeURIComponent(pesanAkses()), '_blank', 'noopener');
  });
  $('b-ksalin').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(pesanAkses()); toast('Pesan disalin'); } catch (e) { window.prompt('Salin pesan ini:', pesanAkses()); }
  });

  /* ---------- mulai ---------- */
  let saved = null;
  try {
    const x = JSON.parse(localStorage.getItem('adm_sesi') || 'null');
    if (x && x.kode && x.exp > Date.now()) saved = x.kode; else localStorage.removeItem('adm_sesi');
  } catch (e) {}
  try { if (!saved) saved = sessionStorage.getItem('adm'); } catch (e) {}
  show('app-loading', false);
  if (saved) login(saved, true); else $('l-kode').focus();
})();
