import { diagnose } from '../lib/sheets.js';
import { send } from '../lib/http.js';
import crypto from 'node:crypto';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Staff-only connection check: /api/health?pin=YOUR_CHECKIN_PIN
export default async function handler(req, res) {
  const pin = new URL(req.url, 'http://x').searchParams.get('pin') || '';
  const expected = process.env.CHECKIN_PIN || '';
  const h = (v) => crypto.createHash('sha256').update(v).digest();
  if (!expected) return send(res, 500, { error: 'CHECKIN_PIN is not set in Vercel.' });
  if (!crypto.timingSafeEqual(h(pin), h(expected))) return send(res, 401, { error: 'Add ?pin=YOUR_CHECKIN_PIN to the address.' });

  const steps = await diagnose();
  const allOk = steps.every((s) => s.ok);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connection check</title>
<body style="font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:30px auto;padding:0 16px;color:#0d2b2c">
<h1 style="font-size:24px">Google Sheets connection check</h1>
<p style="padding:12px 14px;border-radius:10px;font-weight:600;background:${allOk ? '#e3f6ec;color:#11683d' : '#fdecea;color:#8f241d'}">${allOk ? '✓ Everything works.' : '✕ Fix the first red step below, redeploy in Vercel, then reload this page.'}</p>
<ol style="padding-left:20px">${steps.map((s) => `<li style="margin:12px 0"><b style="color:${s.ok ? '#1a9e5c' : '#d0443c'}">${s.ok ? '✓' : '✕'} ${esc(s.step)}</b>${s.detail ? `<br><span style="color:#48615f;word-break:break-word">${esc(s.detail)}</span>` : ''}</li>`).join('')}</ol>
</body>`);
}
