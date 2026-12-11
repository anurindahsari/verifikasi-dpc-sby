(function () {
  const token = new URLSearchParams(location.search).get('t') || '';
  let pin4 = '';
  let data = null;
  const views = ['v-notoken', 'v-pin', 'v-data', 'v-edit', 'v-done'];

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

  function renderData() {
    $('d-usaha-h').textContent = data.usaha || 'Data badan usaha';
    $('d-bidang').textContent = [data.bidang, data.spbu ? 'No. SPBU ' + data.spbu : ''].filter(Boolean).join(' · ');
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
    view('v-data');
  }

  async function open() {
    err('pin-err');
    loading(true);
    $('b-pin').disabled = true;
    try {
      const r = await api('member.open', { t: token, pin4: pin4 });
      data = r.data;
      try { sessionStorage.setItem('pin_' + token, pin4); } catch (e) {}
      renderData();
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
      const r = await api('member.confirm', { t: token, pin4: pin4 });
      data = r.data;
      $('done-h').textContent = 'Terima kasih, data sudah dikonfirmasi';
      $('done-p').textContent = 'Konfirmasi Anda untuk ' + (data.usaha || 'badan usaha ini') + ' sudah kami terima.';
      view('v-done');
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
  $('b-batal').addEventListener('click', () => view('v-data'));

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
      const r = await api('member.correct', { t: token, pin4: pin4, data: d });
      data = r.data;
      if (data.status === 'Dikonfirmasi') {
        $('done-h').textContent = 'Terima kasih, data sudah dikonfirmasi';
        $('done-p').textContent = 'Tidak ada perubahan, jadi data Anda kami catat sudah benar.';
      } else {
        $('done-h').textContent = 'Terima kasih, perbaikan sudah terkirim';
        $('done-p').textContent = 'Admin HISWANA MIGAS DPC Surabaya akan memeriksa perbaikan Anda sebelum data diperbarui.';
      }
      view('v-done');
    } catch (ex) {
      err('edit-err', ex.message);
    } finally {
      $('b-kirim').disabled = false;
    }
  });

  $('b-lihat').addEventListener('click', renderData);

  // mulai
  if (!token) { view('v-notoken'); return; }
  let saved = '';
  try { saved = sessionStorage.getItem('pin_' + token) || ''; } catch (e) {}
  if (saved) { pin4 = saved; view(null); open(); } else { view('v-pin'); $('pin').focus(); }
})();
