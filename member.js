(function () {
  const token = new URLSearchParams(location.search).get('t') || '';
  let grup = [];      // semua badan usaha yang terdaftar dengan nomor WA ini
  let data = null;    // badan usaha yang sedang dicek
  const views = ['v-notoken', 'v-gagal', 'v-list', 'v-data', 'v-edit', 'v-done'];

  function view(id) {
    views.forEach(v => show(v, v === id));
    window.scrollTo(0, 0);
  }
  function loading(on) { show('loading', on); }
  function err(id, msg) { const el = $(id); el.textContent = msg || ''; show(el, !!msg); }

  const FIELDS = [
    ['usaha', 'Nama badan usaha'],
    ['nama', 'Nama pemilik (<i>owner</i>) sesuai akta perubahan terbaru'],
    ['alamat', 'Alamat usaha'],
    ['telp', 'No. telepon / WhatsApp'],
    ['email', 'Alamat <i>email</i>']
  ];
  const sudah = d => ['Dikonfirmasi', 'Disetujui', 'Ada koreksi'].indexOf(d.status) >= 0;
  const labelStatus = d => d.status === 'Dikonfirmasi' || d.status === 'Disetujui' ? ['✓ Sudah dikonfirmasi', 'b-benar']
    : d.status === 'Ada koreksi' ? ['Perbaikan terkirim', 'b-koreksi']
    : d.status === 'Ditolak' ? ['Perlu dicek ulang', 'b-tolak'] : ['Belum dicek', 'b-belum'];
  const banyak = () => grup.length > 1;
  const EMAIL_OK = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());
  // email default SPBU (spbu+nomor@...) bukan email aktif: wajib diganti
  const EMAIL_DEFAULT = v => /^spbu[\s._-]?\d{4,9}@/i.test(String(v || '').trim());
  // data lengkap & valid: 5 kolom terisi, telepon min. 9 digit, email berformat benar
  function kurangData(d) {
    const k = [];
    if (!String(d.usaha || '').trim()) k.push('nama badan usaha');
    if (!String(d.nama || '').trim()) k.push('nama pemilik');
    if (!String(d.alamat || '').trim()) k.push('alamat usaha');
    if (String(d.telp || '').replace(/\D/g, '').length < 9) k.push('nomor telepon');
    if (!EMAIL_OK(d.email)) k.push('alamat email');
    else if (EMAIL_DEFAULT(d.email)) k.push('alamat email (masih email default SPBU, ganti dengan email aktif)');
    return k;
  }

  function bersihkan(d) { if (d) { d.usaha = tanpaPecahan(d.usaha); if (d.baru && d.baru.usaha) d.baru.usaha = tanpaPecahan(d.baru.usaha); } return d; }
  function terima(r) {
    bersihkan(r.data); (r.grup || []).forEach(bersihkan);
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
      const salah = v && k === 'email' && !EMAIL_OK(v);
      const def = v && k === 'email' && !salah && EMAIL_DEFAULT(v);
      return '<div class="f"><dt>' + label + '</dt>' +
        (!v ? '<dd class="empty">Belum diisi — wajib dilengkapi</dd>' : salah ? '<dd class="empty">' + esc(v) + ' (format belum benar)</dd>'
          : def ? '<dd class="empty">' + esc(v) + ' (<i>email</i> <i>default</i> SPBU — mohon ganti dengan <i>email</i> aktif)</dd>' : '<dd>' + esc(v) + '</dd>') + '</div>';
    }).join('');
    const kur = kurangData(data);
    $('b-benar').disabled = kur.length > 0;
    $('b-perbaiki').textContent = kur.length ? 'Lengkapi / perbaiki data' : 'Ada yang perlu diperbaiki';
    $('d-kurang').innerHTML = kur.length ? '<b>Data belum lengkap atau belum valid:</b> ' + esc(kur.join(', ')).replace('email', '<i>email</i>') +
      '. Tombol <b>Data sudah benar</b> baru bisa ditekan setelah semua data terisi. Tekan <b>Lengkapi / perbaiki data</b>.' : '';
    show('d-kurang', kur.length > 0);
    const st = $('d-status');
    st.className = 'alert';
    if (data.status === 'Dikonfirmasi' || data.status === 'Disetujui') {
      st.classList.add('alert-ok');
      st.textContent = 'Data ini sudah dikonfirmasi' + (data.dijawab ? ' pada ' + data.dijawab : '') + '. Anda masih bisa memperbaikinya jika ada perubahan.';
    } else if (data.status === 'Ada koreksi' && (data.tidakAktif || data.gantiPemilik)) {
      st.classList.add('alert-info');
      st.textContent = 'Laporan Anda sudah terkirim dan sedang diperiksa admin: ' + [data.tidakAktif ? 'badan usaha sudah tidak aktif' : '',
        data.gantiPemilik ? 'ganti kepemilikan (owner baru: ' + (data.ownerBaru || '-') + ')' : ''].filter(Boolean).join(' dan ') + '.';
    } else if (data.status === 'Ada koreksi') {
      st.classList.add('alert-info');
      st.textContent = 'Perbaikan Anda sudah terkirim dan sedang diperiksa admin. Yang tampil di bawah adalah data hasil perbaikan Anda.';
    } else if (data.status === 'Ditolak') {
      st.classList.add('alert-info');
      st.textContent = 'Perbaikan sebelumnya belum dapat diterima admin. Mohon cek kembali dan kirim ulang bila perlu.';
    } else {
      st.classList.add('hidden');
    }
    $('c-tidakaktif').checked = !!data.tidakAktif; $('c-ganti').checked = !!data.gantiPemilik;
    $('o-nama').value = data.ownerBaru || ''; $('o-telp').value = data.telpOwnerBaru || ''; $('o-catatan').value = '';
    modeLapor();
    err('data-err');
    view('v-data');
  }
  // mode laporan: bila salah satu dicentang, tombol konfirmasi diganti "Kirim laporan"
  // laporan juga baru bisa dikirim bila data badan usaha lengkap & valid dan semua isian laporan terisi
  function kurangLapor() {
    const ganti = $('c-ganti').checked, src = data.baru || data;
    const k = kurangData(Object.assign({}, src, ganti && $('o-nama').value.trim() ? { nama: $('o-nama').value.trim() } : {}));
    if (ganti && !$('o-nama').value.trim()) k.push('nama owner baru');
    if (ganti && $('o-telp').value.replace(/\D/g, '').length < 9) k.push('nomor telepon owner baru');
    if (!$('o-catatan').value.trim()) k.push('keterangan untuk admin');
    return k;
  }
  function modeLapor() {
    const on = $('c-tidakaktif').checked || $('c-ganti').checked;
    show('ganti-box', $('c-ganti').checked);
    show('lapor-ket-box', on);
    show('aksi-data', !on); show('aksi-lapor', on);
    if (on) {
      const k = kurangLapor(), dataKurang = kurangData(data.baru || data).filter(x => !($('c-ganti').checked && x === 'nama pemilik')).length > 0;
      $('b-lapor').disabled = k.length > 0;
      show('b-lengkapi2', dataKurang);
      $('d-kurang').innerHTML = k.length ? '<b>Belum bisa dikirim, masih kosong / belum valid:</b> ' + esc(k.join(', ')).replace('email', '<i>email</i>').replace(/owner/g, '<i>owner</i>') +
        '.' + (dataKurang ? ' Lengkapi data badan usaha dulu lewat <b>Lengkapi / perbaiki data</b>.' : '') : '';
      show('d-kurang', k.length > 0);
    } else {
      const kur = kurangData(data);
      $('d-kurang').innerHTML = kur.length ? '<b>Data belum lengkap atau belum valid:</b> ' + esc(kur.join(', ')).replace('email', '<i>email</i>') +
        '. Tombol <b>Data sudah benar</b> baru bisa ditekan setelah semua data terisi. Tekan <b>Lengkapi / perbaiki data</b>.' : '';
      show('d-kurang', kur.length > 0);
    }
  }
  ['o-nama', 'o-telp', 'o-catatan'].forEach(id => $(id).addEventListener('input', modeLapor));
  $('b-lengkapi2').addEventListener('click', () => $('b-perbaiki').click());
  $('c-tidakaktif').addEventListener('change', modeLapor);
  $('c-ganti').addEventListener('change', modeLapor);
  $('b-lapor').addEventListener('click', async () => {
    err('data-err');
    const ganti = $('c-ganti').checked, nama = $('o-nama').value.trim(), telp = $('o-telp').value.trim();
    if (ganti && !nama) { err('data-err', 'Nama owner baru wajib diisi.'); return; }
    if (ganti && telp.replace(/\D/g, '').length < 9) { err('data-err', 'Nomor telepon owner baru belum benar. Contoh: 0812 3456 7890.'); return; }
    const k = kurangLapor();
    if (k.length) { modeLapor(); return; }
    $('b-lapor').disabled = true;
    try {
      terima(await api('member.report', { t: token, id: data.id, tidakAktif: $('c-tidakaktif').checked, gantiPemilik: ganti,
        ownerNama: nama, ownerTelp: telp, catatan: $('o-catatan').value.trim() }));
      selesai('Terima kasih, laporan sudah terkirim', 'Laporan untuk ' + (data.usaha || 'badan usaha ini') + ' akan diperiksa admin HISWANA MIGAS DPC Surabaya.');
    } catch (e) { err('data-err', e.message); }
    finally { $('b-lapor').disabled = kurangLapor().length > 0; }
  });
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

  /* ---------- buka langsung dari link ---------- */
  async function open() {
    view(null);
    loading(true);
    try {
      const r = await api('member.open', { t: token });
      bersihkan(r.data); (r.grup || []).forEach(bersihkan);
      grup = r.grup && r.grup.length ? r.grup : [r.data];
      data = r.data;
      if (banyak()) renderList(); else renderData();
    } catch (e) {
      $('gagal-p').textContent = e.message;
      view('v-gagal');
    } finally {
      loading(false);
    }
  }
  $('b-ulang').addEventListener('click', open);

  $('b-benar').addEventListener('click', async () => {
    err('data-err');
    if (kurangData(data).length) { renderData(); return; }
    $('b-benar').disabled = $('b-perbaiki').disabled = true;
    try {
      terima(await api('member.confirm', { t: token, id: data.id }));
      selesai('Terima kasih, data sudah dikonfirmasi', 'Konfirmasi untuk ' + (data.usaha || 'badan usaha ini') + ' sudah kami terima.');
    } catch (e) {
      err('data-err', e.message);
    } finally {
      $('b-perbaiki').disabled = false;
      $('b-benar').disabled = kurangData(data).length > 0;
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
    const kur = kurangData(d);
    if (!d.catatan) kur.push('catatan untuk admin');
    if (kur.length) { err('edit-err', 'Semua kolom wajib diisi dengan benar. Belum lengkap / belum valid: ' + kur.join(', ') + '.'); return; }
    err('edit-err');
    $('b-kirim').disabled = true;
    try {
      terima(await api('member.correct', { t: token, id: data.id, data: d }));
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
  open();
})();
