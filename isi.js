(function () {
  const kunci = new URLSearchParams(location.search).get('k') || '';
  let rows = [], cur = null;
  const S = { q: '', ketua: '', kota: '' };
  const views = ['v-gagal', 'v-list', 'v-form', 'v-done'];
  const view = id => { views.forEach(v => show(v, v === id)); window.scrollTo(0, 0); };
  const err = (id, m) => { $(id).textContent = m || ''; show(id, !!m); };
  const LBL = { 'nama owner': 'nama <i>owner</i>', 'telepon': 'telepon', 'email': '<i>email</i>' };

  function isiFilter() {
    $('f-ketua').innerHTML = '<option value="">Semua bidang</option>' + KETUA_BIDANG.concat([{ bidang: 'Belum ada bidangnya di SK' }])
      .filter(k => rows.some(r => ketuaDari(r.bidang).bidang === k.bidang))
      .map(k => '<option value="' + esc(k.bidang) + '">' + esc(k.bidang) + (k.ketua ? ' — ' + esc(k.ketua) : '') + '</option>').join('');
    const kota = [...new Set(rows.map(r => r.kota).filter(Boolean))].sort();
    $('f-kota').innerHTML = '<option value="">Semua kota/kab.</option>' + kota.map(k => '<option>' + esc(k) + '</option>').join('');
  }
  function render() {
    const q = S.q.toLowerCase();
    const list = rows.filter(r => (!S.ketua || ketuaDari(r.bidang).bidang === S.ketua) && (!S.kota || r.kota === S.kota) &&
      (!q || [r.usaha, r.spbu, r.spbu.replace(/\D/g, '')].join(' ').toLowerCase().indexOf(q) >= 0));
    $('count').textContent = list.length + ' badan usaha';
    const grup = KETUA_BIDANG.concat([{ bidang: 'Belum ada bidangnya di SK', ketua: '' }]).map(k => ({ k: k, items: list.filter(r => ketuaDari(r.bidang).bidang === k.bidang) }))
      .filter(g => g.items.length);
    $('groups').innerHTML = grup.map(g => '<div class="card"><h2 style="font-size:17px">' + esc(g.k.bidang) + ' <span class="meta">· ' + g.items.length + '</span></h2>' +
      (g.k.ketua ? '<p class="hint" style="margin:2px 0 10px">Ketua bidang: <b>' + esc(g.k.ketua) + '</b></p>' : '') +
      '<div class="usaha-list">' + g.items.map(r => '<button type="button" class="usaha" data-id="' + r.id + '"><span class="txt"><b>' + esc(r.usaha) + '</b>' +
        '<span class="meta">' + esc([r.bidang, r.kota, r.spbu ? 'No. SPBU ' + r.spbu : ''].filter(Boolean).join(' · ')) + '</span>' +
        '<span class="meta" style="color:var(--red)">Belum ada: ' + r.kurang.map(x => LBL[x] || esc(x)).join(', ') + '</span>' +
        (r.masukan ? '<span class="badge b-kirim">' + r.masukan + ' isian menunggu admin</span>' : '') +
        '</span><span class="go">Isi ›</span></button>').join('') + '</div></div>').join('') ||
      '<div class="card" style="text-align:center;color:var(--muted)">Tidak ada badan usaha untuk filter ini.</div>';
  }
  $('q').addEventListener('input', e => { S.q = e.target.value.trim(); render(); });
  $('f-ketua').addEventListener('change', e => { S.ketua = e.target.value; render(); });
  $('f-kota').addEventListener('change', e => { S.kota = e.target.value; render(); });
  $('groups').addEventListener('click', e => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    cur = rows.find(r => r.id === Number(b.dataset.id)); if (!cur) return;
    $('f-usaha').textContent = cur.usaha;
    $('f-meta').textContent = [cur.bidang, cur.kota, cur.spbu ? 'No. SPBU ' + cur.spbu : ''].filter(Boolean).join(' · ') + ' · Ketua bidang: ' + (ketuaDari(cur.bidang).ketua || '-');
    $('f-kurang').innerHTML = 'Yang belum ada di data: <b>' + cur.kurang.map(x => LBL[x] || esc(x)).join(', ') + '</b>.';
    ['i-nama', 'i-telp', 'i-email'].forEach(id => { $(id).value = ''; });
    try { $('i-pengirim').value = localStorage.getItem('pengisi') || ''; } catch (x) {}
    err('isi-err'); view('v-form');
  });
  $('b-kembali').addEventListener('click', () => view('v-list'));
  $('b-lagi').addEventListener('click', () => { render(); view('v-list'); });

  $('f-isi').addEventListener('submit', async e => {
    e.preventDefault();
    const d = { pengirim: $('i-pengirim').value.trim(), nama: $('i-nama').value.trim(), telp: $('i-telp').value.trim(), email: $('i-email').value.trim() };
    if (!d.pengirim) { err('isi-err', 'Nama Anda (pengisi) wajib diisi.'); return; }
    if (!d.nama && !d.telp && !d.email) { err('isi-err', 'Isi minimal satu: nama owner, telepon, atau email.'); return; }
    if (d.telp && d.telp.replace(/\D/g, '').length < 9) { err('isi-err', 'Nomor telepon belum benar. Contoh: 0812 3456 7890.'); return; }
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) { err('isi-err', 'Alamat email belum benar.'); return; }
    if (d.email && /^spbu[\s._-]?\d{4,9}@/i.test(d.email)) { err('isi-err', 'Email spbu+nomor SPBU adalah email default, bukan email aktif. Mohon isi email aktif milik pemilik atau badan usaha.'); return; }
    err('isi-err'); $('b-kirim').disabled = true;
    try {
      await api('pengurus.submit', Object.assign({ k: kunci, id: cur.id }, d));
      try { localStorage.setItem('pengisi', d.pengirim); } catch (x) {}
      cur.masukan = (cur.masukan || 0) + 1;
      $('done-p').textContent = 'Isian untuk ' + cur.usaha + ' sudah terkirim dan akan diperiksa admin.';
      view('v-done');
    } catch (ex) { err('isi-err', ex.message); }
    finally { $('b-kirim').disabled = false; }
  });

  async function mulai() {
    if (!kunci) { $('gagal-p').textContent = 'Mohon buka halaman ini melalui link yang dibagikan di grup pengurus.'; view('v-gagal'); return; }
    show('loading', true);
    try {
      rows = (await api('pengurus.list', { k: kunci })).rows;
      rows.forEach(r => { r.usaha = tanpaPecahan(r.usaha); });
      isiFilter(); render(); view('v-list');
    } catch (e) { $('gagal-p').textContent = e.message; view('v-gagal'); }
    finally { show('loading', false); }
  }
  mulai();
})();
