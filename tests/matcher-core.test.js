const test = require('node:test');
const assert = require('node:assert/strict');
const { hitungSkor, ekstrakKataKunci, SKOR_MINIMAL } = require('../backend/utils/matcherCore');

test('extracts meaningful keywords and removes Indonesian stopwords', () => {
  const words = ekstrakKataKunci('Dompet hitam tertinggal di gedung FEB');
  assert.deepEqual([...words].sort(), ['dompet', 'feb', 'hitam']);
});

test('scores same category, location, matching words and nearby time', () => {
  const a = { id_kategori: 2, id_lokasi: 3, nama_barang: 'Dompet kulit hitam', deskripsi: 'Ada gantungan kunci', waktu: '2026-12-01T10:00:00Z' };
  const b = { id_kategori: 2, id_lokasi: 3, nama_barang: 'Dompet hitam', deskripsi: 'Kulit dan gantungan', waktu: '2026-12-03T10:00:00Z' };
  assert.equal(hitungSkor(a, b), 120);
});

test('does not award time score for invalid dates', () => {
  assert.equal(hitungSkor({ waktu: 'invalid' }, { waktu: 'also-invalid' }), 0);
});

test('exports the matching threshold used by report suggestions', () => {
  assert.equal(SKOR_MINIMAL, 55);
});
