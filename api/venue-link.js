import { send, requirePin, venueCode } from '../lib/http.js';

// Staff only: the code behind the "register & check in" poster QR (/?checkin=CODE).
export default function handler(req, res) {
  if (!requirePin(req, res)) return;
  send(res, 200, { code: venueCode() });
}
