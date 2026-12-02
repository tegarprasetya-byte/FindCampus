// Pure report similarity helpers. This module intentionally has no database or environment-file dependencies.
const SKOR_KATEGORI = 40;
const SKOR_PER_KATA = 15;
const SKOR_KATA_MAKS = 45;
const SKOR_LOKASI = 20;
const SKOR_WAKTU = 15;
const BATAS_HARI = 7;
const SKOR_MINIMAL = 55;

const STOPWORDS = new Set([
  'yang','dan','di','ke','dari','ini','itu','dengan','untuk','pada','dalam','atau','adalah','ada','saya','aku',
  'kami','kita','anda','dia','mereka','nya','juga','sudah','telah','belum','masih','akan','bisa','dapat','saat',
  'ketika','karena','sebuah','suatu','para','oleh','sebagai','agar','supaya','jika','maka','namun','tetapi','tapi',
  'lagi','sangat','sekali','hanya','semua','setiap','tersebut','yaitu','yakni','seperti','antara','hingga','sampai',
  'sekitar','tadi','kemarin','hari','pagi','siang','sore','malam','lupa','hilang','ketinggalan','tertinggal',
  'jatuh','ditemukan','menemukan','temuan','barang','milik','punya','warna','berwarna','merk','merek','tipe',
  'ukuran','bagian','dekat','depan','belakang','samping','lantai','ruang','ruangan','gedung','area','sana','sini',
  'tolong','mohon','harap','segera','bila','apabila','kondisi','tidak','bukan','yg','dgn','utk','dr','krn',
  'sdh','blm','tdk','jam','pukul','tanggal','bulan','tahun','kampus','unila'
]);

function ekstrakKataKunci(...teks) {
  const set = new Set();
  teks.filter(Boolean).forEach((value) => {
    String(value).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).forEach((word) => {
      if (word.length >= 3 && !STOPWORDS.has(word)) set.add(word);
    });
  });
  return set;
}

function keWaktuMs(value) {
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

function hitungSkor(a, b) {
  let score = 0;
  if (a.id_kategori && a.id_kategori === b.id_kategori) score += SKOR_KATEGORI;
  const wordsA = ekstrakKataKunci(a.nama_barang, a.deskripsi);
  const wordsB = ekstrakKataKunci(b.nama_barang, b.deskripsi);
  let common = 0;
  wordsA.forEach((word) => { if (wordsB.has(word)) common += 1; });
  score += Math.min(SKOR_KATA_MAKS, common * SKOR_PER_KATA);
  if (a.id_lokasi && a.id_lokasi === b.id_lokasi) score += SKOR_LOKASI;
  const timeA = keWaktuMs(a.waktu);
  const timeB = keWaktuMs(b.waktu);
  if (timeA !== null && timeB !== null && Math.abs(timeA - timeB) <= BATAS_HARI * 86400000) score += SKOR_WAKTU;
  return score;
}

module.exports = { hitungSkor, ekstrakKataKunci, SKOR_MINIMAL };
