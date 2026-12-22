// Замена Neon Data API для локальной работы: принимает POST /rpc/имя и вызывает функцию через psql
// от имени роли сайта. Нужен обычный Postgres на этом компьютере.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';

const quote = s => `'${String(s).replaceAll("'", "''")}'`;
const literal = (name, v) => v === null ? 'null'
  : typeof v === 'number' || typeof v === 'boolean' ? String(v)
  : name === 'p_del' ? `array[${v.map(quote)}]::text[]`
  : typeof v === 'object' ? `${quote(JSON.stringify(v))}::jsonb`
  : quote(v);

const psql = (url, sql) => new Promise((done, fail) => {
  const p = spawn('psql', [url, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate', '-f', '-']);
  let out = '', err = '';
  p.stdout.on('data', d => { out += d; });
  p.stderr.on('data', d => { err += d; });
  p.on('close', code => code ? fail({ code: err.match(/ERROR:\s+(\w{5})/)?.[1] || 'XX000', message: err.trim() }) : done(out.trim()));
  p.stdin.end(sql);
});

export const startDataApi = (url, role, port) => new Promise(ready => {
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    const name = req.url.match(/\/rpc\/(\w+)$/)?.[1];
    const send = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(data); };
    if (req.headers.authorization !== 'Bearer local' || !name) return send(401, '{}');
    const args = Object.entries(JSON.parse(body || '{}')).filter(([k]) => /^p_\w+$/.test(k)).map(([k, v]) => `${k} => ${literal(k, v)}`);
    try {
      send(200, (await psql(url, `set role "${role}"; select to_jsonb(api.${name}(${args.join(', ')}));`)) || 'null');
    } catch (e) { send(400, JSON.stringify(e)); }
  });
  server.listen(port, '127.0.0.1', () => ready({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }));
});
