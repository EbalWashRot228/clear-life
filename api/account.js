// DELETE /api/account → удалить ник вместе со всеми записями.
import { handle, json, HttpError } from '../lib/http.js';
import { rpc } from '../lib/db.js';
import { NO_COOKIE, sessionHash } from '../lib/auth.js';

export const DELETE = handle(async request => {
  if (!(await rpc(request, 'drop_account', { p_token: sessionHash(request) }))) throw new HttpError(401, 'auth');
  return json(200, { ok: true }, { 'set-cookie': NO_COOKIE });
});
