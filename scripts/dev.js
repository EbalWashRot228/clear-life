// Локальный запуск: DATABASE_URL=postgres://localhost/clear_life npm run dev
// Папка public отдаётся как есть, файлы из api работают как функции Vercel.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startDataApi } from './data-api.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.PORT || 3000);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const headers = Object.fromEntries(JSON.parse(readFileSync(join(root, 'vercel.json'))).headers[0].headers.map(h => [h.key, h.value]));

if (!process.env.DATA_API_URL) {
  const api = await startDataApi(process.env.DATABASE_URL || 'postgres://localhost/clear_life', process.env.SITE_ROLE || 'prj_local', 0);
  process.env.DATA_API_URL = api.url;
  process.env.VERCEL_OIDC_TOKEN = 'local';
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const name = url.pathname.match(/^\/api\/(\w+)$/)?.[1];
  if (name && existsSync(join(root, 'api', name + '.js'))) {
    const handler = (await import(`../api/${name}.js`))[req.method];
    if (!handler) return res.writeHead(405).end();
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await new Response(req).arrayBuffer();
    const answer = await handler(new Request(url, { method: req.method, headers: { ...req.headers, 'x-real-ip': req.socket.remoteAddress }, body }));
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    return res.end(Buffer.from(await answer.arrayBuffer()));
  }
  const file = join(root, 'public', normalize(url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store', ...headers });
    res.end(data);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, () => console.log(`http://localhost:${port}`));
