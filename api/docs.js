// GET  /api/docs → все записи дневника (зашифрованные).
// PUT  /api/docs {docs: [{id, body, at}], del: [id]} → сохранить изменения.
import { handle, json, readJson, HttpError } from '../lib/http.js';
import { rpc } from '../lib/db.js';
import { sessionHash } from '../lib/auth.js';

const ID = /^(profile|d\d{1,3})$/;
const goodDoc = d => d && ID.test(d.id) && typeof d.body === 'string' && d.body.length <= 120000 && Number.isSafeInteger(d.at) && d.at > 0;

export const GET = handle(async request => {
  const mine = await rpc(request, 'get_docs', { p_token: sessionHash(request) });
  if (!mine) throw new HttpError(401, 'auth');
  return json(200, mine);
});

export const PUT = handle(async request => {
  const token = sessionHash(request);
  const { docs = [], del = [] } = await readJson(request, 3_000_000);
  if (!Array.isArray(docs) || !Array.isArray(del) || docs.length > 400 || del.length > 400) throw new HttpError(400, 'bad_request');
  if (!docs.every(goodDoc) || !del.every(id => ID.test(id))) throw new HttpError(400, 'bad_request');

  const saved = await rpc(request, 'put_docs', {
    p_token: token, p_docs: docs.map(({ id, body, at }) => ({ id, body, at })), p_del: del,
  });
  if (!saved) throw new HttpError(401, 'auth');
  return json(200, { ok: true });
});
