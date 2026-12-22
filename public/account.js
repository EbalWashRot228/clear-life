// Ник, пароль и шифрование.
// Пароль не покидает устройство. Из него выводятся два ключа: первым браузер подтверждает вход,
// вторым шифрует записи. Сервер второй ключ не видит, поэтому прочитать дневник не может.

const ME = 'clear-life:me';
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const unb64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

export let me = null;            // { nick, key }
try { me = JSON.parse(localStorage.getItem(ME)); } catch {}
const remember = value => {
  me = value;
  try { value ? localStorage.setItem(ME, JSON.stringify(value)) : localStorage.removeItem(ME); } catch {}
};

export const sameNick = (a, b) => a.normalize('NFKC').trim().toLowerCase() === b.normalize('NFKC').trim().toLowerCase();

async function derive(nick, password) {
  const salt = enc.encode('clear-life:v1:' + nick.normalize('NFKC').trim().toLowerCase());
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt, iterations: 210000 }, base, 512));
  return { auth: b64(bits.subarray(0, 32)), key: b64(bits.subarray(32)) };
}

// Ошибка с коротким кодом: taken, wrong, limit, auth, net…
async function call(method, path, body, keepalive = false) {
  let res;
  try {
    res = await fetch('/api/' + path, {
      method, keepalive, credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body),
    });
  } catch { throw { code: 'net' }; }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw { code: data.error || 'net' };
  return data;
}

async function enter(path, nick, password) {
  const { auth, key } = await derive(nick, password);
  const user = await call('POST', path, { nick, auth });
  remember({ nick: user.nick, key });
}
export const register = (nick, password) => enter('register', nick, password);
export const login = (nick, password) => enter('login', nick, password);
export async function logout() { try { await call('POST', 'logout'); } finally { remember(null); } }
export async function remove() { await call('DELETE', 'account'); remember(null); }

// Номер записи входит в подпись: переставить шифровки местами незаметно нельзя.
const aes = () => crypto.subtle.importKey('raw', unb64(me.key), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function seal(key, id, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(id) }, key, enc.encode(JSON.stringify(value))));
  const all = new Uint8Array(12 + box.length);
  all.set(iv); all.set(box, 12);
  return b64(all);
}
async function open(key, id, body) {
  const all = unb64(body);
  const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12), additionalData: enc.encode(id) }, key, all.subarray(12));
  return JSON.parse(dec.decode(text));
}

// Все записи с сервера: [{ id, at, value }].
export async function pull() {
  const { docs } = await call('GET', 'docs'), key = await aes(), out = [];
  for (const d of docs) {
    try { out.push({ id: d.id, at: d.at, value: await open(key, d.id, d.body) }); }
    catch { console.warn('Запись не расшифровалась:', d.id); }
  }
  return out;
}

// docs: [[id, запись]], del: [id].
export async function push(docs, del) {
  const key = await aes();
  const body = { docs: await Promise.all(docs.map(async ([id, value]) => ({ id, at: value.at, body: await seal(key, id, value) }))), del };
  const size = body.docs.reduce((n, d) => n + d.body.length, 200);
  await call('PUT', 'docs', body, size < 60000);
}
