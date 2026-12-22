// POST /api/register {nick, auth} → новый ник и сразу вход.
import { handle, json, readJson, HttpError } from '../lib/http.js';
import { rpc } from '../lib/db.js';
import { DAYS, hashAuth, ip, limit, newSession, readAuth, readNick } from '../lib/auth.js';

export const POST = handle(async request => {
  const body = await readJson(request);
  const { nick, key } = readNick(body.nick);
  const auth = readAuth(body.auth);
  await limit(request, [
    [`new:${ip(request)}`, 10, 3600],
    ['new:all', 500, 86400],
  ]);

  const session = newSession();
  const made = await rpc(request, 'register', {
    p_nick: nick, p_key: key, p_pass: await hashAuth(auth), p_token: session.hash, p_days: DAYS,
  });
  if (made.error) throw new HttpError(409, made.error);
  return json(201, { nick: made.nick }, { 'set-cookie': session.cookie });
});
