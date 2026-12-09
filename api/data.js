// Vercel Function: banco compartilhado do Diário de Obra.
// Dados em Redis (Upstash, pela Vercel Marketplace). Fotos no Vercel Blob, se houver
// BLOB_READ_WRITE_TOKEN; senão, também no Redis.
//
//   GET    /api/data                   -> { vers: {colecao: n} }   (verificação barata de mudanças)
//   GET    /api/data?all=1             -> { vers, cols: {colecao: [docs]} }
//   GET    /api/data?col=rdos          -> { ver, docs: [...] }
//   GET    /api/data?col=fotos&id=X    -> { src }
//   PUT    /api/data?col=rdos&id=X     -> grava o documento (corpo JSON), devolve { ver }
//   DELETE /api/data?col=rdos&id=X     -> apaga, devolve { ver }
//
// Se a variável APP_KEY existir, toda requisição precisa do cabeçalho x-app-key igual a ela.
import { put, get, del } from '@vercel/blob';

const COLS = ['obras', 'equipe', 'gastos', 'rdos', 'config', 'receitas'];
const ID = /^[\w.-]{1,120}$/;
const P = 'rdo:';
const hdr = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: hdr });

const R_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const R_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;

async function redis(path, body) {
  const r = await fetch(R_URL + path, { method: 'POST', headers: { Authorization: 'Bearer ' + R_TOKEN }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => null);
  if (!r.ok || !out) throw new Error('redis ' + r.status + ' ' + JSON.stringify(out));
  if (Array.isArray(out)) { for (const x of out) if (x.error) throw new Error(x.error); return out.map(x => x.result); }
  if (out.error) throw new Error(out.error);
  return out.result;
}
const cmd = (...a) => redis('', a);
const tx = cmds => redis('/multi-exec', cmds);
const pipe = cmds => redis('/pipeline', cmds);

const pairs = flat => { const o = {}; for (let i = 0; i < (flat || []).length; i += 2) o[flat[i]] = flat[i + 1]; return o; };
const docsOf = flat => Object.entries(pairs(flat)).map(([id, v]) => { try { return { ...JSON.parse(v), id }; } catch { return null; } }).filter(Boolean);
const versOf = flat => { const o = {}; for (const [k, v] of Object.entries(pairs(flat))) o[k] = Number(v) || 0; return o; };

// ---- fotos ----
let acc = process.env.BLOB_ACCESS || null;
const order = () => (acc ? [acc, acc === 'private' ? 'public' : 'private'] : ['private', 'public']);
const fpath = id => `diario-de-obra/fotos/${id}.json`;
async function fotoGet(id) {
  if (!useBlob) { const v = await cmd('GET', P + 'f:' + id); return v ? JSON.parse(v) : null; }
  for (const a of order()) {
    try {
      const r = await get(fpath(id), { access: a, useCache: false });
      acc = a;
      if (!r || r.statusCode !== 200) break;
      return JSON.parse(await new Response(r.stream).text());
    } catch (e) { if (/not.?found/i.test(String(e?.name || e?.message))) break; }
  }
  const v = await cmd('GET', P + 'f:' + id); // fotos antigas gravadas no Redis
  return v ? JSON.parse(v) : null;
}
async function fotoPut(id, body) {
  if (!useBlob) return cmd('SET', P + 'f:' + id, body);
  let last;
  for (const a of order()) {
    try { await put(fpath(id), body, { access: a, addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' }); acc = a; return; }
    catch (e) { last = e; }
  }
  throw last;
}
async function fotoDel(id) {
  if (useBlob) await del(fpath(id)).catch(() => {});
  await cmd('DEL', P + 'f:' + id);
}

export default {
  async fetch(req) {
    if (!R_URL || !R_TOKEN) return json({ error: 'Banco não configurado: conecte um banco Upstash Redis ao projeto na Vercel (Storage).' }, 503);
    const key = process.env.APP_KEY;
    if (key && req.headers.get('x-app-key') !== key) return json({ error: 'unauthorized' }, 401);

    const url = new URL(req.url);
    const col = url.searchParams.get('col') || '';
    const id = url.searchParams.get('id') || '';
    try {
      if (req.method === 'GET' && !col) {
        if (url.searchParams.get('all')) {
          const res = await pipe([['HGETALL', P + 'v'], ...COLS.map(c => ['HGETALL', P + 'c:' + c])]);
          const cols = {}; COLS.forEach((c, i) => { cols[c] = docsOf(res[i + 1]); });
          return json({ vers: versOf(res[0]), cols });
        }
        return json({ vers: versOf(await cmd('HGETALL', P + 'v')) });
      }

      if (col === 'fotos') {
        if (!ID.test(id)) return json({ error: 'bad id' }, 400);
        if (req.method === 'GET') { const d = await fotoGet(id); return d ? json(d) : json({ error: 'not found' }, 404); }
        if (req.method === 'PUT') {
          const body = await req.text();
          const d = JSON.parse(body);
          if (!/^data:image\/jpeg;base64,/.test(d?.src || '')) return json({ error: 'bad photo' }, 400);
          await fotoPut(id, JSON.stringify({ src: d.src }));
          return json({ ok: true });
        }
        if (req.method === 'DELETE') { await fotoDel(id); return json({ ok: true }); }
        return json({ error: 'method not allowed' }, 405);
      }

      if (!COLS.includes(col)) return json({ error: 'bad col' }, 400);
      if (req.method === 'GET') {
        const [v, flat] = await pipe([['HGET', P + 'v', col], ['HGETALL', P + 'c:' + col]]);
        return json({ ver: Number(v) || 0, docs: docsOf(flat) });
      }
      if (!ID.test(id)) return json({ error: 'bad id' }, 400);
      if (req.method === 'PUT') {
        const doc = JSON.parse(await req.text());
        if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return json({ error: 'bad body' }, 400);
        delete doc.id;
        const [, ver] = await tx([['HSET', P + 'c:' + col, id, JSON.stringify(doc)], ['HINCRBY', P + 'v', col, 1]]);
        return json({ ver });
      }
      if (req.method === 'DELETE') {
        const [, ver] = await tx([['HDEL', P + 'c:' + col, id], ['HINCRBY', P + 'v', col, 1]]);
        return json({ ver });
      }
      return json({ error: 'method not allowed' }, 405);
    } catch (e) {
      return json({ error: String(e?.message || e) }, 500);
    }
  },
};
