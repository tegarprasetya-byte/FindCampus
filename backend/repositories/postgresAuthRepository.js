// PostgreSQL-only auth data access. Not wired into active MySQL controllers yet.
const { withTransaction } = require('../config/pgTransaction');

const USER_AUTH_COLUMNS = `
  id_user, nama, email, password, role, no_hp, kartu_identitas,
  email_terverifikasi, otp_hash, otp_expires, otp_percobaan, otp_dikirim,
  status_verifikasi, status_akun, menunggu_sejak, pengingat_dikirim, created_at
`;

async function findByEmail(pool, email) {
  const result = await pool.query(
    `SELECT ${USER_AUTH_COLUMNS} FROM public.users WHERE email = $1 LIMIT 1`,
    [email]
  );
  return result.rows[0] || null;
}

async function findById(pool, idUser) {
  const result = await pool.query(
    `SELECT ${USER_AUTH_COLUMNS} FROM public.users WHERE id_user = $1 LIMIT 1`,
    [idUser]
  );
  return result.rows[0] || null;
}

async function createPendingUser(client, user) {
  const result = await client.query(
    `INSERT INTO public.users
      (nama, email, password, role, kartu_identitas, email_terverifikasi,
       status_verifikasi, status_akun)
     VALUES ($1, $2, $3, $4, $5, FALSE, 'menunggu', 'aktif')
     RETURNING id_user, nama, email, role`,
    [user.nama, user.email, user.passwordHash, user.role, user.identityFile]
  );
  return result.rows[0];
}

async function updatePendingUser(client, user) {
  const result = await client.query(
    `UPDATE public.users
       SET nama = $1, password = $2, role = $3, kartu_identitas = $4,
           status_verifikasi = 'menunggu'
     WHERE id_user = $5 AND email_terverifikasi = FALSE AND role <> 'admin'
     RETURNING id_user, nama, email, role`,
    [user.nama, user.passwordHash, user.role, user.identityFile, user.idUser]
  );
  return result.rows[0] || null;
}

async function issueOtp(client, idUser, otpHash, ttlMinutes) {
  if (!Number.isInteger(ttlMinutes) || ttlMinutes < 1 || ttlMinutes > 30) {
    throw new RangeError('Masa berlaku OTP harus 1 sampai 30 menit.');
  }
  const result = await client.query(
    `UPDATE public.users
       SET otp_hash = $1,
           otp_expires = CURRENT_TIMESTAMP + ($2 * INTERVAL '1 minute'),
           otp_percobaan = 0,
           otp_dikirim = CURRENT_TIMESTAMP
     WHERE id_user = $3
     RETURNING id_user, email, nama`,
    [otpHash, ttlMinutes, idUser]
  );
  return result.rows[0] || null;
}

async function getOtpState(pool, email) {
  const result = await pool.query(
    `SELECT id_user, nama, email, role, email_terverifikasi, otp_hash,
            otp_expires, otp_percobaan, otp_dikirim, status_akun,
            CASE WHEN otp_dikirim IS NULL THEN NULL
                 ELSE FLOOR(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - otp_dikirim)))::integer
            END AS detik
       FROM public.users
      WHERE email = $1
      LIMIT 1`,
    [email]
  );
  return result.rows[0] || null;
}

async function incrementOtpAttempts(client, idUser, maxAttempts) {
  const result = await client.query(
    `UPDATE public.users
        SET otp_percobaan = otp_percobaan + 1
      WHERE id_user = $1 AND otp_percobaan < $2
      RETURNING otp_percobaan`,
    [idUser, maxAttempts]
  );
  return result.rows[0]?.otp_percobaan ?? null;
}

async function consumeRegistrationOtp(client, idUser, otpHash, maxAttempts) {
  const result = await client.query(
    `UPDATE public.users
        SET email_terverifikasi = TRUE,
            menunggu_sejak = CURRENT_TIMESTAMP,
            pengingat_dikirim = NULL,
            otp_hash = NULL,
            otp_expires = NULL,
            otp_percobaan = 0
      WHERE id_user = $1
        AND otp_hash = $2
        AND otp_expires >= CURRENT_TIMESTAMP
        AND otp_percobaan < $3
        AND email_terverifikasi = FALSE
      RETURNING id_user, nama, email, role`,
    [idUser, otpHash, maxAttempts]
  );
  return result.rows[0] || null;
}

async function resetPasswordWithOtp(client, idUser, otpHash, passwordHash, maxAttempts) {
  const result = await client.query(
    `UPDATE public.users
        SET password = $1,
            otp_hash = NULL,
            otp_expires = NULL,
            otp_percobaan = 0
      WHERE id_user = $2
        AND otp_hash = $3
        AND otp_expires >= CURRENT_TIMESTAMP
        AND otp_percobaan < $4
        AND email_terverifikasi = TRUE
        AND status_akun = 'aktif'
      RETURNING id_user`,
    [passwordHash, idUser, otpHash, maxAttempts]
  );
  return result.rows[0] || null;
}

async function withAuthTransaction(pool, callback) {
  return withTransaction(pool, callback);
}

module.exports = {
  findByEmail,
  findById,
  createPendingUser,
  updatePendingUser,
  issueOtp,
  getOtpState,
  incrementOtpAttempts,
  consumeRegistrationOtp,
  resetPasswordWithOtp,
  withAuthTransaction
};
