import { listAll, append, nowStamp } from '../lib/sheets.js';
import { readBody, send, newTicketId, handleError } from '../lib/http.js';
import { validate, publicView } from '../lib/attendee.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (process.env.REGISTRATION_OPEN === 'false') {
    return send(res, 403, { error: 'Online registration is closed. Please speak to the team at the venue.' });
  }
  try {
    const body = await readBody(req);
    if (body.website) return send(res, 400, { error: 'Invalid submission.' }); // honeypot field
    const { attendee, errors } = validate(body);
    if (Object.keys(errors).length) return send(res, 422, { error: 'Please fix the highlighted fields.', fields: errors });

    const all = await listAll();
    const existing = all.find((r) => r.email.toLowerCase() === attendee.email);
    if (existing) return send(res, 200, { existing: true, ticket: publicView(existing) });

    const ids = new Set(all.map((r) => r.ticketId));
    let ticketId; do { ticketId = newTicketId(); } while (ids.has(ticketId));

    const record = { ...attendee, ticketId, registeredAt: nowStamp(), source: 'Online', checkedIn: false };
    await append(record);
    send(res, 201, { existing: false, ticket: publicView(record) });
  } catch (err) { handleError(res, err); }
}
