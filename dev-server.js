// Servidor local de desenvolvimento: serve os arquivos e simula /api/data
// gravando em data.local.json (sem Redis, sem Blob, sem Vercel).
// Uso: npm start  ->  http://localhost:3000
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(root, 'data.local.json');
const PORT = Number(process.env.PORT) || 3000;
const COLS = ['obras', 'equipe', 'gastos', 'rdos', 'config', 'receitas'];
const ID = /^[\w.-]{1,120}$/;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

let db = { vers: {}, cols: Object.fromEntries(COLS.map(c => [c, {}])), fotos: {} };
try { db = { ...db, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}
const save = () => fs.writeFileSync(FILE, JSON.stringify(db));
const list = c => Object.entries(db.cols[c] || {}).map(([id, d]) => ({ ...d, id }));

const send = (res, status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const body = req => new Promise(ok => { const b = []; req.on('data', c => b.push(c)); req.on('end', () => ok(Buffer.concat(b).toString())); });

async function api(req, res, url) {
  const col = url.searchParams.get('col') || '', id = url.searchParams.get('id') || '';
  if (req.method === 'GET' && !col) {
    if (url.searchParams.get('all')) return send(res, 200, { vers: db.vers, cols: Object.fromEntries(COLS.map(c => [c, list(c)])) });
    return send(res, 200, { vers: db.vers });
  }
  if (col === 'fotos') {
    if (!ID.test(id)) return send(res, 400, { error: 'bad id' });
    if (req.method === 'GET') return db.fotos[id] ? send(res, 200, { src: db.fotos[id] }) : send(res, 404, { error: 'not found' });
    if (req.method === 'PUT') { const d = JSON.parse(await body(req)); db.fotos[id] = d.src; save(); return send(res, 200, { ok: true }); }
    if (req.method === 'DELETE') { delete db.fotos[id]; save(); return send(res, 200, { ok: true }); }
    return send(res, 405, { error: 'method not allowed' });
  }
  if (!COLS.includes(col)) return send(res, 400, { error: 'bad col' });
  if (req.method === 'GET') return send(res, 200, { ver: db.vers[col] || 0, docs: list(col) });
  if (!ID.test(id)) return send(res, 400, { error: 'bad id' });
  if (req.method === 'PUT') { const d = JSON.parse(await body(req)); delete d.id; db.cols[col][id] = d; }
  else if (req.method === 'DELETE') delete db.cols[col][id];
  else return send(res, 405, { error: 'method not allowed' });
  db.vers[col] = (db.vers[col] || 0) + 1; save();
  send(res, 200, { ver: db.vers[col] });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/data') return await api(req, res, url);
    let p = decodeURIComponent(url.pathname); if (p === '/') p = '/index.html';
    const f = path.join(root, p);
    if (!f.startsWith(root) || /[\\/](node_modules|api|\.git)[\\/]/.test(f) || f.endsWith('data.local.json') || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}).listen(PORT, () => console.log(`Diário de Obra rodando em http://localhost:${PORT}\nDados salvos em data.local.json`));
