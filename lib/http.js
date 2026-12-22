// Общая обвязка для функций из папки api.

export class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

// Менять данные можно только со страниц самого сайта.
function sameOrigin(request) {
  const site = request.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = request.headers.get('origin');
  return !!origin && URL.canParse(origin) && new URL(origin).host === request.headers.get('host');
}

export async function readJson(request, max = 4000) {
  const text = await request.text();
  if (text.length > max) throw new HttpError(413, 'too_big');
  try {
    const body = JSON.parse(text);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {}
  throw new HttpError(400, 'bad_request');
}

export const handle = fn => async request => {
  try {
    if (request.method !== 'GET' && !sameOrigin(request)) throw new HttpError(403, 'forbidden');
    return await fn(request);
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.code });
    console.error(new URL(request.url).pathname, e.message);
    return json(503, { error: 'unavailable' });
  }
};
