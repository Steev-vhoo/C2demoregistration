import { clean } from './http.js';

export const CATEGORIES = ['Graduate', 'Guest of a graduate', 'Partner / Sponsor', 'Facilitator / Mentor', 'MESTx team', 'Media', 'Other'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validate(body) {
  const a = {
    fullName: clean(body.fullName, 120),
    email: clean(body.email, 160).toLowerCase(),
    phone: clean(body.phone, 30),
    category: clean(body.category, 60),
    organization: clean(body.organization, 160),
  };
  const errors = {};
  if (a.fullName.length < 2) errors.fullName = 'Please enter your full name.';
  if (!EMAIL_RE.test(a.email)) errors.email = 'Please enter a valid email address.';
  if (a.phone && !/^[+\d][\d\s()-]{6,}$/.test(a.phone)) errors.phone = 'Please enter a valid phone number.';
  if (!CATEGORIES.includes(a.category)) errors.category = 'Please choose how you are attending.';
  return { attendee: a, errors };
}

// What the browser is allowed to see.
export const publicView = (r) => ({
  ticketId: r.ticketId, fullName: r.fullName, category: r.category, organization: r.organization,
  checkedIn: r.checkedIn, checkedInAt: r.checkedInAt,
});
export const staffView = (r) => ({ ...publicView(r), email: r.email, phone: r.phone, source: r.source, checkedInBy: r.checkedInBy, registeredAt: r.registeredAt });
