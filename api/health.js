// GET /api/health → видит ли сайт базу и все ли функции на месте.
// Вызовы холостые: без сессии база ничего не отдаёт и не меняет, пустой ник и несуществующего человека отклоняет.
import { handle, json, HttpError } from '../lib/http.js';
import { rpc } from '../lib/db.js';

const CALLS = {
  hit: { p_key: 'health', p_max: 1_000_000, p_seconds: 60 },
  account: { p_key: '' },
  register: { p_nick: '', p_key: '', p_pass: '', p_token: '', p_days: 1 },
  open_session: { p_user: '00000000-0000-0000-0000-000000000000', p_token: '', p_days: 1 },
  close_session: { p_token: '' },
  get_docs: { p_token: '' },
  put_docs: { p_token: '', p_docs: [{ id: 'd1', body: 'x', at: 1 }], p_del: ['d2'] },
  drop_account: { p_token: '' },
};

export const GET = handle(async request => {
  await rpc(request, 'ping');
  const checks = Object.fromEntries(await Promise.all(Object.entries(CALLS).map(async ([name, args]) => {
    try { await rpc(request, name, args); return [name, 'ok']; }
    catch (e) { return [name, e instanceof HttpError && e.status === 400 && /register|open_session/.test(name) ? 'ok' : 'fail']; }
  })));
  const ok = Object.values(checks).every(v => v === 'ok');
  return json(ok ? 200 : 503, { ok, checks });
});
