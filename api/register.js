import { listAll, append, markCheckedIn, nowStamp } from '../lib/sheets.js';
import { readBody, send, newTicketId, handleError, isVenueCode } from '../lib/http.js';
import { validate, publicView } from '../lib/attendee.js';

const SELF = 'Self check-in';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  try {
    const body = await readBody(req);
    // Registering through the venue QR link registers AND checks the person in.
    const atVenue = !!body.venueCode;
    if (atVenue && !isVenueCode(body.venueCode)) {
      return send(res, 403, { error: 'This check-in link is no longer valid. Please scan the QR code at the venue again, or see the team at the door.' });
    }
    if (!atVenue && process.env.REGISTRATION_OPEN === 'false') {
      return send(res, 403, { error: 'Online registration is closed. Please speak to the team at the venue.' });
    }
    if (body.website) return send(res, 400, { error: 'Invalid submission.' }); // honeypot field
    const { attendee, errors } = validate(body);
    if (Object.keys(errors).length) return send(res, 422, { error: 'Please fix the highlighted fields.', fields: errors });

    const all = await listAll();
    const existing = all.find((r) => r.email.toLowerCase() === attendee.email);
    if (existing) {
      if (atVenue && !existing.checkedIn) {
        const updated = await markCheckedIn(existing, SELF);
        return send(res, 200, { existing: true, checkedIn: true, ticket: publicView(updated) });
      }
      return send(res, 200, { existing: true, checkedIn: existing.checkedIn, ticket: publicView(existing) });
    }

    const ids = new Set(all.map((r) => r.ticketId));
    let ticketId; do { ticketId = newTicketId(); } while (ids.has(ticketId));
    const stamp = nowStamp();
    const record = atVenue
      ? { ...attendee, ticketId, registeredAt: stamp, source: 'On-site', checkedIn: true, checkedInAt: stamp, checkedInBy: SELF }
      : { ...attendee, ticketId, registeredAt: stamp, source: 'Online', checkedIn: false };
    await append(record);
    send(res, 201, { existing: false, checkedIn: record.checkedIn, ticket: publicView(record) });
  } catch (err) { handleError(res, err); }
}
