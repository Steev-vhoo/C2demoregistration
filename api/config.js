import { send } from '../lib/http.js';
import { CATEGORIES } from '../lib/attendee.js';

export default function handler(req, res) {
  send(res, 200, { registrationOpen: process.env.REGISTRATION_OPEN !== 'false', categories: CATEGORIES });
}
