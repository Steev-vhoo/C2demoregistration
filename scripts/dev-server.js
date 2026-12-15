// Tiny local server that mimics Vercel: static files from /public, functions from /api.
// Usage: npm run dev:mock   (no Google needed)   or   npm run dev   (uses .env / real sheet)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
  }
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };
const PORT = process.env.PORT || 3000;

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    const file = path.resolve('api', url.pathname.slice(5).replace(/[^a-z-]/g, '') + '.js');
    if (!fs.existsSync(file)) { res.statusCode = 404; return res.end('{}'); }
    const mod = await import(file);
    return mod.default(req, res);
  }
  let p = path.join('public', path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, ''));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p) && fs.existsSync(p + '.html')) p += '.html';
  if (!fs.existsSync(p)) { res.statusCode = 404; return res.end('Not found'); }
  res.setHeader('Content-Type', TYPES[path.extname(p)] || 'application/octet-stream');
  fs.createReadStream(p).pipe(res);
}).listen(PORT, () => console.log(`GROW graduation app on http://localhost:${PORT}${process.env.MOCK_SHEETS === '1' ? ' (mock sheet)' : ''}`));
