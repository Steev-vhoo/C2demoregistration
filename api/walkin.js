import { listAll, append, nowStamp } from '../lib/sheets.js';
import { readBody, send, requirePin, newTicketId, clean, handleError } from '../lib/http.js';
import { validate, staffView } from '../lib/attendee.js';

// Staff only: register someone at the door and check them in at once.
export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (!requirePin(req, res)) return;
  try {
    const body = await readBody(req);
    const { attendee, errors } = validate(body);
    if (Object.keys(errors).length) return send(res, 422, { error: Object.values(errors)[0], fields: errors });
    const all = await listAll();
    const existing = all.find((r) => r.email.toLowerCase() === attendee.email);
    if (existing) return send(res, 409, { error: `${existing.fullName} is already registered (${existing.ticketId}). Search for them instead.`, attendee: staffView(existing) });
    const ids = new Set(all.map((r) => r.ticketId));
    let ticketId; do { ticketId = newTicketId(); } while (ids.has(ticketId));
    const stamp = nowStamp();
    const record = { ...attendee, ticketId, registeredAt: stamp, source: 'Walk-in', checkedIn: true, checkedInAt: stamp, checkedInBy: clean(body.station, 40) };
    await append(record);
    send(res, 201, { status: 'ok', attendee: staffView(record) });
  } catch (err) { handleError(res, err); }
}
