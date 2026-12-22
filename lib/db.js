// Вызов функций из схемы api через Neon Data API.
// Пароля от базы нет: сайт предъявляет короткий токен, который Vercel выдаёт на каждый запрос.
import { HttpError } from './http.js';

export async function rpc(request, name, args = {}) {
  const url = process.env.DATA_API_URL;
  const token = request.headers.get('x-vercel-oidc-token') || process.env.VERCEL_OIDC_TOKEN;
  if (!url || !token) throw new Error('DATA_API_URL or OIDC token is missing');

  const res = await fetch(`${url.replace(/\/$/, '')}/rpc/${name}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(9000),
  });
  if (res.ok) return res.json();

  const info = await res.json().catch(() => ({}));
  if (info.code === '54000') throw new HttpError(413, 'full');
  if (/^(22|23)/.test(info.code || '')) throw new HttpError(400, 'bad_request');
  throw new Error(`db ${name}: ${res.status} ${info.code || ''} ${info.message || ''}`);
}
