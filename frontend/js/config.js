// Cloudflare Workers staging API for the migration preview.
// Keep local development same-origin when explicitly overridden.
window.FINDCAMPUS_API_URL = (window.FINDCAMPUS_API_URL || 'https://findcampus-api-staging.tegarsnpmb.workers.dev').replace(/\/$/, '');
