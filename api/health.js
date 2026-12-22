// GET /api/health → жив ли сайт и видит ли он базу.
import { handle, json } from '../lib/http.js';
import { rpc } from '../lib/db.js';

export const GET = handle(async request => json(200, { db: await rpc(request, 'ping') }));
