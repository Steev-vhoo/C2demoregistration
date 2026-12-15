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
const unquote = (v) => String(v || '').trim().replace(/^["']|["']$/g, '').trim();
// Accepts the bare ID or the whole sheet URL.

// Rebuilds the private key from whatever was pasted: literal \n, spaces instead of line
// breaks, quotes, a trailing comma, or the whole JSON key file all work.
export function normalizeKey(raw) {
  let s = String(raw || '').replace(/\\n/g, '\n');
  const m = s.match(/-----BEGIN ([A-Z ]*?)PRIVATE KEY-----([\s\S]*?)-----END [A-Z ]*?PRIVATE KEY-----/);
  if (!m) return '';
  const label = `${m[1]}PRIVATE KEY`;
  const body = m[2].replace(/[^A-Za-z0-9+/=]/g, '');
  return `-----BEGIN ${label}-----\n${body.match(/.{1,64}/g)?.join('\n') || ''}\n-----END ${label}-----\n`;
}

// Credentials from GOOGLE_SERVICE_ACCOUNT_JSON (whole key file) or the separate variables.
function creds() {
  let email = unquote(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL);
  let rawKey = process.env.GOOGLE_PRIVATE_KEY || '';
  const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (json) {
    try { const j = JSON.parse(json); email = j.client_email || email; rawKey = j.private_key || rawKey; } catch {}
  }
  // Someone may paste the whole JSON file into GOOGLE_PRIVATE_KEY.
  if (!email) email = (rawKey.match(/"client_email"\s*:\s*"([^"]+)"/) || [])[1] || '';
  return { email, key: normalizeKey(rawKey), rawKey };
}

const SHEET_ID = (unquote(process.env.GOOGLE_SHEET_ID).match(/\/d\/([a-zA-Z0-9_-]+)/) || [])[1] || unquote(process.env.GOOGLE_SHEET_ID);
const MOCK = process.env.MOCK_SHEETS === '1';
const API = 'https://sheets.googleapis.com/v4/spreadsheets';

let client;
function auth() {
  if (!client) {
    const { email, key } = creds();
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

// Step-by-step connection check for /api/health. Returns [{ step, ok, detail }].
export async function diagnose() {
  const out = [];
  const add = (step, ok, detail) => { out.push({ step, ok, detail }); return ok; };
  if (MOCK) { add('Mode', true, 'MOCK_SHEETS=1 (local file, not Google)'); return out; }
  const { email, key, rawKey } = creds();
  const b64 = key.split('\n').filter((l) => l && !l.startsWith('-----')).join('');
  if (!add('GOOGLE_SERVICE_ACCOUNT_EMAIL is set', /@.+\.iam\.gserviceaccount\.com$/.test(email),
    email ? `Value: ${email}${/iam\.gserviceaccount\.com$/.test(email) ? '' : ' — this should be the client_email from the JSON key, ending in .iam.gserviceaccount.com'}` : 'Missing in Vercel.')) return out;
  if (!add('GOOGLE_PRIVATE_KEY looks valid', !!key && b64.length >= 1200,
    !rawKey ? 'Missing in Vercel.'
      : !key ? 'Could not find both -----BEGIN PRIVATE KEY----- and -----END PRIVATE KEY----- in the value.'
      : `Key body is ${b64.length} characters${b64.length < 1200 ? ' — too short, so part of it was not copied. A Google key is about 1,620 characters. Copy private_key again from the JSON file.' : ' (expected about 1,620).'}`)) return out;
  if (!add('GOOGLE_SHEET_ID is set', /^[a-zA-Z0-9_-]{25,}$/.test(SHEET_ID), SHEET_ID ? `Using ID: ${SHEET_ID}` : 'Missing in Vercel.')) return out;
  try {
    await auth().getAccessToken();
    add('Google accepted the service account key', true, '');
  } catch (e) {
    add('Google accepted the service account key', false, `${googleMessage(e)} — key body is ${b64.length} characters (a Google key is about 1,620). If it says DECODER or unsupported, the key text itself is damaged. Easiest fix is to set GOOGLE_SERVICE_ACCOUNT_JSON to the whole contents of the downloaded .json file. Otherwise check the key and email come from the same JSON file and the key was not deleted in Google Cloud.`);
    return out;
  }
  try {
    const meta = await gs('?fields=properties.title,sheets.properties.title');
    add('Can open the spreadsheet', true, `"${meta.properties.title}" — tabs: ${meta.sheets.map((s) => s.properties.title).join(', ')}`);
  } catch (e) {
    const msg = googleMessage(e);
    let hint = '';
    if (/has not been used|is disabled|SERVICE_DISABLED/i.test(msg)) hint = 'Enable the Google Sheets API in the same Google Cloud project as the service account, wait 2 minutes, then reload.';
    else if (e.response?.status === 404) hint = 'The sheet ID is wrong. Copy the part of the sheet URL between /d/ and /edit.';
    else if (e.response?.status === 403) hint = `Share the sheet with ${email} as Editor.`;
    else if (/not supported for this document/i.test(msg)) hint = 'This is an uploaded Excel file, not a Google Sheet. Open it and use File → Save as Google Sheets, then use the new sheet\'s ID.';
    add('Can open the spreadsheet', false, `${msg}${hint ? ' → ' + hint : ''}`);
    return out;
  }
  try {
    headersReady = false;
    await ensureSheet();
    add(`Can write to the "${SHEET_NAME}" tab`, true, 'Headers are in place. You are ready to go.');
  } catch (e) {
    const msg = googleMessage(e);
    add(`Can write to the "${SHEET_NAME}" tab`, false, `${msg}${e.response?.status === 403 ? ` → The sheet is shared as Viewer/Commenter. Change ${email} to Editor.` : ''}`);
  }
  return out;
}

export function googleMessage(e) {
  return e?.response?.data?.error?.message || e?.response?.data?.error_description || e?.message || String(e);
}
