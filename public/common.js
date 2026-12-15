// Shared helpers: API calls, QR drawing, ticket image export.
window.$ = (s, el = document) => el.querySelector(s);
window.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

window.api = async function (path, { method = 'GET', body, pin } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (pin) headers['x-checkin-pin'] = pin;
  let res;
  try {
    res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw Object.assign(new Error('No connection. Check your internet and try again.'), { status: 0 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status, data });
  return data;
};

window.ticketUrl = (id) => `${location.origin}/ticket?id=${encodeURIComponent(id)}`;

// Draws a QR code for `text` onto a canvas of `size` px.
window.drawQR = function (text, size = 440, canvas = document.createElement('canvas')) {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), quiet = 2, cell = Math.floor(size / (n + quiet * 2));
  const real = cell * (n + quiet * 2);
  canvas.width = canvas.height = real;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, real, real);
  ctx.fillStyle = '#0d2b2c';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
  return canvas;
};

function loadImg(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }); }

// Builds a shareable PNG of the ticket (for saving to phone gallery).
window.ticketImage = async function (t) {
  const E = window.EVENT, W = 900, H = 1500, c = document.createElement('canvas');
  c.width = W; c.height = H; const x = c.getContext('2d');
  await document.fonts?.ready;
  const F = (w, s) => `${w} ${s}px Outfit, system-ui, sans-serif`;
  x.fillStyle = '#f6fafa'; x.fillRect(0, 0, W, H);
  // card
  const pad = 50; x.fillStyle = '#fff'; roundRect(x, pad, pad, W - pad * 2, H - pad * 2, 44); x.fill();
  // header band
  x.save(); roundRect(x, pad, pad, W - pad * 2, 420, 44); x.clip();
  const g = x.createLinearGradient(0, pad, W, 470); g.addColorStop(0, '#29bbbc'); g.addColorStop(1, '#157f80');
  x.fillStyle = g; x.fillRect(pad, pad, W - pad * 2, 420); x.restore();
  try {
    const logo = await loadImg('/assets/mestx-logo-white.png');
    const lh = 110, lw = logo.width * (lh / logo.height); x.drawImage(logo, pad + 56, pad + 50, lw, lh);
  } catch {}
  x.fillStyle = '#fff'; x.font = F(600, 26); x.fillText(E.programme.toUpperCase(), pad + 56, pad + 230);
  x.font = F(700, 56); x.fillText(E.title, pad + 56, pad + 300);
  x.font = F(500, 28); x.globalAlpha = .92; x.fillText('Entry pass', pad + 56, pad + 350); x.globalAlpha = 1;
  // dashed cut
  x.setLineDash([14, 12]); x.strokeStyle = '#d9e6e5'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(pad + 40, pad + 440); x.lineTo(W - pad - 40, pad + 440); x.stroke(); x.setLineDash([]);
  // name + category
  x.textAlign = 'center'; x.fillStyle = '#0d2b2c'; x.font = F(700, 54);
  x.fillText(fit(x, t.fullName, W - 200), W / 2, pad + 540);
  x.fillStyle = '#1f9c9d'; x.font = F(600, 28); x.fillText(t.category, W / 2, pad + 590);
  // qr
  const q = drawQR(ticketUrl(t.ticketId), 460); x.drawImage(q, (W - 460) / 2, pad + 630, 460, 460);
  x.fillStyle = '#0d2b2c'; x.font = `700 44px ui-monospace, Menlo, monospace`; x.fillText(t.ticketId, W / 2, pad + 1150);
  x.fillStyle = '#48615f'; x.font = F(500, 28);
  x.fillText(E.date, W / 2, pad + 1230); x.fillText(E.time, W / 2, pad + 1272); x.fillText(E.venue, W / 2, pad + 1314);
  x.font = F(400, 22); x.fillText('Show this QR code at the entrance', W / 2, pad + 1370);
  return c;
  function fit(ctx, s, max) { while (ctx.measureText(s).width > max && s.length > 3) s = s.slice(0, -2) + '…'; return s; }
};
function roundRect(x, l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
