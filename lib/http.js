import crypto from 'node:crypto';

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}

export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export function requirePin(req, res) {
  const expected = process.env.CHECKIN_PIN;
  if (!expected) { send(res, 500, { error: 'CHECKIN_PIN is not set on the server.' }); return false; }
  const given = String(req.headers['x-checkin-pin'] || '');
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  if (!crypto.timingSafeEqual(a, b)) { send(res, 401, { error: 'Wrong PIN.' }); return false; }
  return true;
}

export const clean = (v, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Ticket codes avoid look-alike characters (0/O, 1/I/L).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newTicketId() {
  const bytes = crypto.randomBytes(6);
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return `GROW-${s}`;
}

export function handleError(res, err) {
  console.error('Google Sheets error:', err?.response?.status, JSON.stringify(err?.response?.data || err?.message));
  send(res, 500, { error: err.message?.includes('not configured') ? err.message : 'Something went wrong talking to Google Sheets. Please try again. (Organisers: open /api/health?pin=YOUR_PIN to see why.)' });
}

// Code in the venue QR link (/?checkin=CODE). Derived from CHECKIN_PIN so there is nothing
// extra to configure; changing the PIN changes the code. The PIN itself is never exposed.
export function venueCode() {
  const pin = process.env.CHECKIN_PIN;
  if (!pin) return '';
  return crypto.createHmac('sha256', pin).update('grow-venue-checkin').digest('base64url').slice(0, 10);
}
export function isVenueCode(given) {
  const expected = venueCode();
  if (!expected || !given) return false;
  const h = (v) => crypto.createHash('sha256').update(String(v)).digest();
  return crypto.timingSafeEqual(h(given), h(expected));
}
