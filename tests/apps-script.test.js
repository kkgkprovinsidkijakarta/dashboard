/**
 * Tes lokal untuk kode Apps Script dengan layanan Google tiruan.
 * Jalankan:  node --test tests/
 *
 * Tiruan SpreadsheetApp meniru satu perilaku penting Google Sheets:
 * string angka ("0812…") yang ditulis ke sel TANPA format teks '@' berubah jadi angka (0 di depan hilang).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

// ---------- Layanan Google tiruan ----------

function buatSheetTiruan(nama) {
  const data = []; // data[r][c], 0-based
  const format = {}; // "r,c" -> '@'
  const MAX_ROWS = 1000;
  const lastRow = () => {
    for (let r = data.length - 1; r >= 0; r--) {
      if ((data[r] || []).some((v) => v !== '' && v !== undefined)) return r + 1;
    }
    return 0;
  };
  const lastCol = () => data.reduce((m, row) => {
    let c = 0;
    (row || []).forEach((v, i) => { if (v !== '' && v !== undefined) c = i + 1; });
    return Math.max(m, c);
  }, 0);
  const get = (r, c) => (data[r] && data[r][c] !== undefined ? data[r][c] : '');
  const set = (r, c, v) => {
    if (format[r + ',' + c] !== '@' && typeof v === 'string' && /^\d+$/.test(v)) v = Number(v);
    if (typeof v === 'boolean' || v instanceof Date || typeof v === 'number' || typeof v === 'string') {
      // ok
    } else if (v === null || v === undefined) v = '';
    data[r] = data[r] || [];
    data[r][c] = v;
  };
  function range(row, col, nr = 1, nc = 1) {
    return {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => get(row - 1 + i, col - 1 + j))),
      setValues: (vals) => { vals.forEach((rv, i) => rv.forEach((v, j) => set(row - 1 + i, col - 1 + j, v))); return this; },
      setValue: (v) => { set(row - 1, col - 1, v); },
      setNumberFormat: (f) => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) format[(row - 1 + i) + ',' + (col - 1 + j)] = f; },
      setFontWeight: () => {},
    };
  }
  return {
    _data: data,
    getName: () => nama,
    getRange: range,
    getDataRange: () => range(1, 1, Math.max(lastRow(), 1), Math.max(lastCol(), 1)),
    getLastRow: lastRow,
    getLastColumn: lastCol,
    getMaxRows: () => MAX_ROWS,
    setFrozenRows: () => {},
  };
}

function buatLingkungan() {
  const sheets = {};
  const cache = new Map();
  const props = new Map();
  const ss = {
    getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = buatSheetTiruan(n)),
    getSheets: () => Object.values(sheets),
    setSpreadsheetTimeZone: () => {},
  };
  const ctx = {
    console: { log: () => {}, error: (...a) => console.error(...a) },
    SpreadsheetApp: { getActive: () => ss, flush: () => {} },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cache.has(k) ? cache.get(k) : null),
        put: (k, v) => { cache.set(k, v); },
        remove: (k) => { cache.delete(k); },
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props.has(k) ? props.get(k) : null),
        setProperty: (k, v) => { props.set(k, v); },
      }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (s) => ({ setMimeType() { return this; }, getContent: () => s }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, s) => Array.from(new Int8Array(crypto.createHash('sha256').update(s, 'utf8').digest())),
      getUuid: () => crypto.randomUUID(),
      formatDate: (d, tz, pola) => {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
          timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
        }).formatToParts(d).map((x) => [x.type, x.value]));
        return pola.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day);
      },
    },
  };
  vm.createContext(ctx);
  const dir = path.join(__dirname, '..', 'apps-script');
  ['Config', 'Util', 'Db', 'Setup', 'Referensi', 'Sesi', 'Anggota', 'Migrasi', 'Api'].forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(dir, f + '.gs'), 'utf8'), ctx, { filename: f + '.gs' });
  });
  const call = (action, data, token) => JSON.parse(
    ctx.doPost({ postData: { contents: JSON.stringify({ action, data, token }) } }).getContent()
  );
  return { ctx, sheets, call };
}

function isiReferensi(env) {
  const w = env.sheets.wilayah;
  w.getRange(2, 1, 3, 4).setValues([
    ['Jakarta Pusat Wilayah I', 'Gambir', 'Gambir', ''],
    ['Jakarta Pusat Wilayah I', 'Gambir', 'Cideng', ''],
    ['Kepulauan Seribu', 'Kepulauan Seribu Utara', 'Pulau Panggang', ''],
  ]);
  const s = env.sheets.sekolah;
  s.getRange(2, 1, 2, 7).setValues([
    ['20100001', 'SDN Gambir 01', 'Negeri', 'Gambir', 'Gambir', 'Jakarta Pusat Wilayah I', true],
    ['20100002', 'SD Islam Cideng', 'Swasta', 'Cideng', 'Gambir', 'Jakarta Pusat Wilayah I', ''],
  ]);
}

const DAFTAR_OK = {
  nama: 'Siti Aminah, S.Pd.',
  hp: '+62 812-3456-7890',
  email: 'Siti@Contoh.id ',
  persetujuan: true,
  npsn: '20100001',
};

// ---------- Fungsi murni ----------

test('Luhn: contoh standar 7992739871 -> 3', () => {
  const { ctx } = buatLingkungan();
  assert.equal(ctx.luhnCheckDigit('7992739871'), 3);
});

test('nomor anggota: format, digit cek, dan deteksi salah ketik', () => {
  const { ctx } = buatLingkungan();
  const no = ctx.buatNoAnggota(2026, 1);
  assert.equal(no, 'KKGK-2026-00001-4');
  assert.deepEqual({ ...ctx.uraiNoAnggota(no) }, { tahun: 2026, urut: 1 });
  assert.equal(ctx.uraiNoAnggota('kkgk-2026-00001-4 ').urut, 1);
  assert.equal(ctx.uraiNoAnggota('KKGK-2026-00001-5'), null); // digit cek salah
  assert.equal(ctx.uraiNoAnggota('KKGK-2026-00010-4'), null); // digit tertukar
});

test('normalisasi HP', () => {
  const { ctx } = buatLingkungan();
  for (const v of ['081234567890', '+6281234567890', '6281234567890', '0812-3456-7890', '81234567890', 81234567890]) {
    assert.equal(ctx.normalisasiHp(v), '081234567890', String(v));
  }
  for (const v of ['', '0212345678', '08123', 'abc', '0812345678901234']) {
    assert.equal(ctx.normalisasiHp(v), null, String(v));
  }
});

test('normalisasi email', () => {
  const { ctx } = buatLingkungan();
  assert.equal(ctx.normalisasiEmail('  A@B.co.id '), 'a@b.co.id');
  assert.equal(ctx.normalisasiEmail('salah@'), null);
  assert.equal(ctx.normalisasiEmail(''), null);
});

// ---------- Tahap 1 ----------

test('setupSheets membuat semua sheet + counter, aman diulang', () => {
  const env = buatLingkungan();
  env.ctx.setupSheets();
  const nama = vm.runInContext('Object.keys(SHEETS).map(k => SHEETS[k].nama)', env.ctx);
  for (const n of nama) assert.ok(env.sheets[n], 'sheet ' + n);
  const laporan = env.ctx.setupSheets();
  assert.ok(laporan.every((l) => l.startsWith('[OK]')), laporan.join('\n'));
  assert.equal(env.sheets.counter.getLastRow(), 2); // header + 1 baris, tidak ganda
});

test('setupSheets menambah kolom yang kurang tanpa menghapus data', () => {
  const env = buatLingkungan();
  const sh = env.ctx.SpreadsheetApp.getActive().insertSheet('wilayah');
  sh.getRange(1, 1, 2, 2).setValues([['wilayah_sudin', 'kecamatan'], ['X', 'Y']]);
  env.ctx.setupSheets();
  assert.deepEqual(sh.getRange(1, 1, 2, 4).getValues(), [
    ['wilayah_sudin', 'kecamatan', 'kelurahan', 'status_sk'],
    ['X', 'Y', '', ''],
  ]);
});

// ---------- Tahap 2 ----------

function siap() {
  const env = buatLingkungan();
  env.ctx.setupSheets();
  isiReferensi(env);
  return env;
}

test('ref.wilayah dan ref.sekolah', () => {
  const { call } = siap();
  const w = call('ref.wilayah');
  assert.equal(w.ok, true);
  assert.equal(w.data.length, 2);
  assert.deepEqual(w.data[0].kecamatan[0].kelurahan, ['Gambir', 'Cideng']);

  const s = call('ref.sekolah', { wilayah_sudin: 'jakarta pusat wilayah i', kecamatan: 'GAMBIR' });
  assert.deepEqual(s.data.map((x) => x.nama), ['SD Islam Cideng', 'SDN Gambir 01']);
  const swasta = call('ref.sekolah', { wilayah_sudin: 'Jakarta Pusat Wilayah I', kecamatan: 'Gambir', status: 'swasta' });
  assert.deepEqual(swasta.data.map((x) => x.npsn), ['20100002']);
});

test('daftar: nomor terbit, HP tersimpan sebagai teks 08…, email wajib, duplikat ditolak', () => {
  const env = siap();
  const r = env.call('anggota.daftar', DAFTAR_OK);
  assert.equal(r.ok, true, r.error);
  assert.match(r.data.no_anggota, /^KKGK-\d{4}-00001-\d$/);
  assert.equal(r.data.unit_kerja, 'SDN Gambir 01');

  const t = env.ctx.db_baca('anggota');
  const row = t.rows[0];
  assert.equal(row[t.kol.hp], '081234567890');
  assert.equal(row[t.kol.npsn], '20100001');
  assert.equal(row[t.kol.email], 'siti@contoh.id');
  assert.equal(typeof row[t.kol.hash_sandi], 'string');

  const tanpaEmail = env.call('anggota.daftar', { ...DAFTAR_OK, hp: '081111111111', email: '' });
  assert.equal(tanpaEmail.ok, false);
  assert.match(tanpaEmail.error, /email aktif/);

  const tanpaSetuju = env.call('anggota.daftar', { ...DAFTAR_OK, hp: '081111111111', email: 'b@c.id', persetujuan: 'ya' });
  assert.equal(tanpaSetuju.ok, false);

  const dupHp = env.call('anggota.daftar', { ...DAFTAR_OK, hp: '0812 3456 7890', email: 'lain@contoh.id' });
  assert.equal(dupHp.code, 'DUPLIKAT');
  const dupEmail = env.call('anggota.daftar', { ...DAFTAR_OK, hp: '081111111111', email: 'SITI@contoh.id' });
  assert.equal(dupEmail.code, 'DUPLIKAT');

  const kedua = env.call('anggota.daftar', {
    nama: 'Budi', hp: '081111111111', email: 'budi@contoh.id', persetujuan: true,
    nama_sekolah: 'SD Kristen Harapan', wilayah_sudin: 'Jakarta Pusat Wilayah I', kecamatan: 'gambir',
  });
  assert.equal(kedua.ok, true, kedua.error);
  assert.match(kedua.data.no_anggota, /-00002-/);
  const t2 = env.ctx.db_baca('anggota');
  assert.equal(t2.rows[1][t2.kol.input_manual], true);
  assert.equal(t2.rows[1][t2.kol.kecamatan], 'Gambir'); // nama baku dari sheet wilayah
});

test('daftar: lokasi sekolah manual yang tidak ada di sheet wilayah ditolak', () => {
  const env = siap();
  const r = env.call('anggota.daftar', {
    ...DAFTAR_OK, npsn: '', nama_sekolah: 'SD Bintang', wilayah_sudin: 'Jakarta Pusat Wilayah I', kecamatan: 'Menteng',
  });
  assert.equal(r.ok, false);
  assert.match(r.error, /Kecamatan/);
});

test('nomor urut melanjutkan urutan tertinggi kalau counter mundur', () => {
  const env = siap();
  env.call('anggota.daftar', DAFTAR_OK);
  env.sheets.counter.getRange(2, 2).setValue(0); // counter diubah manual
  const r = env.call('anggota.daftar', { ...DAFTAR_OK, hp: '081111111111', email: 'b@c.id' });
  assert.match(r.data.no_anggota, /-00002-/);
});

test('cari: wajib minimal 3 huruf, hanya kolom publik, dibatasi 20', () => {
  const env = siap();
  const no = env.call('anggota.daftar', DAFTAR_OK).data.no_anggota;

  assert.equal(env.call('anggota.cari', { q: 'si' }).ok, false);
  const r = env.call('anggota.cari', { q: 'aminah siti' });
  assert.equal(r.data.hasil.length, 1);
  assert.deepEqual(Object.keys(r.data.hasil[0]).sort(), ['nama', 'no_anggota', 'unit_kerja', 'wilayah_sudin']);
  assert.equal(env.call('anggota.cari', { q: no.toLowerCase() }).data.hasil.length, 1);
  assert.equal(env.call('anggota.cari', { q: 'tidakada' }).data.hasil.length, 0);

  for (let i = 0; i < 25; i++) {
    env.call('anggota.daftar', { ...DAFTAR_OK, nama: 'Guru Sama ' + i, hp: '08200000' + String(1000 + i), email: i + '@x.id' });
  }
  const banyak = env.call('anggota.cari', { q: 'guru sama' });
  assert.equal(banyak.data.hasil.length, 20);
  assert.equal(banyak.data.lebih_banyak, true);
});

test('login, wajib ganti sandi, ubah data, keluar', () => {
  const env = siap();
  const no = env.call('anggota.daftar', DAFTAR_OK).data.no_anggota;

  const login = env.call('anggota.login', { no_anggota: no, sandi: '7890' });
  assert.equal(login.ok, true, login.error);
  assert.equal(login.data.wajib_ganti_sandi, true);
  const token = login.data.token;
  assert.equal(login.data.profil.hp, '081234567890');
  assert.equal(login.data.profil.salt, undefined);
  assert.equal(login.data.profil.hash_sandi, undefined);

  const ditolak = env.call('anggota.ubah', { nama: 'Siti' }, token);
  assert.equal(ditolak.code, 'WAJIB_GANTI_SANDI');

  assert.equal(env.call('anggota.gantiSandi', { sandi_lama: '7890', sandi_baru: '345678' }, token).ok, false); // bagian dari HP
  const ganti = env.call('anggota.gantiSandi', { sandi_lama: '7890', sandi_baru: 'rahasia-baru' }, token);
  assert.equal(ganti.ok, true, ganti.error);

  const ubah = env.call('anggota.ubah', {
    nama: 'Siti Aminah, M.Pd.', hp: '6285700000000', npsn: '20100002',
  }, token);
  assert.equal(ubah.ok, true, ubah.error);
  assert.equal(ubah.data.profil.nama, 'Siti Aminah, M.Pd.');
  assert.equal(ubah.data.profil.hp, '085700000000');
  assert.equal(ubah.data.profil.nama_sekolah, 'SD Islam Cideng');
  assert.equal(ubah.data.profil.kelurahan, 'Cideng');
  assert.equal(env.call('anggota.ubah', { nama: 'Siti Aminah, M.Pd.' }, token).data.pesan, 'Tidak ada perubahan.');

  // no_anggota tidak bisa diubah walaupun dikirim
  env.call('anggota.ubah', { no_anggota: 'KKGK-2026-99999-0', nama: 'Siti A.' }, token);
  assert.equal(env.call('anggota.saya', {}, token).data.no_anggota, no);

  assert.equal(env.call('anggota.login', { no_anggota: no, sandi: '7890' }).ok, false);
  assert.equal(env.call('anggota.login', { no_anggota: no, sandi: 'rahasia-baru' }).ok, true);

  env.call('anggota.keluar', {}, token);
  assert.equal(env.call('anggota.saya', {}, token).code, 'SESI');
});

test('regrouping: nama sekolah anggota mengikuti sheet sekolah lewat NPSN', () => {
  const env = siap();
  const no = env.call('anggota.daftar', DAFTAR_OK).data.no_anggota;

  // Sheet anggota hanya menyimpan NPSN untuk sekolah dari daftar
  const t = env.ctx.db_baca('anggota');
  assert.equal(t.rows[0][t.kol.npsn], '20100001');
  assert.equal(t.rows[0][t.kol.nama_sekolah], '');
  assert.equal(t.rows[0][t.kol.wilayah_sudin], '');

  // Sekolah berganti nama lalu dinonaktifkan (regrouping)
  const s = env.sheets.sekolah;
  s.getRange(2, 2).setValue('SDN Gambir 02');
  s.getRange(2, 7).setValue(false);
  const cari = env.call('anggota.cari', { q: 'siti' }).data.hasil[0];
  assert.equal(cari.unit_kerja, 'SDN Gambir 02');
  assert.equal(cari.wilayah_sudin, 'Jakarta Pusat Wilayah I');

  // Sekolah nonaktif tidak bisa dipilih pendaftar baru
  const baru = env.call('anggota.daftar', { ...DAFTAR_OK, hp: '081111111111', email: 'b@c.id' });
  assert.equal(baru.ok, false);

  // NPSN terhapus dari sheet sekolah: tetap tampil, dan dilaporkan periksaDataReferensi
  s.getRange(2, 1).setValue('20109999');
  assert.match(env.call('anggota.cari', { q: no }).data.hasil[0].unit_kerja, /NPSN 20100001 \(tidak ada/);
  assert.ok(env.ctx.periksaDataReferensi().some((m) => m.includes(no)));
});

test('sekolah manual: nama & lokasi disimpan di sheet anggota', () => {
  const env = siap();
  const r = env.call('anggota.daftar', {
    ...DAFTAR_OK, npsn: '', nama_sekolah: 'SD Kristen Harapan',
    wilayah_sudin: 'Jakarta Pusat Wilayah I', kecamatan: 'Gambir', kelurahan: 'cideng',
  });
  assert.equal(r.data.unit_kerja, 'SD Kristen Harapan');
  const t = env.ctx.db_baca('anggota');
  assert.equal(t.rows[0][t.kol.nama_sekolah], 'SD Kristen Harapan');
  assert.equal(t.rows[0][t.kol.kelurahan], 'Cideng');
  assert.equal(t.rows[0][t.kol.input_manual], true);
});

test('ubah: HP milik anggota lain ditolak', () => {
  const env = siap();
  env.call('anggota.daftar', { ...DAFTAR_OK, hp: '081111111111', email: 'b@c.id' });
  const no = env.call('anggota.daftar', DAFTAR_OK).data.no_anggota;
  const token = env.call('anggota.login', { no_anggota: no, sandi: '7890' }).data.token;
  env.call('anggota.gantiSandi', { sandi_lama: '7890', sandi_baru: 'rahasia-baru' }, token);
  assert.equal(env.call('anggota.ubah', { hp: '081111111111' }, token).code, 'DUPLIKAT');
});

test('akun terkunci setelah 5 kali salah, sandi benar pun ditolak', () => {
  const env = siap();
  const no = env.call('anggota.daftar', DAFTAR_OK).data.no_anggota;
  for (let i = 1; i <= 4; i++) {
    const r = env.call('anggota.login', { no_anggota: no, sandi: '0000' });
    assert.match(r.error, new RegExp('Sisa percobaan: ' + (5 - i)));
  }
  assert.equal(env.call('anggota.login', { no_anggota: no, sandi: '0000' }).code, 'TERKUNCI');
  assert.equal(env.call('anggota.login', { no_anggota: no, sandi: '7890' }).code, 'TERKUNCI');
});

// ---------- Migrasi anggota manual ----------

function tulisAnggotaManual(env, daftar) {
  const headers = vm.runInContext('SHEETS.anggota.headers', env.ctx);
  const sh = env.sheets.anggota;
  daftar.forEach((o, i) => {
    sh.getRange(2 + i, 1, 1, headers.length).setValues([headers.map((h) => (h in o ? o[h] : ''))]);
  });
}

test('migrasi: uraikan nomor lama', () => {
  const { ctx } = buatLingkungan();
  assert.deepEqual({ ...ctx.migrasi_uraiNomorLama('KKGK-2025-000001') }, { tahun: 2025, urut: 1, cek: null });
  assert.deepEqual({ ...ctx.migrasi_uraiNomorLama('kkgk 2025.00012-9') }, { tahun: 2025, urut: 12, cek: 9 });
  assert.equal(ctx.migrasi_uraiNomorLama('2025-0001'), null);
  assert.equal(ctx.migrasi_uraiNomorLama('KKGK-2025-000000'), null);
});

test('migrasi: periksa tidak mengubah, lengkapi mengonversi nomor & aman diulang', () => {
  const env = siap();
  tulisAnggotaManual(env, [
    { no_anggota: 'KKGK-2025-000001', nama: 'Ani', hp: 81234567890, email: 'ANI@x.id', npsn: '20100001' },
    { no_anggota: '', nama: 'Budi', hp: '0812 0000 1111', email: '', nama_sekolah: 'SD Bintang' },
    { no_anggota: 'KKGK-2025-000003', nama: 'Cici', hp: '081234567890', email: 'c@x.id', npsn: '20100001' },
    { no_anggota: 'KKGK-2025-000004', nama: 'Dedi', hp: '081299990000', email: 'd@x.id', npsn: '99999999' },
    { no_anggota: 'KKGK-2026-000001', nama: 'Eka', hp: '081277770000', email: 'e@x.id', npsn: '20100002' },
    { no_anggota: 'KKGK-2025-000007', nama: 'Fani', hp: '081266660000', email: 'f@x.id', npsn: '20100002' },
  ]);

  const cek = env.ctx.periksaAnggotaManual();
  assert.equal(cek.masalah.length, 2, cek.masalah.join('\n')); // Cici (HP ganda), Dedi (NPSN)
  assert.ok(cek.masalah.some((m) => m.includes('HP sama')));
  assert.ok(cek.masalah.some((m) => m.includes('99999999')));
  assert.ok(cek.catatan.some((m) => m.includes('nomor urut 1 dipakai di beberapa tahun')));
  assert.equal(env.ctx.db_baca('anggota').rows[0][0], 'KKGK-2025-000001'); // belum berubah

  const hasil = env.ctx.lengkapiAnggotaManual();
  assert.equal(hasil.diubah.length, 4);
  const t = env.ctx.db_baca('anggota');
  const baris = (i, kol) => t.rows[i][t.kol[kol]];
  assert.equal(baris(0, 'no_anggota'), env.ctx.buatNoAnggota(2025, 1));
  assert.equal(baris(0, 'hp'), '081234567890');
  assert.equal(baris(0, 'email'), 'ani@x.id');
  assert.equal(baris(0, 'status'), 'aktif');
  assert.equal(baris(0, 'persetujuan_data_at'), '');
  // Budi tanpa nomor → urut tertinggi (7) + 1, tahun berjalan
  assert.match(baris(1, 'no_anggota'), /^KKGK-\d{4}-00008-\d$/);
  assert.equal(baris(1, 'input_manual'), true);
  // Baris bermasalah tidak disentuh
  assert.equal(baris(2, 'no_anggota'), 'KKGK-2025-000003');
  assert.equal(baris(2, 'hash_sandi'), '');
  assert.equal(baris(3, 'no_anggota'), 'KKGK-2025-000004');

  // Diulang: yang sudah lengkap dilewati
  const ulang = env.ctx.lengkapiAnggotaManual();
  assert.equal(ulang.diubah.length, 0);
  assert.equal(ulang.dilewati, 4);

  // Pendaftar baru melanjutkan nomor urut
  const baru = env.call('anggota.daftar', { ...DAFTAR_OK, hp: '081355550000', email: 'baru@x.id' });
  assert.match(baru.data.no_anggota, /-00009-/);
});

test('migrasi: anggota manual wajib setujui data sebelum mengubah data', () => {
  const env = siap();
  tulisAnggotaManual(env, [
    { no_anggota: 'KKGK-2025-000001', nama: 'Ani', hp: '081234567890', email: 'ani@x.id', npsn: '20100001' },
  ]);
  env.ctx.lengkapiAnggotaManual();
  const no = env.ctx.buatNoAnggota(2025, 1);

  const login = env.call('anggota.login', { no_anggota: no, sandi: '7890' });
  assert.equal(login.ok, true, login.error);
  assert.equal(login.data.wajib_persetujuan, true);
  const token = login.data.token;

  assert.equal(env.call('anggota.ubah', { nama: 'Ani S.' }, token).code, 'WAJIB_PERSETUJUAN');
  assert.equal(env.call('anggota.setujuiData', { setuju: 'ya' }, token).ok, false);
  assert.equal(env.call('anggota.setujuiData', { setuju: true }, token).ok, true);
  assert.equal(env.call('anggota.ubah', { nama: 'Ani S.' }, token).code, 'WAJIB_GANTI_SANDI');
  env.call('anggota.gantiSandi', { sandi_lama: '7890', sandi_baru: 'rahasia-baru' }, token);
  assert.equal(env.call('anggota.ubah', { nama: 'Ani S.' }, token).ok, true);
  assert.equal(env.call('anggota.saya', {}, token).data.wajib_persetujuan, false);
});

test('aksi tidak dikenal dan body rusak', () => {
  const env = siap();
  assert.equal(env.call('hapusSemua').code, 'AKSI');
  assert.equal(env.call('toString').code, 'AKSI');
  const rusak = JSON.parse(env.ctx.doPost({ postData: { contents: '{bukan json' } }).getContent());
  assert.equal(rusak.code, 'VALIDASI');
});
