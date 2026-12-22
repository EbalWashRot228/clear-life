// Ники, проверка пароля, сессии и лимиты попыток.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError } from './http.js';
import { rpc } from './db.js';

const run = promisify(scrypt);
const N = 32768, R = 8, P = 1, OPT = { N, r: R, p: P, maxmem: 64 * 1024 * 1024 };
export const DAYS = 180;
const COOKIE = '__Host-clear-life';

export const sha = text => createHash('sha256').update(text).digest('hex');

// «Дима», «дима» и «ДИМА» считаются одним ником.
export function readNick(value) {
  const nick = typeof value === 'string' ? value.normalize('NFKC').trim() : '';
  if (!/^[\p{L}\p{N}_.-]{3,20}$/u.test(nick)) throw new HttpError(400, 'bad_nick');
  return { nick, key: nick.toLowerCase() };
}

// Сам пароль сюда не приходит: браузер присылает выведенный из него ключ, 32 байта в base64.
export function readAuth(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(value)) throw new HttpError(400, 'bad_request');
  return value;
}

export async function hashAuth(auth) {
  const salt = randomBytes(16);
  const hash = await run(auth, salt, 32, OPT);
  return ['scrypt', N, R, P, salt.toString('base64'), hash.toString('base64')].join('$');
}

const DUMMY = await hashAuth(randomBytes(32).toString('base64'));

// Для несуществующего ника считаем столько же, чтобы по времени ответа его нельзя было отличить.
export async function checkAuth(auth, stored) {
  const [, n, r, p, salt, hash] = (stored || DUMMY).split('$');
  const want = Buffer.from(hash, 'base64');
  const got = await run(auth, Buffer.from(salt, 'base64'), want.length, { N: +n, r: +r, p: +p, maxmem: OPT.maxmem });
  return timingSafeEqual(got, want) && !!stored;
}

export function newSession() {
  const token = randomBytes(32).toString('base64url');
  return { hash: sha(token), cookie: `${COOKIE}=${token}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax` };
}
export const NO_COOKIE = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export function sessionHash(request) {
  const found = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})(?:;|$)`));
  if (!found) throw new HttpError(401, 'auth');
  return sha(found[1]);
}

// Адрес в базу не пишем, только его отпечаток, который живёт до конца окна.
export const ip = request => sha('ip:' + (request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for') || '')).slice(0, 24);

export async function limit(request, rules) {
  for (const [key, max, seconds] of rules) {
    if (!(await rpc(request, 'hit', { p_key: key, p_max: max, p_seconds: seconds }))) throw new HttpError(429, 'limit');
  }
}
