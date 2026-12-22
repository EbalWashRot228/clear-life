// Проверка сервера на настоящем Postgres. База создаётся на время теста и потом удаляется.
// Запуск: npm test (адрес сервера можно задать в TEST_PG, по умолчанию postgres://localhost).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { startDataApi } from '../scripts/data-api.js';

const pg = process.env.TEST_PG || 'postgres://localhost';
const base = 'clear_life_test_' + randomBytes(4).toString('hex');
const role = 'prj_test_' + randomBytes(4).toString('hex');
const sql = (db, text) => execFileSync('psql', [`${pg}/${db}`, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { input: text }).toString().trim();
const file = name => readFileSync(new URL(`../db/${name}`, import.meta.url), 'utf8');
let api, H;

before(async () => {
  sql('postgres', `create database ${base}`);
  sql('postgres', `do $$ begin create role authenticator; exception when duplicate_object then null; end $$`);
  sql(base, file('schema.sql'));
  sql(base, file('schema.sql'));                       // повторный запуск не ломает базу
  sql(base, file('role.sql').replaceAll('prj_XXXX', role));
  api = await startDataApi(`${pg}/${base}`, role, 0);
  process.env.DATA_API_URL = api.url;
  process.env.VERCEL_OIDC_TOKEN = 'local';
  H = Object.fromEntries(await Promise.all(['register', 'login', 'logout', 'docs', 'account', 'health'].map(async n => [n, await import(`../api/${n}.js`)])));
});
after(() => {
  api?.close();
  sql('postgres', `drop database ${base}`);
  sql('postgres', `drop role ${role}`);
});

const key = () => randomBytes(32).toString('base64');
const call = async (name, method, { body, cookie, from = '10.0.0.1', headers = {} } = {}) => {
  const res = await H[name][method](new Request(`https://site.test/api/${name}`, {
    method, body: body && JSON.stringify(body),
    headers: { host: 'site.test', 'sec-fetch-site': 'same-origin', 'x-real-ip': from, ...(cookie && { cookie }), ...headers },
  }));
  return { status: res.status, body: await res.json(), set: res.headers.get('set-cookie') };
};
const cookieOf = r => r.set.split(';')[0];

test('сайт видит базу и все функции, проверка ничего не создаёт', async () => {
  const r = await call('health', 'GET');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(sql(base, 'select (select count(*) from app.users) + (select count(*) from app.sessions)'), '0');
});

test('регистрация: cookie закрыта от скриптов, пароля в базе нет', async () => {
  const auth = key();
  const r = await call('register', 'POST', { body: { nick: 'Дима_90', auth } });
  assert.equal(r.status, 201);
  assert.equal(r.body.nick, 'Дима_90');
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) assert.ok(r.set.includes(flag), flag);
  const stored = sql(base, `select pass from app.users where nick_key = 'дима_90'`);
  assert.match(stored, /^scrypt\$32768\$/);
  assert.ok(!stored.includes(auth));
  assert.ok(!sql(base, 'select token_hash from app.sessions').includes(cookieOf(r).split('=')[1]));
});

test('ник уникален без учёта регистра', async () => {
  assert.deepEqual(await call('register', 'POST', { body: { nick: 'дИМА_90', auth: key() } }).then(r => [r.status, r.body.error]), [409, 'taken']);
});

test('два одновременных запроса на один ник: выигрывает один', async () => {
  const all = await Promise.all([1, 2, 3, 4].map(i => call('register', 'POST', { body: { nick: 'racer', auth: key() }, from: '10.1.0.' + i })));
  assert.deepEqual(all.map(r => r.status).sort(), [201, 409, 409, 409]);
});

test('плохие ники и ключи не проходят', async () => {
  for (const nick of ['ab', 'a'.repeat(21), 'два слова', '<b>x</b>', '', null, 42]) assert.equal((await call('register', 'POST', { body: { nick, auth: key() }, from: '10.2.0.1' })).body.error, 'bad_nick', String(nick));
  assert.equal((await call('register', 'POST', { body: { nick: 'normal', auth: 'password' }, from: '10.2.0.1' })).status, 400);
});

test('вход: верный ключ пускает, неверный и чужой ник отвечают одинаково', async () => {
  const auth = key();
  await call('register', 'POST', { body: { nick: 'login_me', auth }, from: '10.3.0.1' });
  const ok = await call('login', 'POST', { body: { nick: 'LOGIN_ME', auth }, from: '10.3.0.2' });
  assert.deepEqual([ok.status, ok.body.nick], [200, 'login_me']);
  const wrong = await call('login', 'POST', { body: { nick: 'login_me', auth: key() }, from: '10.3.0.2' });
  const nobody = await call('login', 'POST', { body: { nick: 'nobody_here', auth: key() }, from: '10.3.0.2' });
  assert.deepEqual([wrong.status, wrong.body], [401, { error: 'wrong' }]);
  assert.deepEqual([nobody.status, nobody.body], [wrong.status, wrong.body]);
});

test('после десяти попыток вход закрывается', async () => {
  let last;
  for (let i = 0; i < 11; i++) last = await call('login', 'POST', { body: { nick: 'racer', auth: key() }, from: '10.4.0.1' });
  assert.deepEqual([last.status, last.body.error], [429, 'limit']);
  assert.equal((await call('login', 'POST', { body: { nick: 'racer', auth: key() }, from: '10.4.0.2' })).status, 401);
});

test('записи: свои видны, чужие нет, старая версия новую не затирает', async () => {
  const a = cookieOf(await call('register', 'POST', { body: { nick: 'alice', auth: key() }, from: '10.5.0.1' }));
  const b = cookieOf(await call('register', 'POST', { body: { nick: 'boris', auth: key() }, from: '10.5.0.1' }));
  const put = (cookie, docs, del = []) => call('docs', 'PUT', { cookie, body: { docs, del } });
  const get = async cookie => (await call('docs', 'GET', { cookie })).body.docs.sort((x, y) => x.id < y.id ? -1 : 1);
  assert.equal((await put(a, [{ id: 'profile', body: "it's", at: 100 }, { id: 'd1', body: 'раз', at: 100 }])).status, 200);
  assert.deepEqual(await get(b), []);
  await put(a, [{ id: 'd1', body: 'старое', at: 50 }]);
  await put(a, [{ id: 'd1', body: 'новое', at: 200 }]);
  assert.deepEqual(await get(a), [{ id: 'd1', body: 'новое', at: 200 }, { id: 'profile', body: "it's", at: 100 }]);
  await put(a, [], ['d1']);
  assert.deepEqual((await get(a)).map(d => d.id), ['profile']);
  for (const doc of [{ id: '../x', body: 'x', at: 1 }, { id: 'd1', body: 5, at: 1 }, { id: 'd1', body: 'x', at: 'now' }, { id: 'd1', body: 'x'.repeat(120001), at: 1 }]) assert.equal((await put(a, [doc])).status, 400);
});

test('дневник не может занять всю базу', async () => {
  const c = cookieOf(await call('register', 'POST', { body: { nick: 'hoarder', auth: key() }, from: '10.6.0.1' }));
  const big = from => Array.from({ length: 20 }, (_, i) => ({ id: 'd' + (from + i), body: 'x'.repeat(110000), at: 1 }));
  assert.equal((await call('docs', 'PUT', { cookie: c, body: { docs: big(0) } })).status, 200);
  const over = await call('docs', 'PUT', { cookie: c, body: { docs: big(20) } });
  assert.deepEqual([over.status, over.body.error], [413, 'full']);
});

test('без входа и с чужого сайта ничего не сделать', async () => {
  for (const [n, m] of [['docs', 'GET'], ['docs', 'PUT'], ['logout', 'POST'], ['account', 'DELETE']]) assert.equal((await call(n, m, { body: m === 'PUT' ? {} : undefined })).status, 401, n + m);
  const cookie = '__Host-clear-life=' + 'a'.repeat(43);
  assert.equal((await call('docs', 'GET', { cookie })).status, 401);
  assert.equal((await call('register', 'POST', { body: { nick: 'evil', auth: key() }, headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
});

test('выход закрывает сессию, удаление освобождает ник', async () => {
  const auth = key();
  const one = cookieOf(await call('register', 'POST', { body: { nick: 'leaver', auth }, from: '10.7.0.1' }));
  const out = await call('logout', 'POST', { cookie: one });
  assert.ok(out.set.includes('Max-Age=0'));
  assert.equal((await call('docs', 'GET', { cookie: one })).status, 401);
  const two = cookieOf(await call('login', 'POST', { body: { nick: 'leaver', auth }, from: '10.7.0.1' }));
  await call('docs', 'PUT', { cookie: two, body: { docs: [{ id: 'd1', body: 'x', at: 1 }] } });
  assert.equal((await call('account', 'DELETE', { cookie: two })).status, 200);
  assert.equal(sql(base, `select count(*) from app.docs d join app.users u on u.id = d.user_id where nick = 'leaver'`), '0');
  assert.equal((await call('register', 'POST', { body: { nick: 'leaver', auth: key() }, from: '10.7.0.1' })).status, 201);
});

test('роль сайта не читает таблицы напрямую', () => {
  for (const t of ['users', 'docs', 'sessions', 'limits']) assert.throws(() => sql(base, `set role "${role}"; select * from app.${t}`));
  assert.throws(() => sql(base, `set role "${role}"; select app.who('x')`));
});
