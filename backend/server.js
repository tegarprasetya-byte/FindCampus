const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
require('dotenv').config();

const authRoutes = require('./routes/authRoutes');
const masterRoutes = require('./routes/masterRoutes');
const laporanRoutes = require('./routes/laporanRoutes');
const klaimRoutes = require('./routes/klaimRoutes');
const notifikasiRoutes = require('./routes/notifikasiRoutes');
const chatRoutes = require('./routes/chatRoutes');
const adminRoutes = require('./routes/adminRoutes');
const profilRoutes = require('./routes/profilRoutes');
const chatSocket = require('./sockets/chatSocket');
const initCronArchiver = require('./utils/cronArchiver');
const initCronAntrean = require('./utils/cronAntrean');

const app = express();
const server = http.createServer(app);
const ngrokMode = process.env.NGROK_MODE === '1';
const sameHost = (req) => {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    return ['http:', 'https:'].includes(parsed.protocol) && parsed.host === req.headers.host;
  } catch { return false; }
};
const io = socketIo(server, ngrokMode ? { allowRequest: (req, cb) => cb(null, sameHost(req)) } : {});

if (ngrokMode) {
  // Ngrok forwards HTTPS to the local HTTP server.
  app.set('trust proxy', 'loopback');
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    if (!sameHost(req)) return res.status(403).json({ success: false, message: 'Origin tidak diizinkan.' });
    next();
  });
} else {
  app.use(cors({ origin: true, credentials: true }));
}
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Hanya foto barang yang publik. Kartu identitas & bukti klaim ada di folder /private (tidak di-serve statis).
const uploadsDir = process.env.VERCEL ? '/tmp/uploads' : path.join(__dirname, '../uploads');
app.use('/uploads', express.static(uploadsDir));
// index:false supaya alamat "/" tidak otomatis membuka index.html (halaman login). "/" diarahkan ke landing.html di bawah.
app.use(express.static(path.join(__dirname, '../frontend'), { index: false }));

app.use('/api/auth', authRoutes);
app.use('/api/master', masterRoutes);
app.use('/api/laporan', laporanRoutes);
app.use('/api/klaim', klaimRoutes);
app.use('/api/notifikasi', notifikasiRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/profil', profilRoutes);

chatSocket(io);
initCronArchiver();
initCronAntrean();

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'Endpoint API tidak ditemukan.' });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/landing.html'));
});

// Penanganan error terakhir (JSON rusak, dsb.)
app.use((err, req, res, next) => {
  console.error('[Server Error]', err.message);
  res.status(err.status || 500).json({ success: false, message: err.status === 400 ? 'Permintaan tidak valid.' : 'Terjadi kesalahan pada server.' });
});

const PORT = process.env.PORT || 3000;
if (!process.env.VERCEL) {
  server.listen(PORT, ...(ngrokMode ? ['127.0.0.1'] : []), () => {
    console.log('================================================');
    console.log(` Server FindCampus Berjalan di Port ${PORT}`);
    console.log(` URL Server : http://localhost:${PORT}`);
    if (ngrokMode) console.log(` Jalankan terminal lain: ngrok http ${PORT}`);
    console.log('================================================');
  });
}

module.exports = app;