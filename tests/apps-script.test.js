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
    clearContents: () => { data.length = 0; },
    deleteRow: (n) => { data.splice(n - 1, 1); },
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
    DriveApp: (() => {
      const files = new Map();
      let n = 0;
      const buatFile = (blob) => {
        const id = 'file' + (++n);
        const f = { getId: () => id, getBlob: () => blob, setTrashed: (v) => { f.trashed = v; }, trashed: false };
        files.set(id, f);
        return f;
      };
      return {
        _files: files,
        createFolder: () => ({ getId: () => 'folder1', createFile: buatFile }),
        getFolderById: () => ({ getId: () => 'folder1', createFile: buatFile }),
        getFileById: (id) => { if (!files.has(id)) throw new Error('tidak ada'); return files.get(id); },
      };
    })(),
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
      base64Decode: (b) => Array.from(new Int8Array(Buffer.from(b, 'base64'))),
      base64Encode: (a) => Buffer.from(Uint8Array.from(a, (x) => x & 0xff)).toString('base64'),
      newBlob: (bytes, type, name) => ({ getBytes: () => bytes, type, name }),
      formatDate: (d, tz, pola) => {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
          timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        }).formatToParts(d).map((x) => [x.type, x.value]));
        return pola.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day)
          .replace('HH', p.hour).replace('mm', p.minute);
      },
    },
  };
  vm.createContext(ctx);
  const dir = path.join(__dirname, '..', 'apps-script');
  ['Config', 'Util', 'Db', 'Setup', 'Referensi', 'Sesi', 'Anggota', 'Migrasi', 'Admin', 'Kegiatan', 'Kehadiran', 'Sertifikat', 'Rekap', 'Impor', 'Api'].forEach((f) => {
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
  let token = login.data.token;
  assert.equal(login.data.profil.hp, '081234567890');
  assert.equal(login.data.profil.salt, undefined);
  assert.equal(login.data.profil.hash_sandi, undefined);

  const ditolak = env.call('anggota.ubah', { nama: 'Siti' }, token);
  assert.equal(ditolak.code, 'WAJIB_GANTI_SANDI');

  assert.equal(env.call('anggota.gantiSandi', { sandi_lama: '7890', sandi_baru: '345678' }, token).ok, false); // bagian dari HP
  const ganti = env.call('anggota.gantiSandi', { sandi_lama: '7890', sandi_baru: 'rahasia-baru' }, token);
  assert.equal(ganti.ok, true, ganti.error);
  // Token lama batal setelah ganti sandi; perangkat ini memakai token baru.
  assert.equal(env.call('anggota.saya', {}, token).code, 'SESI');
  token = ganti.data.token;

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
  const t2 = env.call('anggota.gantiSandi', { sandi_lama: '7890', sandi_baru: 'rahasia-baru' }, token).data.token;
  assert.equal(env.call('anggota.ubah', { hp: '081111111111' }, t2).code, 'DUPLIKAT');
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
  const t2 = env.call('anggota.gantiSandi', { sandi_lama: '7890', sandi_baru: 'rahasia-baru' }, token).data.token;
  assert.equal(env.call('anggota.ubah', { nama: 'Ani S.' }, t2).ok, true);
  assert.equal(env.call('anggota.saya', {}, t2).data.wajib_persetujuan, false);
});

// ---------- Admin (tahap 5a) ----------

function siapAdmin() {
  const env = siap();
  const daftar = (nama, hp, ekstra) => env.call('anggota.daftar', {
    ...DAFTAR_OK, nama, hp, email: hp + '@x.id', ...(ekstra || {}),
  }).data.no_anggota;
  const no = {
    pusat: daftar('Ana Pusat', '081200000001'),
    kota: daftar('Beni Kota', '081200000002'),
    kec: daftar('Caca Kecamatan', '081200000003'),
    seribu: daftar('Dodi Seribu', '081200000004', {
      npsn: '', nama_sekolah: 'SD Pulau Indah', wilayah_sudin: 'Kepulauan Seribu', kecamatan: 'Kepulauan Seribu Utara',
    }),
    manual: daftar('Eka Manual', '081200000005', {
      npsn: '', nama_sekolah: 'SD Bintang Gambir', wilayah_sudin: 'Jakarta Pusat Wilayah I', kecamatan: 'Gambir',
    }),
  };
  // Admin pusat pertama dari editor
  const awal = env.ctx.admin_buat_(null, { username: no.pusat, peran: 'pusat' });
  const masuk = (username, sandi) => {
    const r = env.call('admin.login', { username, sandi });
    assert.equal(r.ok, true, r.error);
    const g = env.call('admin.gantiSandi', { sandi_lama: sandi, sandi_baru: 'sandi-admin-' + username.slice(-3) }, r.data.token);
    assert.equal(g.ok, true, g.error);
    return g.data.token;
  };
  return { env, no, awal, masuk };
}

test('admin: sandi sementara acak dan wajib diganti', () => {
  const { env, no, awal } = siapAdmin();
  assert.equal(awal.sandi_sementara.length, 8);
  assert.notEqual(env.ctx.sandiSementara(8), env.ctx.sandiSementara(8));
  const r = env.call('admin.login', { username: no.pusat.toLowerCase(), sandi: awal.sandi_sementara });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.data.profil.wajib_ganti_sandi, true);
  assert.equal(env.call('admin.daftarAdmin', {}, r.data.token).code, 'WAJIB_GANTI_SANDI');
  assert.equal(env.call('admin.gantiSandi', { sandi_lama: awal.sandi_sementara, sandi_baru: 'pendek' }, r.data.token).ok, false);
  const g = env.call('admin.gantiSandi', { sandi_lama: awal.sandi_sementara, sandi_baru: 'sandi-baru-123' }, r.data.token);
  assert.equal(g.ok, true, g.error);
  assert.equal(env.call('admin.saya', {}, r.data.token).code, 'SESI'); // token lama batal
  assert.equal(env.call('admin.daftarAdmin', {}, g.data.token).ok, true);
  // Login anggota dan admin terpisah
  assert.equal(env.call('admin.login', { username: no.kota, sandi: '0002' }).code, 'LOGIN_GAGAL');
});

test('admin: jenjang pembuatan akun dan daftar admin', () => {
  const { env, no, masuk, awal } = siapAdmin();
  const tPusat = masuk(no.pusat, awal.sandi_sementara);

  assert.equal(env.call('admin.buatAdmin', { username: no.kec, peran: 'kecamatan', kecamatan: 'Gambir' }, tPusat).code, 'AKSES');
  assert.equal(env.call('admin.buatAdmin', { username: 'KKGK-2026-99999-0', peran: 'kota', wilayah_sudin: 'Jakarta Pusat Wilayah I' }, tPusat).ok, false);
  const kota = env.call('admin.buatAdmin', { username: no.kota, peran: 'kota', wilayah_sudin: 'jakarta pusat wilayah i' }, tPusat);
  assert.equal(kota.ok, true, kota.error);
  assert.equal(env.call('admin.buatAdmin', { username: no.kota, peran: 'kota', wilayah_sudin: 'Kepulauan Seribu' }, tPusat).code, 'DUPLIKAT');

  const tKota = masuk(no.kota, kota.data.sandi_sementara);
  assert.equal(env.call('admin.buatAdmin', { username: no.kec, peran: 'kota', wilayah_sudin: 'Kepulauan Seribu' }, tKota).code, 'AKSES');
  const kec = env.call('admin.buatAdmin', { username: no.kec, peran: 'kecamatan', kecamatan: 'gambir' }, tKota);
  assert.equal(kec.ok, true, kec.error);

  const lihatPusat = env.call('admin.daftarAdmin', {}, tPusat).data;
  assert.equal(lihatPusat.length, 3);
  assert.equal(lihatPusat.find((a) => a.username === no.kota).boleh_kelola, true);
  assert.equal(lihatPusat.find((a) => a.username === no.kec).boleh_kelola, false); // kecamatan dikelola admin kota
  assert.equal(lihatPusat[0].hash_sandi, undefined);
  const lihatKota = env.call('admin.daftarAdmin', {}, tKota).data;
  assert.deepEqual(lihatKota.map((a) => a.username).sort(), [no.kota, no.kec].sort());

  const tKec = masuk(no.kec, kec.data.sandi_sementara);
  assert.equal(env.call('admin.daftarAdmin', {}, tKec).data.length, 1);
  assert.equal(env.call('admin.cariAnggota', { q: '' }, tKec).code, 'AKSES');
});

test('admin: kelola anggota sesuai wilayah, reset sandi membatalkan sesi', () => {
  const { env, no, masuk, awal } = siapAdmin();
  const tPusat = masuk(no.pusat, awal.sandi_sementara);
  const kota = env.call('admin.buatAdmin', { username: no.kota, peran: 'kota', wilayah_sudin: 'Jakarta Pusat Wilayah I' }, tPusat).data;
  const tKota = masuk(no.kota, kota.sandi_sementara);

  // Lingkup: admin kota tidak melihat anggota Kepulauan Seribu
  const cariKota = env.call('admin.cariAnggota', { q: '' }, tKota).data;
  assert.equal(cariKota.total, 4);
  assert.ok(!cariKota.hasil.some((a) => a.no_anggota === no.seribu));
  assert.equal(cariKota.hasil[0].hp.startsWith('08'), true); // admin melihat HP
  assert.equal(env.call('admin.cariAnggota', { q: '' }, tPusat).data.total, 5);
  assert.equal(env.call('admin.cariAnggota', { q: '', hanya_manual: true }, tPusat).data.total, 2);
  assert.equal(env.call('admin.cariAnggota', { q: '081200000005' }, tKota).data.hasil[0].nama, 'Eka Manual');
  assert.equal(env.call('admin.resetSandiAnggota', { no_anggota: no.seribu }, tKota).code, 'AKSES');

  // Reset sandi anggota: sesi lama anggota batal, sandi sementara berlaku & wajib diganti
  const sesiEka = env.call('anggota.login', { no_anggota: no.manual, sandi: '0005' }).data.token;
  const reset = env.call('admin.resetSandiAnggota', { no_anggota: no.manual }, tKota);
  assert.equal(reset.ok, true, reset.error);
  assert.equal(env.call('anggota.saya', {}, sesiEka).code, 'SESI');
  assert.equal(env.call('anggota.login', { no_anggota: no.manual, sandi: '0005' }).ok, false);
  const loginBaru = env.call('anggota.login', { no_anggota: no.manual, sandi: reset.data.sandi_sementara });
  assert.equal(loginBaru.ok, true, loginBaru.error);
  assert.equal(loginBaru.data.wajib_ganti_sandi, true);

  // Koreksi sekolah manual → NPSN; di luar wilayah ditolak untuk admin kota
  const koreksi = env.call('admin.koreksiSekolah', { no_anggota: no.manual, npsn: '20100002' }, tKota);
  assert.equal(koreksi.ok, true, koreksi.error);
  assert.equal(koreksi.data.nama_sekolah, 'SD Islam Cideng');
  assert.equal(koreksi.data.input_manual, false);
  assert.equal(env.call('admin.koreksiSekolah', { no_anggota: no.manual, npsn: '99999999' }, tKota).ok, false);

  // Nonaktifkan: hilang dari pencarian publik, tidak bisa login
  env.call('admin.ubahStatusAnggota', { no_anggota: no.manual, status: 'nonaktif' }, tKota);
  assert.equal(env.call('anggota.cari', { q: 'Eka Manual' }).data.hasil.length, 0);
  assert.equal(env.call('anggota.login', { no_anggota: no.manual, sandi: reset.data.sandi_sementara }).code, 'NONAKTIF');
  env.call('admin.ubahStatusAnggota', { no_anggota: no.manual, status: 'aktif' }, tKota);
  assert.equal(env.call('anggota.cari', { q: 'Eka Manual' }).data.hasil.length, 1);

  // Semua tindakan tercatat
  const log = env.ctx.db_baca('log').rows.map((r) => r[2]);
  ['admin.buat', 'anggota.resetSandi', 'anggota.koreksiSekolah', 'anggota.ubahStatus'].forEach((a) => assert.ok(log.includes(a), a));
});

test('admin: reset & nonaktifkan admin bawahan, tidak bisa terhadap atasan/sesama pusat', () => {
  const { env, no, masuk, awal } = siapAdmin();
  const tPusat = masuk(no.pusat, awal.sandi_sementara);
  const kota = env.call('admin.buatAdmin', { username: no.kota, peran: 'kota', wilayah_sudin: 'Jakarta Pusat Wilayah I' }, tPusat).data;
  const tKota = masuk(no.kota, kota.sandi_sementara);
  const pusat2 = env.call('admin.buatAdmin', { username: no.kec, peran: 'pusat' }, tPusat);
  assert.equal(pusat2.ok, true, pusat2.error);

  assert.equal(env.call('admin.resetSandiAdmin', { username: no.pusat }, tKota).code, 'AKSES');
  assert.equal(env.call('admin.resetSandiAdmin', { username: no.kec }, tPusat).code, 'AKSES'); // sesama pusat
  assert.equal(env.call('admin.ubahStatusAdmin', { username: no.pusat, status: 'nonaktif' }, tPusat).code, 'AKSES'); // diri sendiri

  const r = env.call('admin.resetSandiAdmin', { username: no.kota }, tPusat);
  assert.equal(r.ok, true, r.error);
  assert.equal(env.call('admin.saya', {}, tKota).code, 'SESI');

  env.call('admin.ubahStatusAdmin', { username: no.kota, status: 'nonaktif' }, tPusat);
  assert.equal(env.call('admin.login', { username: no.kota, sandi: r.data.sandi_sementara }).code, 'NONAKTIF');
});

// ---------- Kegiatan (tahap 5b) ----------

function siapKegiatan() {
  const s = siapAdmin();
  const { env, no, masuk, awal } = s;
  const tPusat = masuk(no.pusat, awal.sandi_sementara);
  const kota = env.call('admin.buatAdmin', { username: no.kota, peran: 'kota', wilayah_sudin: 'Jakarta Pusat Wilayah I' }, tPusat).data;
  const tKota = masuk(no.kota, kota.sandi_sementara);
  const kec = env.call('admin.buatAdmin', { username: no.kec, peran: 'kecamatan', kecamatan: 'Gambir' }, tKota).data;
  const tKec = masuk(no.kec, kec.sandi_sementara);
  const hariIni = env.ctx.hariIniJakarta();
  const tgl = (n) => new Date(Date.parse(hariIni + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const isian = (ekstra) => ({
    judul: 'Pelatihan Pembelajaran Mendalam', tanggal_mulai: tgl(5), jenis: 'luring', tempat: 'SDN Gambir 01',
    jp: 8, narasumber: 'Dr. Narasumber', penandatangan_nama: 'Ketua KKGK', penandatangan_jabatan: 'Ketua', ...(ekstra || {}),
  });
  return { ...s, tPusat, tKota, tKec, tgl, isian };
}

test('kegiatan: validasi isian dan batas H-3', () => {
  const { env, tKota, tgl, isian } = siapKegiatan();
  const cek = (ekstra) => env.call('admin.ajukanKegiatan', isian(ekstra), tKota);
  assert.match(cek({ tanggal_mulai: tgl(1) }).error, /H-3/);
  assert.equal(cek({ tanggal_mulai: '2026-02-30' }).code, 'VALIDASI');
  assert.match(cek({ tanggal_selesai: tgl(4) }).error, /sebelum/);
  assert.match(cek({ tanggal_selesai: tgl(25) }).error, /14 hari/);
  assert.match(cek({ jenis: 'daring', tautan: 'zoom.us/123' }).error, /https/);
  assert.match(cek({ jenis: 'luring', tempat: '' }).error, /Tempat/);
  assert.match(cek({ jp: 0 }).error, /JP/);
  assert.match(cek({ penandatangan_nama: '' }).error, /penandatangan/);
  assert.equal(cek({ tanggal_mulai: tgl(3) }).ok, true); // tepat H-3 boleh
});

test('kegiatan: lingkup, verifikasi pusat, ajukan ulang setelah ditolak', () => {
  const { env, tPusat, tKota, tKec, tgl, isian } = siapKegiatan();
  const kKota = env.call('admin.ajukanKegiatan', isian(), tKota);
  assert.equal(kKota.ok, true, kKota.error);
  assert.match(kKota.data.id_kegiatan, /^KEG-\d{4}-0001$/);
  assert.equal(kKota.data.level, 'kota');
  assert.equal(kKota.data.status, 'diajukan');
  assert.equal(kKota.data.wilayah_sudin, 'Jakarta Pusat Wilayah I');
  const kKec = env.call('admin.ajukanKegiatan', isian({ judul: 'KKG Kecamatan Gambir', jenis: 'daring', tempat: '', tautan: 'https://meet.google.com/abc' }), tKec).data;
  assert.equal(kKec.level, 'kecamatan');
  assert.equal(kKec.kecamatan, 'Gambir');

  assert.equal(env.call('admin.daftarKegiatan', {}, tPusat).data.length, 2);
  assert.equal(env.call('admin.daftarKegiatan', {}, tKota).data.length, 2);
  assert.deepEqual(env.call('admin.daftarKegiatan', {}, tKec).data.map((k) => k.id_kegiatan), [kKec.id_kegiatan]);
  assert.equal(env.call('admin.daftarKegiatan', {}, tPusat).data[0].boleh_verifikasi, true);

  // Hanya pusat yang memverifikasi; tolak wajib alasan
  assert.equal(env.call('admin.verifikasiKegiatan', { id_kegiatan: kKec.id_kegiatan, keputusan: 'setujui' }, tKota).code, 'AKSES');
  assert.equal(env.call('admin.verifikasiKegiatan', { id_kegiatan: kKec.id_kegiatan, keputusan: 'tolak' }, tPusat).code, 'VALIDASI');
  const tolak = env.call('admin.verifikasiKegiatan', { id_kegiatan: kKec.id_kegiatan, keputusan: 'tolak', catatan: 'Lengkapi narasumber' }, tPusat);
  assert.equal(tolak.data.status, 'ditolak');

  // Admin kota tidak boleh mengubah kegiatan kecamatan; kecamatan memperbaiki → diajukan ulang
  assert.equal(env.call('admin.ubahKegiatan', { ...isian(), id_kegiatan: kKec.id_kegiatan }, tKota).code, 'AKSES');
  const ulang = env.call('admin.ubahKegiatan', { ...isian({ narasumber: 'Dr. A dan Dr. B' }), id_kegiatan: kKec.id_kegiatan }, tKec);
  assert.equal(ulang.ok, true, ulang.error);
  assert.equal(ulang.data.status, 'diajukan');

  const setuju = env.call('admin.verifikasiKegiatan', { id_kegiatan: kKec.id_kegiatan, keputusan: 'setujui' }, tPusat);
  assert.equal(setuju.data.status, 'disetujui');
  assert.equal(env.call('admin.ubahKegiatan', { ...isian(), id_kegiatan: kKec.id_kegiatan }, tKec).code, 'VALIDASI');
  assert.equal(env.call('admin.verifikasiKegiatan', { id_kegiatan: kKec.id_kegiatan, keputusan: 'tolak', catatan: 'lagi lagi' }, tPusat).code, 'VALIDASI');

  // Tercatat di log
  const log = env.ctx.db_baca('log').rows.map((r) => r[2]);
  ['kegiatan.ajukan', 'kegiatan.tolak', 'kegiatan.ubah', 'kegiatan.setujui'].forEach((a) => assert.ok(log.includes(a), a));
});

test('kegiatan: pusat langsung disetujui, agenda publik, pembatalan', () => {
  const { env, tPusat, tKota, tKec, tgl, isian } = siapKegiatan();
  const prov = env.call('admin.ajukanKegiatan', isian({ judul: 'Rakor Provinsi', tanggal_mulai: tgl(0) }), tPusat);
  assert.equal(prov.ok, true, prov.error); // pusat tidak terikat H-3
  assert.equal(prov.data.status, 'disetujui');
  assert.equal(prov.data.level, 'provinsi');
  env.call('admin.ajukanKegiatan', isian({ judul: 'Masih Diajukan Kota' }), tKota);
  const daring = env.call('admin.ajukanKegiatan', isian({ judul: 'Webinar Gambir', jenis: 'daring', tempat: '', tautan: 'https://zoom.us/j/1' }), tKec).data;
  env.call('admin.verifikasiKegiatan', { id_kegiatan: daring.id_kegiatan, keputusan: 'setujui' }, tPusat);

  const agenda = env.call('kegiatan.agenda').data;
  assert.deepEqual(agenda.map((k) => k.judul), ['Rakor Provinsi', 'Webinar Gambir']);
  assert.equal(agenda[1].tempat, 'Daring');
  assert.equal(agenda[1].tautan, undefined); // tautan tidak dibuka di agenda publik
  assert.equal(agenda[0].penandatangan_nama, undefined);

  // Kota tidak boleh membatalkan kegiatan kecamatan; kecamatan boleh, wajib alasan
  assert.equal(env.call('admin.batalkanKegiatan', { id_kegiatan: daring.id_kegiatan, alasan: 'x y z' }, tKota).code, 'AKSES');
  assert.equal(env.call('admin.batalkanKegiatan', { id_kegiatan: daring.id_kegiatan, alasan: '' }, tKec).code, 'VALIDASI');
  const batal = env.call('admin.batalkanKegiatan', { id_kegiatan: daring.id_kegiatan, alasan: 'Narasumber berhalangan' }, tKec);
  assert.equal(batal.data.status, 'dibatalkan');
  assert.deepEqual(env.call('kegiatan.agenda').data.map((k) => k.judul), ['Rakor Provinsi']);
});

// ---------- Daftar hadir (tahap 6) ----------

function siapHadir() {
  const s = siapKegiatan();
  const { env, tPusat, tKota, tgl, isian } = s;
  // Kegiatan daring 2 hari, mulai hari ini (pusat → langsung disetujui)
  const hariIni = env.call('admin.ajukanKegiatan', isian({
    judul: 'Webinar Hari Ini', tanggal_mulai: tgl(0), tanggal_selesai: tgl(1), jenis: 'daring', tempat: '', tautan: 'https://zoom.us/j/rahasia',
  }), tPusat).data;
  // Kegiatan kota H+5, disetujui → belum dibuka
  const nanti = env.call('admin.ajukanKegiatan', isian(), tKota).data;
  env.call('admin.verifikasiKegiatan', { id_kegiatan: nanti.id_kegiatan, keputusan: 'setujui' }, tPusat);
  // Kegiatan diajukan (belum disetujui)
  const belum = env.call('admin.ajukanKegiatan', isian({ judul: 'Belum Disetujui' }), tKota).data;
  return { ...s, hariIni, nanti, belum };
}

test('hadir: hanya terbuka pada hari kegiatan yang disetujui', () => {
  const { env, hariIni, nanti, belum } = siapHadir();
  const info = env.call('kehadiran.info', { id_kegiatan: hariIni.id_kegiatan }).data;
  assert.equal(info.buka, true);
  assert.equal(info.tautan, undefined); // tautan tidak dibuka sebelum absen
  assert.equal(info.penandatangan_nama, undefined);
  const infoNanti = env.call('kehadiran.info', { id_kegiatan: nanti.id_kegiatan }).data;
  assert.equal(infoNanti.buka, false);
  assert.match(infoNanti.alasan, /baru dibuka/);
  assert.equal(env.call('kehadiran.info', { id_kegiatan: belum.id_kegiatan }).code, 'TUTUP');
  assert.equal(env.call('kehadiran.hadir', { id_kegiatan: nanti.id_kegiatan, no_anggota: 'x' }).code, 'TUTUP');
  assert.equal(env.call('kehadiran.info', { id_kegiatan: 'KEG-1999-9999' }).ok, false);
});

test('hadir: anggota konfirmasi lalu tercatat sekali per hari, tautan daring setelah absen', () => {
  const { env, no, hariIni } = siapHadir();
  const id = hariIni.id_kegiatan;
  const cek = env.call('kehadiran.cekAnggota', { id_kegiatan: id, no_anggota: no.manual.toLowerCase() });
  assert.equal(cek.ok, true, cek.error);
  assert.equal(cek.data.nama, 'Eka Manual');
  assert.equal(cek.data.unit_kerja, 'SD Bintang Gambir');
  assert.equal(cek.data.hp, undefined);
  assert.equal(cek.data.sudah_hadir, false);
  assert.equal(env.call('kehadiran.cekAnggota', { id_kegiatan: id, no_anggota: 'KKGK-2026-99999-0' }).code, 'VALIDASI');

  const h = env.call('kehadiran.hadir', { id_kegiatan: id, no_anggota: no.manual });
  assert.equal(h.ok, true, h.error);
  assert.equal(h.data.tautan, 'https://zoom.us/j/rahasia');
  assert.equal(env.call('kehadiran.hadir', { id_kegiatan: id, no_anggota: no.manual }).code, 'SUDAH_HADIR');
  assert.equal(env.call('kehadiran.cekAnggota', { id_kegiatan: id, no_anggota: no.manual }).data.sudah_hadir, true);

  // Non-anggota: wajib persetujuan & email, sekali per hari per email
  const non = { nama: 'Tamu Contoh', unit_kerja: 'SD Tamu', email: 'Tamu@X.id', persetujuan: true };
  assert.equal(env.call('kehadiran.hadir', { id_kegiatan: id, non_anggota: { ...non, persetujuan: false } }).code, 'VALIDASI');
  assert.equal(env.call('kehadiran.hadir', { id_kegiatan: id, non_anggota: { ...non, email: '' } }).code, 'VALIDASI');
  assert.equal(env.call('kehadiran.hadir', { id_kegiatan: id, non_anggota: non }).ok, true);
  assert.equal(env.call('kehadiran.hadir', { id_kegiatan: id, non_anggota: { ...non, email: 'tamu@x.id' } }).code, 'SUDAH_HADIR');

  const t = env.ctx.db_baca('kehadiran');
  assert.equal(t.rows.filter((r) => !env.ctx.db_barisKosong(r)).length, 2);
  assert.equal(t.rows[0][t.kol.tanggal_sesi], env.ctx.hariIniJakarta());
});

test('hadir: rekap sesuai lingkup admin dan hapus kehadiran tidak sah', () => {
  const { env, no, hariIni, tPusat, tKota } = siapHadir();
  const id = hariIni.id_kegiatan;
  env.call('kehadiran.hadir', { id_kegiatan: id, no_anggota: no.manual });
  env.call('kehadiran.hadir', { id_kegiatan: id, no_anggota: no.seribu });
  env.call('kehadiran.hadir', { id_kegiatan: id, non_anggota: { nama: 'Tamu', unit_kerja: 'SD Tamu', email: 't@x.id', persetujuan: true } });

  // Kegiatan provinsi: admin kota tidak boleh melihat rekapnya
  assert.equal(env.call('admin.rekapKehadiran', { id_kegiatan: id }, tKota).code, 'AKSES');
  const rekap = env.call('admin.rekapKehadiran', { id_kegiatan: id }, tPusat);
  assert.equal(rekap.ok, true, rekap.error);
  assert.equal(rekap.data.total, 3);
  assert.equal(rekap.data.per_hari[env.ctx.hariIniJakarta()], 3);
  assert.equal(rekap.data.boleh_hapus, true);
  const eka = rekap.data.daftar.find((d) => d.no_anggota === no.manual);
  assert.equal(eka.nama, 'Eka Manual');
  assert.equal(eka.jenis, 'anggota');
  assert.equal(rekap.data.daftar.find((d) => d.jenis === 'non-anggota').email, 't@x.id');

  assert.equal(env.call('admin.hapusKehadiran', { id_kegiatan: id, tanggal_sesi: env.ctx.hariIniJakarta(), no_anggota: no.seribu, alasan: '' }, tPusat).code, 'VALIDASI');
  const hapus = env.call('admin.hapusKehadiran', { id_kegiatan: id, tanggal_sesi: env.ctx.hariIniJakarta(), no_anggota: no.seribu, alasan: 'Diabsenkan orang lain' }, tPusat);
  assert.equal(hapus.ok, true, hapus.error);
  assert.equal(env.call('admin.rekapKehadiran', { id_kegiatan: id }, tPusat).data.total, 2);
  // Setelah dihapus, orangnya bisa absen sendiri lagi
  assert.equal(env.call('kehadiran.hadir', { id_kegiatan: id, no_anggota: no.seribu }).ok, true);
  assert.ok(env.ctx.db_baca('log').rows.some((r) => r[2] === 'kehadiran.hapus'));
});

// ---------- Sertifikat (tahap 7) ----------

const PNG_KECIL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

function siapSertifikat() {
  const s = siapHadir();
  const { env, no, hariIni, tPusat } = s;
  const id = hariIni.id_kegiatan; // 2 hari: hari ini & besok
  // Eka hadir di kedua hari, Dodi hanya hari pertama
  env.call('kehadiran.hadir', { id_kegiatan: id, no_anggota: no.manual });
  env.call('kehadiran.hadir', { id_kegiatan: id, no_anggota: no.seribu });
  const besok = s.tgl(1);
  env.ctx.db_tambah('kehadiran', { id_kegiatan: id, tanggal_sesi: besok, no_anggota: no.manual, waktu_absen: new Date() });
  const geser = () => { // jadikan kegiatan sudah lewat: mundurkan semua tanggal 3 hari
    const mundur = (t) => s.tgl(Math.round((env.ctx.hariDariTanggal(t) - env.ctx.hariDariTanggal(env.ctx.hariIniJakarta()))) - 3);
    const tk = env.ctx.db_baca('kegiatan');
    const k = env.ctx.kegiatan_temukan_(tk, id);
    env.ctx.db_ubah(tk, k.noBaris, { tanggal_mulai: s.tgl(-3), tanggal_selesai: s.tgl(-2) });
    const th = env.ctx.db_baca('kehadiran');
    th.rows.forEach((r, i) => env.ctx.db_ubah(th, i + 2, { tanggal_sesi: mundur(r[th.kol.tanggal_sesi]) }));
  };
  const tEka = env.call('anggota.login', { no_anggota: no.manual, sandi: '0005' }).data.token;
  const tDodi = env.call('anggota.login', { no_anggota: no.seribu, sandi: '0004' }).data.token;
  return { ...s, id, geser, tEka, tDodi, tPusat };
}

test('sertifikat: syarat selesai, hadir semua hari, dan tanda tangan', () => {
  const { env, id, geser, tEka, tDodi, tPusat, tKota } = siapSertifikat();
  let r = env.call('anggota.riwayat', {}, tEka);
  assert.equal(r.ok, true, r.error);
  assert.equal(r.data.length, 1);
  assert.equal(r.data[0].status_sertifikat, 'belum_selesai');
  assert.equal(r.data[0].hari_hadir, 2);
  assert.equal(env.call('anggota.sertifikat', { id_kegiatan: id }, tEka).code, 'VALIDASI');

  geser();
  assert.equal(env.call('anggota.riwayat', {}, tEka).data[0].status_sertifikat, 'menunggu_ttd');
  assert.equal(env.call('anggota.riwayat', {}, tDodi).data[0].status_sertifikat, 'tidak_lengkap');

  // Unggah tanda tangan: hanya penyelenggara/pusat, hanya PNG
  assert.equal(env.call('admin.unggahTtd', { id_kegiatan: id, png: PNG_KECIL }, tKota).code, 'AKSES');
  assert.equal(env.call('admin.unggahTtd', { id_kegiatan: id, png: 'data:image/png;base64,AAAA' }, tPusat).code, 'VALIDASI');
  assert.equal(env.call('admin.unggahTtd', { id_kegiatan: id, png: 'data:image/jpeg;base64,AAAA' }, tPusat).code, 'VALIDASI');
  const u = env.call('admin.unggahTtd', { id_kegiatan: id, png: PNG_KECIL }, tPusat);
  assert.equal(u.ok, true, u.error);
  assert.equal(env.call('admin.lihatTtd', { id_kegiatan: id }, tPusat).data.ttd, PNG_KECIL);
  assert.equal(env.call('admin.daftarKegiatan', {}, tPusat).data.find((k) => k.id_kegiatan === id).ada_ttd, true);
  assert.equal(env.call('kehadiran.info', { id_kegiatan: id }).data.ttd_file_id, undefined);
  // Ganti tanda tangan: berkas lama dibuang ke sampah
  env.call('admin.unggahTtd', { id_kegiatan: id, png: PNG_KECIL }, tPusat);
  assert.equal(env.ctx.DriveApp._files.get('file1').trashed, true);

  const s1 = env.call('anggota.sertifikat', { id_kegiatan: id }, tEka);
  assert.equal(s1.ok, true, s1.error);
  assert.match(s1.data.kode, /^SRT-\d{4}-[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(s1.data.nama, 'Eka Manual');
  assert.equal(s1.data.ttd, PNG_KECIL);
  assert.equal(s1.data.hp, undefined);
  // Unduhan berikutnya: kode sama, tidak menambah baris
  assert.equal(env.call('anggota.sertifikat', { id_kegiatan: id }, tEka).data.kode, s1.data.kode);
  assert.equal(env.ctx.db_baca('sertifikat').rows.length, 1);
  assert.equal(env.call('anggota.riwayat', {}, tEka).data[0].kode, s1.data.kode);
  assert.match(env.call('anggota.sertifikat', { id_kegiatan: id }, tDodi).error, /semua hari/);
  assert.equal(env.call('anggota.riwayat', {}).code, 'SESI');

  // Verifikasi publik
  const v = env.call('sertifikat.verifikasi', { kode: ' ' + s1.data.kode.toLowerCase() + ' ' });
  assert.equal(v.data.sah, true);
  assert.equal(v.data.nama, 'Eka Manual');
  assert.equal(v.data.jp, s1.data.jp);
  assert.equal(v.data.no_anggota, undefined);
  assert.equal(env.call('sertifikat.verifikasi', { kode: 'SRT-2026-ZZZZZZ' }).data.sah, false);
  assert.equal(env.call('sertifikat.verifikasi', { kode: '=1+1' }).data.sah, false);
  // Nama dikoreksi → sertifikat & verifikasi ikut benar
  const ta = env.ctx.db_baca('anggota');
  const a = env.ctx.anggota_temukan_(ta, s1.data.no_anggota);
  env.ctx.db_ubah(ta, a.noBaris, { nama: 'Eka Manual, S.Pd.' });
  assert.equal(env.call('sertifikat.verifikasi', { kode: s1.data.kode }).data.nama, 'Eka Manual, S.Pd.');
});

// ---------- Dasbor rekap (tahap 8) ----------

test('rekap: angka per lingkup pusat, kota, dan kecamatan', () => {
  const { env, no, hariIni, nanti, tPusat, tKota, tKec } = siapHadir();
  const id = hariIni.id_kegiatan;
  env.call('kehadiran.hadir', { id_kegiatan: id, no_anggota: no.manual });
  env.call('kehadiran.hadir', { id_kegiatan: id, no_anggota: no.seribu });
  env.call('kehadiran.hadir', { id_kegiatan: id, non_anggota: { nama: 'Tamu', unit_kerja: 'SD Tamu', email: 't@x.id', persetujuan: true } });
  const tahun = Number(hariIni.tanggal_mulai.slice(0, 4));
  const tahunSama = nanti.tanggal_mulai.slice(0, 4) === hariIni.tanggal_mulai.slice(0, 4);

  const p = env.call('admin.rekap', { tahun }, tPusat);
  assert.equal(p.ok, true, p.error);
  const bp = Object.fromEntries(p.data.baris.map((b) => [b.kunci, b]));
  assert.deepEqual(Object.keys(bp).sort(), ['__provinsi', 'jakarta pusat wilayah i', 'kepulauan seribu']);
  assert.equal(p.data.ringkas.anggota_aktif, 5);
  assert.equal(p.data.ringkas.anggota_ikut, 2);
  assert.equal(p.data.ringkas.kehadiran, 3);
  assert.equal(p.data.ringkas.non_anggota, 1);
  assert.equal(p.data.ringkas.peserta_unik, 3);
  assert.equal(bp['jakarta pusat wilayah i'].anggota_aktif, 4);
  assert.equal(bp['jakarta pusat wilayah i'].anggota_manual, 1);
  assert.equal(bp['jakarta pusat wilayah i'].anggota_ikut, 1);
  assert.equal(bp['kepulauan seribu'].anggota_ikut, 1);
  assert.equal(bp.__provinsi.kegiatan, 1);
  assert.equal(bp.__provinsi.kehadiran, 3);
  assert.equal(bp.__provinsi.jp, 8);
  if (tahunSama) {
    assert.equal(bp['jakarta pusat wilayah i'].kegiatan, 1);
    assert.equal(bp['jakarta pusat wilayah i'].kegiatan_menunggu, 1);
  }
  assert.equal(p.data.per_bulan.reduce((a, b) => a + b, 0), 3);
  assert.ok(p.data.tahun_tersedia.includes(tahun));

  // Kota: per kecamatan + baris tingkat kota; anggota Kepulauan Seribu & kegiatan provinsi tidak masuk
  const k = env.call('admin.rekap', { tahun }, tKota).data;
  const bk = Object.fromEntries(k.baris.map((b) => [b.kunci, b]));
  assert.equal(k.ringkas.anggota_aktif, 4);
  assert.equal(k.ringkas.kehadiran, 0);
  assert.equal(bk.gambir.anggota_aktif, 4);
  assert.equal(bk.gambir.anggota_ikut, 1); // ikut pelatihan provinsi tetap dihitung sebagai partisipasi
  if (tahunSama) assert.equal(bk.__kota.kegiatan, 1);

  // Kecamatan: hanya kecamatannya
  const c = env.call('admin.rekap', { tahun }, tKec).data;
  assert.deepEqual(c.baris.map((b) => b.kunci), ['gambir']);
  assert.equal(c.ringkas.anggota_aktif, 4);
  assert.equal(c.ringkas.kegiatan, 0);

  // Tahun lain kosong untuk angka tahunan, anggota aktif tetap
  const lalu = env.call('admin.rekap', { tahun: tahun - 1 }, tPusat).data;
  assert.equal(lalu.ringkas.kehadiran, 0);
  assert.equal(lalu.ringkas.anggota_baru, 0);
  assert.equal(lalu.ringkas.anggota_aktif, 5);
  assert.equal(env.call('admin.rekap', { tahun: 1999 }, tPusat).code, 'VALIDASI');
  assert.equal(env.call('admin.rekap', {}).code, 'SESI');
});

// ---------- Verifikasi keanggotaan (tahap 4b) ----------

test('anggota.verifikasi: aktif tampil nama, nonaktif hanya status, tanpa HP/email', () => {
  const { env, no, tPusat } = siapKegiatan();
  const v = env.call('anggota.verifikasi', { no_anggota: ' ' + no.manual.toLowerCase() });
  assert.equal(v.ok, true, v.error);
  assert.equal(v.data.aktif, true);
  assert.equal(v.data.nama, 'Eka Manual');
  assert.equal(v.data.unit_kerja, 'SD Bintang Gambir');
  assert.equal(v.data.tahun_daftar, Number(no.manual.slice(5, 9)));
  assert.equal(v.data.hp, undefined);
  assert.equal(v.data.email, undefined);
  assert.equal(env.call('anggota.verifikasi', { no_anggota: 'KKGK-2026-1-0' }).data.format_salah, true);
  const urutBesar = 'KKGK-2026-99999-' + env.ctx.luhnCheckDigit('202699999');
  assert.deepEqual(env.call('anggota.verifikasi', { no_anggota: urutBesar }).data, { terdaftar: false, aktif: false, no_anggota: urutBesar });
  env.call('admin.ubahStatusAnggota', { no_anggota: no.manual, status: 'nonaktif' }, tPusat);
  const n = env.call('anggota.verifikasi', { no_anggota: no.manual }).data;
  assert.equal(n.terdaftar, true);
  assert.equal(n.aktif, false);
  assert.equal(n.nama, undefined);
});

// ---------- Impor pengurus (data contoh buatan) ----------

test('impor: pembersihan HP, email, dan kunci sekolah', () => {
  const { ctx } = buatLingkungan();
  assert.equal(ctx.impor_bersihHp('\\*081314846505'), '081314846505');
  assert.equal(ctx.impor_bersihHp('81,314,846,505'), '081314846505');
  assert.equal(ctx.impor_bersihHp('0857-1744-3925'), '085717443925');
  assert.equal(ctx.impor_bersihHp(81290829834), '081290829834');
  assert.equal(ctx.impor_bersihHp(0.085923553), null); // rusak oleh Excel
  assert.equal(ctx.impor_bersihHp(''), null);
  assert.equal(ctx.impor_bersihEmail(' Nama@Guru.SD.belajar.id '), 'nama@guru.sd.belajar.id');
  assert.equal(ctx.impor_bersihEmail('orang@gmail,com'), 'orang@gmail.com');
  assert.equal(ctx.impor_bersihEmail('derma. l29@x.id'), 'derma.l29@x.id');
  const k = ctx.impor_kunciSekolah;
  assert.equal(k('SDN Cideng 02'), k('SD NEGERI CIDENG 02 PAGI'));
  assert.equal(k('SDN Cideng 02 Pg.'), k('SDN Cideng 02'));
  assert.equal(k('SDS Darussalam'), k('SD DARUSSALAM'));
  assert.equal(k('SDN Kebon Kosong 01 Pagi '), k('SD NEGERI KEBON KOSONG 1'));
  assert.notEqual(k('SDN Cideng 02'), k('SDN Cideng 20'));
});

function lembarContoh(wilayah, baris) {
  return [
    ['"SUSUNAN KEPENGURUSAN KKGK SD"', '', '', '', '', '', '', '', '', ''],
    ['WILAYAH : ' + wilayah, '', '', '', '', '', '', '', '', ''],
    ['NO', 'JABATAN', 'NAMA LENGKAP', 'UNIT KERJA', 'MENGAJAR KELAS', 'NIP/NIKKI', 'NRK (jika ada)', 'NIK', 'NO HP', 'EMAIL BELAJAR ID'],
    ...baris.map((b, i) => [i + 1, b[0], b[1], b[2], '', '199901012020121001', '', '3171000000000001', b[3], b[4]]),
  ];
}

test('impor: urai sheet hanya kolom yang dibutuhkan, lewati baris kosong', () => {
  const { ctx } = buatLingkungan();
  const rek = ctx.impor_uraiSheet_(lembarContoh('KECAMATAN GAMBIR', [
    ['Ketua', 'Andi Contoh, S.Pd.', 'SDN Gambir 01', '081200000101', 'andi@x.id'],
    ['Wakil Ketua', '', '', '', ''],
    ['Pemandu Koding (jika ada)', '-', '', '', ''],
  ]), 'GAMBIR', 'BANK DATA CONTOH.xlsx');
  assert.equal(rek.length, 1);
  assert.equal(rek[0].nama, 'Andi Contoh, S.Pd.');
  assert.equal(rek[0].jabatan, 'Ketua');
  assert.equal(rek[0].wilayah_sumber, 'KECAMATAN GAMBIR');
  assert.equal(JSON.stringify(rek[0]).includes('3171000000000001'), false); // NIK tidak dibaca
  assert.equal(JSON.stringify(rek[0]).includes('199901012020121001'), false); // NIP tidak dibaca
});

test('impor: gabung orang sama, status, terapkan ke anggota, perbaikan manual', () => {
  const env = siap();
  env.call('anggota.daftar', DAFTAR_OK); // anggota lama, HP 081234567890
  const rek = [
    ...env.ctx.impor_uraiSheet_(lembarContoh('JAKARTA PUSAT 1', [
      ['Ketua', 'Ani Contoh', 'SDN Gambir 01 Pagi', '\\*0812-0000-0001', 'ani@x.id'],
      ['Sekretaris', 'Budi Contoh', 'SDN Gambir 01', '', ''],
      ['Bendahara', 'Caca Contoh', 'SD Tidak Ada', '081200000003', ''],
      ['Pemandu', 'Siti Aminah', 'SDN Gambir 01', '081234567890', ''],
      ['Pemandu', 'Dedi Contoh', 'SDN Gambir 01', 0.085923553, ''],
    ]), 'JP1', 'BANK DATA CONTOH.xlsx'),
    ...env.ctx.impor_uraiSheet_(lembarContoh('KECAMATAN GAMBIR', [
      ['Ketua', 'Budi Contoh, S.Pd.', 'SDN Gambir 01', '81,200,000,002', 'budi@x,id'],
      ['Wakil', 'Ani Contoh', 'SDN Gambir 01', '081200000001', ''],
    ]), 'GAMBIR', 'BANK DATA CONTOH.xlsx'),
  ];
  const hasil = env.ctx.impor_proses_(rek, env.ctx.ref_petaSekolah(), env.ctx.db_baca('anggota'));
  const st = (nama, sheet) => hasil.find((h) => h.nama.startsWith(nama) && h.sumber_sheet === sheet);
  assert.equal(st('Ani', 'JP1').status, 'SIAP');
  assert.equal(st('Ani', 'JP1').npsn, '20100001');
  assert.equal(st('Ani', 'JP1').hp, '081200000001');
  assert.equal(st('Ani', 'GAMBIR').status, 'GANDA');
  assert.equal(st('Budi', 'JP1').status, 'SIAP'); // HP diambil dari sheet GAMBIR
  assert.equal(st('Budi', 'JP1').hp, '081200000002');
  assert.equal(st('Budi', 'JP1').email, 'budi@x.id');
  assert.equal(st('Budi', 'GAMBIR').status, 'GANDA');
  assert.equal(st('Caca', 'JP1').status, 'SEKOLAH TIDAK COCOK');
  assert.equal(st('Siti', 'JP1').status, 'SUDAH ANGGOTA');
  assert.equal(st('Dedi', 'JP1').status, 'TANPA HP');

  env.ctx.impor_tulisStaging_(hasil);
  const r1 = env.ctx.terapkanImporPengurus();
  assert.equal(r1.dipindahkan, 2);
  const a = env.ctx.db_baca('anggota');
  const namaBaru = a.rows.filter((r) => !env.ctx.db_barisKosong(r)).map((r) => r[a.kol.nama]);
  assert.deepEqual(namaBaru.slice(1), ['Ani Contoh', 'Budi Contoh']);
  assert.equal(a.rows[1][a.kol.hp], '081200000001');

  // Perbaikan manual di sheet impor_pengurus lalu terapkan lagi
  const s = env.ctx.db_baca('impor_pengurus');
  const iCaca = s.rows.findIndex((r) => String(r[s.kol.nama]).startsWith('Caca'));
  env.ctx.db_ubah(s, iCaca + 2, { npsn: '20100002' });
  assert.equal(env.ctx.terapkanImporPengurus().dipindahkan, 1);
  assert.equal(env.ctx.terapkanImporPengurus().dipindahkan, 0); // aman diulang

  // Lanjut ke migrasi: semua pengurus baru mendapat nomor & aktif
  const m = env.ctx.lengkapiAnggotaManual();
  assert.equal(m.masalah.length, 0, m.masalah.join('\n'));
  assert.equal(m.diubah.length, 3);
  assert.equal(env.call('anggota.cari', { q: 'Caca Contoh' }).data.hasil[0].unit_kerja, 'SD Islam Cideng');
});

test('aksi tidak dikenal dan body rusak', () => {
  const env = siap();
  assert.equal(env.call('hapusSemua').code, 'AKSI');
  assert.equal(env.call('toString').code, 'AKSI');
  const rusak = JSON.parse(env.ctx.doPost({ postData: { contents: '{bukan json' } }).getContent());
  assert.equal(rusak.code, 'VALIDASI');
});

test('db: teks diawali = + - @ tidak ditulis sebagai rumus', () => {
  const env = siap();
  assert.equal(env.ctx.db_aman_('=IMPORTXML("http://x", A1)'), '\'=IMPORTXML("http://x", A1)');
  assert.equal(env.ctx.db_aman_('+62812'), "'+62812");
  assert.equal(env.ctx.db_aman_('Budi'), 'Budi');
  assert.equal(env.ctx.db_aman_('-'), '-');
  assert.equal(env.ctx.db_aman_(5), 5);
});
