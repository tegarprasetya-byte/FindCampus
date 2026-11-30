const express = require('express');
const router = express.Router();
const masterController = require('../controllers/masterController');

/**
 * GET /api/master/kategori
 */
router.get('/kategori', masterController.getKategori);

/**
 * GET /api/master/lokasi
 */
router.get('/lokasi', masterController.getLokasi);

/**
 * GET /api/master/statistik  (publik, untuk halaman depan)
 */
router.get('/statistik', masterController.getStatistikPublik);

module.exports = router;