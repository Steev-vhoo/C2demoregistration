import { listAll } from '../lib/sheets.js';
import { send, handleError } from '../lib/http.js';
import { publicView } from '../lib/attendee.js';

export default async function handler(req, res) {
  const id = String(new URL(req.url, 'http://x').searchParams.get('id') || '').trim().toUpperCase();
  if (!/^GROW-[A-Z0-9]{6}$/.test(id)) return send(res, 400, { error: 'Invalid ticket code.' });
  try {
    const r = (await listAll()).find((x) => x.ticketId === id);
    if (!r) return send(res, 404, { error: 'Ticket not found.' });
    send(res, 200, { ticket: publicView(r) });
  } catch (err) { handleError(res, err); }
}
