import { listAll } from '../lib/sheets.js';
import { send, requirePin, handleError } from '../lib/http.js';
import { staffView } from '../lib/attendee.js';

// Staff only: full list + live numbers for the check-in desk.
export default async function handler(req, res) {
  if (!requirePin(req, res)) return;
  try {
    const all = await listAll();
    const byCategory = {};
    for (const r of all) {
      const c = (byCategory[r.category || 'Other'] ||= { registered: 0, checkedIn: 0 });
      c.registered++; if (r.checkedIn) c.checkedIn++;
    }
    send(res, 200, {
      attendees: all.map(staffView),
      stats: { registered: all.length, checkedIn: all.filter((r) => r.checkedIn).length, byCategory },
    });
  } catch (err) { handleError(res, err); }
}
