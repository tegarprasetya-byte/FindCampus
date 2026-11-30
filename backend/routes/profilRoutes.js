const express = require('express');
const router = express.Router();
const profil = require('../controllers/profilController');
const verifyToken = require('../middleware/authMiddleware');
const { gambarProfil } = require('../middleware/uploadMiddleware');

router.use(verifyToken);

// Profil milik sendiri (rute tetap harus di atas '/:id')
router.get('/saya', profil.getProfilSaya);
router.put('/saya', profil.updateProfilSaya);
router.post('/foto', gambarProfil, profil.uploadFoto);
router.delete('/foto', profil.resetFoto);
router.post('/latar', gambarProfil, profil.uploadLatar);
router.put('/latar', profil.pilihLatarPreset);
router.delete('/latar', profil.resetLatar);

// Profil publik terbatas milik pengguna lain
router.get('/:id', profil.getProfilPublik);

module.exports = router;
