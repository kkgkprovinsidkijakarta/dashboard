// Bantuan tampilan bersama: header, footer, elemen, pesan.
// Data dari server SELALU dimasukkan lewat textContent, tidak pernah innerHTML.
(function () {
  /** Membuat elemen: el('p', {class:'x'}, 'teks', anak...) */
  function el(tag, attrs, ...anak) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === undefined || v === null || v === false) return;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, '');
      else e.setAttribute(k, v);
    });
    anak.flat().forEach((a) => {
      if (a === null || a === undefined || a === false) return;
      e.append(a instanceof Node ? a : document.createTextNode(String(a)));
    });
    return e;
  }

  /** "Suku Dinas Pendidikan Wilayah I Kota Administrasi Jakarta Pusat" → "Jakarta Pusat I" */
  function wilayahSingkat(nama) {
    const s = String(nama || '');
    const m = /Wilayah\s+(I{1,3}|IV|V)\b.*?(?:Kota\s+Administrasi|Kota\s+Adm\.?|Kota)\s+(.+)$/i.exec(s);
    if (m) return m[2].trim() + ' ' + m[1].toUpperCase();
    if (/Kepulauan\s+Seribu/i.test(s)) return 'Kepulauan Seribu';
    return s;
  }

  /** Menampilkan pesan di wadah tertentu. jenis: info | sukses | galat */
  function pesan(wadah, teks, jenis) {
    wadah.replaceChildren();
    if (!teks) { wadah.hidden = true; return; }
    wadah.hidden = false;
    wadah.className = 'pesan pesan-' + (jenis || 'info');
    wadah.setAttribute('role', jenis === 'galat' ? 'alert' : 'status');
    if (teks instanceof Node) wadah.append(teks); else wadah.textContent = teks;
  }

  /** Menonaktifkan tombol selama proses async berjalan. */
  async function sibuk(tombol, teksSibuk, fn) {
    const asli = tombol.textContent;
    tombol.disabled = true;
    tombol.textContent = teksSibuk;
    try { return await fn(); } finally {
      tombol.disabled = false;
      tombol.textContent = asli;
    }
  }

  function header() {
    const halaman = location.pathname.split('/').pop() || 'index.html';
    const masuk = window.KKGK.sesi.ada();
    const tautan = [
      ['index.html', 'Beranda'],
      ['anggota.html', 'Daftar Anggota'],
      ['daftar.html', 'Pendaftaran'],
      masuk ? ['akun.html', 'Akun Saya'] : ['masuk.html', 'Masuk'],
    ];
    const nav = el('nav', { class: 'nav', 'aria-label': 'Menu utama' },
      tautan.map(([href, label]) => el('a', { href: href, 'aria-current': href === halaman ? 'page' : null }, label)));
    const tombolMenu = el('button', {
      class: 'tombol-menu', type: 'button', 'aria-label': 'Buka menu', 'aria-expanded': 'false',
      onclick: (ev) => {
        const buka = nav.classList.toggle('terbuka');
        ev.currentTarget.setAttribute('aria-expanded', String(buka));
      },
    }, '☰');
    return el('header', { class: 'kepala' },
      el('div', { class: 'wadah kepala-isi' },
        el('a', { class: 'merek', href: 'index.html' },
          el('img', { src: 'img/logo-kkgk.png', alt: '', width: '40', height: '40' }),
          el('span', {}, el('strong', {}, 'KKGK-SD'), el('small', {}, 'Provinsi DKI Jakarta'))),
        tombolMenu, nav));
  }

  function footer() {
    return el('footer', { class: 'kaki' },
      el('div', { class: 'wadah' },
        el('p', {}, '© ' + new Date().getFullYear() + ' ' + window.KKGK_CONFIG.NAMA_ORGANISASI),
        el('p', {}, el('a', { href: 'privasi.html' }, 'Kebijakan Privasi'))));
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.body.prepend(header());
    document.body.append(footer());
  });

  function param(nama) {
    return new URLSearchParams(location.search).get(nama);
  }

  window.KKGK = Object.assign(window.KKGK || {}, {
    el: el, pesan: pesan, sibuk: sibuk, wilayahSingkat: wilayahSingkat, param: param,
  });
})();
