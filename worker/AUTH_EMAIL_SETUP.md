# FindCampus Worker — authentication email setup

The Worker implements these public auth routes:

- `POST /api/auth/daftar` — multipart fields: `nama`, `email`, `password`, `tipe`, `kartu`
- `POST /api/auth/verifikasi-otp` — JSON: `email`, `kode`
- `POST /api/auth/kirim-ulang-otp` — JSON: `email`
- `POST /api/auth/lupa-password` — JSON: `email`
- `POST /api/auth/reset-password` — JSON: `email`, `kode`, `password_baru`

## Required Cloudflare Worker bindings

Configure these in **Workers & Pages → findcampus-api-staging → Settings → Variables and Secrets**:

| Name | Type | Purpose |
|---|---|---|
| `BREVO_API_KEY` | Secret | Brevo API key for transactional email delivery |
| `EMAIL_FROM` | Variable (text) | Verified sender in Brevo, e.g. `FindCampus <no-reply@your-verified-domain.example>` |

The sender address must be added and verified in Brevo before real email delivery. The Worker calls Brevo's transactional email endpoint (`POST https://api.brevo.com/v3/smtp/email`) and sends the API key in the `api-key` header. Do not use an unverified or guessed sender address. Do not commit the API key or paste it into GitHub source.

The Worker intentionally returns HTTP 503 for registration/resend when email delivery is not configured. Password-recovery requests retain a generic response to avoid revealing whether an email address belongs to an account.

## OTP safeguards

- OTP is six digits and only its SHA-256 digest is stored.
- OTP lifetime: 10 minutes.
- Resend cooldown: 60 seconds, enforced by a database row lock.
- Maximum incorrect attempts: 5.
- Verification and password replacement consume the OTP atomically.
- Identity-card uploads use the private `findcampus-private-evidence` bucket.
- Registration email verification does not approve the identity card; the account remains pending Admin review.
- Password recovery uses the same one-time OTP state but is restricted to active, email-verified, non-admin accounts.

Never expose `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, or `BREVO_API_KEY` to frontend code.
