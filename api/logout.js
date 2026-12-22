// POST /api/logout
import { handle, json } from '../lib/http.js';
import { rpc } from '../lib/db.js';
import { NO_COOKIE, sessionHash } from '../lib/auth.js';

export const POST = handle(async request => {
  await rpc(request, 'close_session', { p_token: sessionHash(request) });
  return json(200, { ok: true }, { 'set-cookie': NO_COOKIE });
});
