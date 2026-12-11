(function () {
  const token = new URLSearchParams(location.search).get('t') || '';
  let pin4 = '';
  let grup = [];      // semua badan usaha yang terdaftar dengan nomor WA ini
  let data = null;    // badan usaha yang sedang dicek
  const views = ['v-notoken', 'v-pin', 'v-list', 'v-data', 'v-edit', 'v-done'];

  function view(id) {
    views.forEach(v => show(v, v === id));
    window.scrollTo(0, 0);
  }
  function loading(on) { show('loading', on); }
  function err(id, msg) { const el = $(id); el.textContent = msg || ''; show(el, !!msg); }

  const FIELDS = [
    ['usaha', 'Nama badan usaha'],
    ['nama', 'Nama anggota (pemilik / penanggung jawab)'],
    ['alamat', 'Alamat usaha'],
    ['telp', 'No. telepon / WhatsApp'],
    ['email', 'Alamat <i>email</i>']
  ];
  const sudah = d => ['Dikonfirmasi', 'Disetujui', 'Ada koreksi'].indexOf(d.status) >= 0;
  const labelStatus = d => d.status === 'Dikonfirmasi' || d.status === 'Disetujui' ? ['✓ Sudah dikonfirmasi', 'b-benar']
    : d.status === 'Ada koreksi' ? ['Perbaikan terkirim', 'b-koreksi']
    : d.status === 'Ditolak' ? ['Perlu dicek ulang', 'b-tolak'] : ['Belum dicek', 'b-belum'];
  const banyak = () => grup.length > 1;

  function terima(r) {
    if (r.grup && r.grup.length) grup = r.grup;
    if (r.data) {
      data = r.data;
      const k = grup.findIndex(g => g.id === data.id);
      if (k >= 0) grup[k] = data;
    }
  }

  /* ---------- daftar badan usaha ---------- */
  function renderList() {
    const n = grup.filter(sudah).length;
    $('l-judul').textContent = 'Nomor Anda terdaftar untuk ' + grup.length + ' badan usaha';
    $('l-prog').textContent = n === grup.length ? 'Semua badan usaha sudah dicek. Terima kasih!' : n + ' dari ' + grup.length + ' sudah dicek.';
    $('l-prog').className = 'alert ' + (n === grup.length ? 'alert-ok' : 'alert-info');
    $('l-items').innerHTML = grup.map(g => {
      const [lab, cls] = labelStatus(g);
      return '<button type="button" class="usaha" data-id="' + g.id + '"><span class="txt"><b>' + esc(g.usaha) + '</b>' +
        '<span class="meta">' + esc([g.bidang, g.kota, g.spbu ? 'No. SPBU ' + g.spbu : ''].filter(Boolean).join(' · ')) + '</span>' +
        '<span class="badge ' + cls + '">' + lab + '</span></span>' +
        '<span class="go">' + (sudah(g) ? 'Lihat' : 'Cek data') + ' ›</span></button>';
    }).join('');
    view('v-list');
  }
  $('l-items').addEventListener('click', e => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    data = grup.find(g => g.id === Number(b.dataset.id));
    renderData();
  });

  /* ---------- data satu badan usaha ---------- */
  function renderData() {
    show('b-kembali', banyak());
    $('d-usaha-h').textContent = data.usaha || 'Data badan usaha';
    $('d-bidang').textContent = [data.bidang, data.kota, data.spbu ? 'No. SPBU ' + data.spbu : ''].filter(Boolean).join(' · ');
    const src = data.baru || data;
    $('d-fields').innerHTML = FIELDS.map(([k, label]) => {
      const v = src[k];
      return '<div class="f"><dt>' + label + '</dt>' +
        (v ? '<dd>' + esc(v) + '</dd>' : '<dd class="empty">Belum diisi</dd>') + '</div>';
    }).join('');
    const st = $('d-status');
    st.className = 'alert';
    if (data.status === 'Dikonfirmasi' || data.status === 'Disetujui') {
      st.classList.add('alert-ok');
      st.textContent = 'Data ini sudah dikonfirmasi' + (data.dijawab ? ' pada ' + data.dijawab : '') + '. Anda masih bisa memperbaikinya jika ada perubahan.';
    } else if (data.status === 'Ada koreksi') {
      st.classList.add('alert-info');
      st.textContent = 'Perbaikan Anda sudah terkirim dan sedang diperiksa admin. Yang tampil di bawah adalah data hasil perbaikan Anda.';
    } else if (data.status === 'Ditolak') {
      st.classList.add('alert-info');
      st.textContent = 'Perbaikan sebelumnya belum dapat diterima admin. Mohon cek kembali dan kirim ulang bila perlu.';
    } else {
      st.classList.add('hidden');
    }
    err('data-err');
    view('v-data');
  }
  $('b-kembali').addEventListener('click', renderList);

  function selesai(judul, isi) {
    $('done-h').textContent = judul;
    const sisa = grup.filter(g => !sudah(g));
    $('done-p').textContent = isi + (banyak() ? (sisa.length ? ' Masih ada ' + sisa.length + ' badan usaha lain yang perlu dicek.' : ' Semua badan usaha Anda sudah dicek.') : '');
    show('b-lanjut', banyak() && sisa.length > 0);
    $('b-lihat').textContent = banyak() ? 'Lihat daftar badan usaha' : 'Lihat data saya lagi';
    view('v-done');
  }
  $('b-lanjut').addEventListener('click', () => { data = grup.find(g => !sudah(g)); if (data) renderData(); else renderList(); });
  $('b-lihat').addEventListener('click', () => banyak() ? renderList() : renderData());

  /* ---------- buka dengan 4 digit ---------- */
  async function open() {
    err('pin-err');
    loading(true);
    $('b-pin').disabled = true;
    try {
      const r = await api('member.open', { t: token, pin4: pin4 });
      grup = r.grup && r.grup.length ? r.grup : [r.data];
      data = r.data;
      try { sessionStorage.setItem('pin_' + token, pin4); } catch (e) {}
      if (banyak()) renderList(); else renderData();
    } catch (e) {
      try { sessionStorage.removeItem('pin_' + token); } catch (x) {}
      view('v-pin');
      err('pin-err', e.message);
    } finally {
      loading(false);
      $('b-pin').disabled = false;
    }
  }

  $('f-pin').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('pin').value.replace(/\D/g, '');
    if (v.length !== 4) { err('pin-err', 'Masukkan tepat 4 angka.'); return; }
    pin4 = v;
    open();
  });
  $('pin').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });

  $('b-benar').addEventListener('click', async () => {
    err('data-err');
    $('b-benar').disabled = $('b-perbaiki').disabled = true;
    try {
      terima(await api('member.confirm', { t: token, pin4: pin4, id: data.id }));
      selesai('Terima kasih, data sudah dikonfirmasi', 'Konfirmasi untuk ' + (data.usaha || 'badan usaha ini') + ' sudah kami terima.');
    } catch (e) {
      err('data-err', e.message);
    } finally {
      $('b-benar').disabled = $('b-perbaiki').disabled = false;
    }
  });

  $('b-perbaiki').addEventListener('click', () => {
    const src = data.baru || data;
    $('e-usaha').value = src.usaha || '';
    $('e-nama').value = src.nama || '';
    $('e-alamat').value = src.alamat || '';
    $('e-telp').value = src.telp || '';
    $('e-email').value = src.email || '';
    $('e-catatan').value = (data.baru && data.baru.catatan) || '';
    err('edit-err');
    view('v-edit');
  });
  $('b-batal').addEventListener('click', renderData);

  $('f-edit').addEventListener('submit', async e => {
    e.preventDefault();
    const d = {
      usaha: $('e-usaha').value.trim(), nama: $('e-nama').value.trim(), alamat: $('e-alamat').value.trim(),
      telp: $('e-telp').value.trim(), email: $('e-email').value.trim(), catatan: $('e-catatan').value.trim()
    };
    if (!d.usaha || !d.nama || !d.alamat || !d.telp) { err('edit-err', 'Nama badan usaha, nama anggota, alamat, dan nomor telepon wajib diisi.'); return; }
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) { err('edit-err', 'Alamat email belum benar.'); return; }
    err('edit-err');
    $('b-kirim').disabled = true;
    try {
      terima(await api('member.correct', { t: token, pin4: pin4, id: data.id, data: d }));
      if (data.status === 'Dikonfirmasi') selesai('Terima kasih, data sudah dikonfirmasi', 'Tidak ada perubahan, jadi data ' + data.usaha + ' kami catat sudah benar.');
      else selesai('Terima kasih, perbaikan sudah terkirim', 'Admin HISWANA MIGAS DPC Surabaya akan memeriksa perbaikan untuk ' + data.usaha + ' sebelum data diperbarui.');
    } catch (ex) {
      err('edit-err', ex.message);
    } finally {
      $('b-kirim').disabled = false;
    }
  });

  // mulai
  if (!token) { view('v-notoken'); return; }
  let saved = '';
  try { saved = sessionStorage.getItem('pin_' + token) || ''; } catch (e) {}
  if (saved) { pin4 = saved; view(null); open(); } else { view('v-pin'); $('pin').focus(); }
})();
