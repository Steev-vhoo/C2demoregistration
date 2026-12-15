import { listAll, markCheckedIn } from '../lib/sheets.js';
import { readBody, send, requirePin, clean, handleError } from '../lib/http.js';
import { staffView } from '../lib/attendee.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (!requirePin(req, res)) return;
  try {
    const body = await readBody(req);
    // Accept a bare code or a URL that contains one (e.g. a scanned ticket link).
    const match = String(body.ticketId || '').toUpperCase().match(/GROW-[A-Z0-9]{6}/);
    if (!match) return send(res, 400, { error: 'That is not a GROW ticket code.' });
    const r = (await listAll()).find((x) => x.ticketId === match[0]);
    if (!r) return send(res, 404, { error: `No registration found for ${match[0]}.` });
    if (r.checkedIn) return send(res, 200, { status: 'already', attendee: staffView(r) });
    const updated = await markCheckedIn(r, clean(body.station, 40));
    send(res, 200, { status: 'ok', attendee: staffView(updated) });
  } catch (err) { handleError(res, err); }
}
