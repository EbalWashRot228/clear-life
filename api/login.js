// POST /api/login {nick, auth}
import { handle, json, readJson, HttpError } from '../lib/http.js';
import { rpc } from '../lib/db.js';
import { DAYS, checkAuth, ip, limit, newSession, readAuth, readNick } from '../lib/auth.js';

export const POST = handle(async request => {
  const body = await readJson(request);
  const { key } = readNick(body.nick);
  const auth = readAuth(body.auth);
  const from = ip(request);
  await limit(request, [
    [`in:${from}`, 40, 900],
    [`in:${from}:${key}`, 10, 900],
    [`in:nick:${key}`, 100, 3600],
  ]);

  const user = await rpc(request, 'account', { p_key: key });
  if (!(await checkAuth(auth, user?.pass))) throw new HttpError(401, 'wrong');
  const session = newSession();
  await rpc(request, 'open_session', { p_user: user.id, p_token: session.hash, p_days: DAYS });
  return json(200, { nick: user.nick }, { 'set-cookie': session.cookie });
});
