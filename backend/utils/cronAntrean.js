const cron = require('node-cron');
const { kirimPengingatAntrean } = require('./antrean');

const initCronAntrean = () => {
  // Setiap 10 menit
  cron.schedule('*/10 * * * *', async () => {
    try {
      const t = await kirimPengingatAntrean();
      if (t.akun || t.laporan || t.klaim) {
        console.log(`[Cron] Pengingat antrean terkirim. Akun: ${t.akun}, laporan: ${t.laporan}, klaim: ${t.klaim}`);
      }
    } catch (error) {
      console.error('[Cron Error] Pengingat antrean gagal:', error.message);
    }
  });
};

module.exports = initCronAntrean;
