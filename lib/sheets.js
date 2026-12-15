// Google Sheets storage. One row per attendee.
// Set MOCK_SHEETS=1 to use a local JSON file instead (local development only).
import { JWT } from 'google-auth-library';
import fs from 'node:fs';

export const HEADERS = [
  'Ticket ID', 'Registered At', 'Full Name', 'Email', 'Phone', 'Category',
  'Organization / Graduate Name', 'Source', 'Checked In', 'Checked In At', 'Checked In By',
];
const LAST_COL = String.fromCharCode(64 + HEADERS.length); // "K"
const COL = Object.fromEntries(HEADERS.map((h, i) => [h, i]));

const SHEET_NAME = process.env.SHEET_NAME || 'Registrations';
const SHEET_ID = process.env.GOOGLE_SHEET_ID;
const MOCK = process.env.MOCK_SHEETS === '1';
const API = 'https://sheets.googleapis.com/v4/spreadsheets';

let client;
function auth() {
  if (!client) {
    const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    // Accepts the key pasted with literal \n sequences or real line breaks, with or without surrounding quotes.
    const key = (process.env.GOOGLE_PRIVATE_KEY || '').trim().replace(/^"|"$/g, '').replace(/\\n/g, '\n');
    if (!email || !key || !SHEET_ID) {
      throw new Error('Google Sheets is not configured: set GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY and GOOGLE_SHEET_ID.');
    }
    client = new JWT({ email, key, scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  }
  return client;
}

async function gs(path, opts = {}) {
  const res = await auth().request({ url: `${API}/${SHEET_ID}${path}`, ...opts });
  return res.data;
}

const range = (r) => encodeURIComponent(`'${SHEET_NAME}'!${r}`);

let headersReady = false;
async function ensureSheet() {
  if (headersReady) return;
  const meta = await gs('?fields=sheets.properties.title');
  const exists = meta.sheets.some((s) => s.properties.title === SHEET_NAME);
  if (!exists) {
    await gs(':batchUpdate', { method: 'POST', data: { requests: [{ addSheet: { properties: { title: SHEET_NAME, gridProperties: { frozenRowCount: 1 } } } }] } });
  }
  const head = await gs(`/values/${range(`A1:${LAST_COL}1`)}`);
  if (!head.values || !head.values[0] || head.values[0][0] !== HEADERS[0]) {
    await gs(`/values/${range(`A1:${LAST_COL}1`)}?valueInputOption=RAW`, { method: 'PUT', data: { values: [HEADERS] } });
  }
  headersReady = true;
}

function toRecord(row, rowNumber) {
  const get = (h) => (row[COL[h]] ?? '').toString();
  return {
    row: rowNumber,
    ticketId: get('Ticket ID'),
    registeredAt: get('Registered At'),
    fullName: get('Full Name'),
    email: get('Email'),
    phone: get('Phone'),
    category: get('Category'),
    organization: get('Organization / Graduate Name'),
    source: get('Source'),
    checkedIn: get('Checked In').toUpperCase() === 'YES',
    checkedInAt: get('Checked In At'),
    checkedInBy: get('Checked In By'),
  };
}

function toRow(r) {
  return [r.ticketId, r.registeredAt, r.fullName, r.email, r.phone, r.category, r.organization,
    r.source, r.checkedIn ? 'YES' : 'NO', r.checkedInAt || '', r.checkedInBy || ''];
}

// ---------- mock backend (local dev) ----------
const MOCK_FILE = '.mock-data.json';
const mockRead = () => (fs.existsSync(MOCK_FILE) ? JSON.parse(fs.readFileSync(MOCK_FILE, 'utf8')) : []);
const mockWrite = (rows) => fs.writeFileSync(MOCK_FILE, JSON.stringify(rows, null, 2));

// ---------- public API ----------
export async function listAll() {
  if (MOCK) return mockRead().map((r, i) => toRecord(r, i + 2));
  await ensureSheet();
  const data = await gs(`/values/${range(`A2:${LAST_COL}`)}`);
  return (data.values || []).map((r, i) => toRecord(r, i + 2)).filter((r) => r.ticketId);
}

export async function append(record) {
  if (MOCK) { const rows = mockRead(); rows.push(toRow(record)); mockWrite(rows); return; }
  await ensureSheet();
  // RAW so phone numbers like "+233..." and "024..." are kept as typed.
  await gs(`/values/${range(`A:${LAST_COL}`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: 'POST', data: { values: [toRow(record)] },
  });
}

export async function markCheckedIn(record, by) {
  const at = nowStamp();
  const vals = ['YES', at, by || ''];
  if (MOCK) {
    const rows = mockRead();
    const r = rows[record.row - 2];
    r[COL['Checked In']] = vals[0]; r[COL['Checked In At']] = vals[1]; r[COL['Checked In By']] = vals[2];
    mockWrite(rows);
  } else {
    const startCol = String.fromCharCode(65 + COL['Checked In']);
    await gs(`/values/${range(`${startCol}${record.row}:${LAST_COL}${record.row}`)}?valueInputOption=RAW`, {
      method: 'PUT', data: { values: [vals] },
    });
  }
  return { ...record, checkedIn: true, checkedInAt: at, checkedInBy: by || '' };
}

// Human-readable timestamp in Ghana time (GMT, no DST).
export function nowStamp() {
  return new Date().toLocaleString('en-GB', { timeZone: process.env.EVENT_TIMEZONE || 'Africa/Accra', hour12: false })
    .replace(',', '');
}
