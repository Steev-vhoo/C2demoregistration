# GROW Cohort 2 Graduation — Registration & Check-in

Registration and door check-in for the **MESTx GROW Digital Marketing Programme** Cohort 2 graduation.
Every registration and check-in is written to a Google Sheet.

| Page | Who | What it does |
|---|---|---|
| `/` | Guests | Registration form → QR entry pass |
| `/ticket?id=GROW-XXXXXX` | Guests | Their pass (QR, save as image, share link) |
| `/checkin` | Staff (PIN) | Scan QR codes with the phone camera, search by name/email/phone, register walk-ins, live counts, venue QR poster |
| `/?checkin=CODE` | Guests at the venue | Register **and** check in in one step (reached by scanning the Venue QR poster) |

**How it behaves**
- Registering twice with the same email shows the existing pass (no duplicate rows), so it doubles as "find my ticket".
- Scanning a pass that's already been used shows an amber warning with the time and the station that checked them in.
- Several phones can run `/checkin` at once; the counts refresh every 20 seconds.
- Set `REGISTRATION_OPEN=false` to close online registration. Walk-ins at the desk still work.

## 1. Set up the Google Sheet (≈10 min, one time)

1. Create a Google Sheet (e.g. *GROW Cohort 2 Graduation*). Copy its ID from the URL:
   `https://docs.google.com/spreadsheets/d/`**`THIS_PART`**`/edit`
2. Go to [Google Cloud Console](https://console.cloud.google.com/) → create (or pick) a project.
3. **APIs & Services → Library** → enable **Google Sheets API**.
4. **IAM & Admin → Service Accounts → Create service account** (any name, no roles needed).
5. Open it → **Keys → Add key → Create new key → JSON**. A `.json` file downloads.
6. In the Google Sheet, click **Share** and add the service account's email
   (`…@….iam.gserviceaccount.com`, also in the JSON as `client_email`) as an **Editor**.

The app creates a `Registrations` tab with these columns on first use:

`Ticket ID · Registered At · Full Name · Email · Phone · Category · Organization / Graduate Name · Source · Checked In · Checked In At · Checked In By`

> Don't re-order or insert columns in that tab. Adding extra tabs (pivot tables, charts) is fine.

## 2. Deploy to Vercel

1. Push this folder to a GitHub repository.
2. In Vercel: **Add New → Project → Import** the repo. Leave the framework as **Other**; no build settings needed.
3. Add these **Environment Variables** (Settings → Environment Variables):

| Name | Value |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `client_email` from the JSON key |
| `GOOGLE_PRIVATE_KEY` | `private_key` from the JSON key — paste the whole thing including `-----BEGIN PRIVATE KEY-----` and the `\n`s |
| `GOOGLE_SHEET_ID` | the ID from step 1 (or the whole sheet URL) |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | *(alternative to the email + key)* the entire contents of the JSON key file |
| `CHECKIN_PIN` | a PIN for the check-in team, e.g. `482916` |
| `SHEET_NAME` | *(optional)* tab name, default `Registrations` |
| `REGISTRATION_OPEN` | *(optional)* `false` to close online registration |

4. Deploy. After changing env vars, **redeploy** for them to take effect.

## 3. Fill in the event details

Edit [`public/event-config.js`](public/event-config.js) — date, time, venue, contact email — then commit and push. Vercel redeploys automatically.

## Troubleshooting

Open `https://<your-site>/api/health?pin=YOUR_PIN`. It checks each setup step against Google and says what to fix.

## On the day

- **Self check-in:** on `/checkin`, open the **Venue QR** tab and print or display it at the entrance. Guests scan it, fill in the form, and are registered and checked in at once (Source = `On-site`, Checked In By = `Self check-in`). People who registered earlier enter the same email and are checked in. The code comes from `CHECKIN_PIN`, so changing the PIN invalidates old posters.

- Open `https://<your-site>/checkin` on each door phone, enter the PIN and a station name (e.g. *Main door – Kofi*).
- Tap **Start camera** and point it at guests' QR codes. Green = welcome, amber = already checked in, red = not found.
- No QR? Use **Search** (name, email, phone or code). Not registered at all? Use **Walk-in**.
- Camera access needs HTTPS — the Vercel URL is fine.
- Test the full flow (register → scan) the day before with the real sheet.

## Run locally

```bash
npm install
npm run dev:mock      # no Google needed: data goes to .mock-data.json, PIN is 1234
```
Then open http://localhost:3000. To use a real sheet locally, copy `.env.example` to `.env`, fill it in, and run `npm run dev`.

## Project layout

```
api/            Vercel serverless functions (register, ticket, checkin, walkin, attendees, config)
lib/            Google Sheets access + validation
public/         Static pages, styles, logo, vendored QR libraries (qrcode-generator, jsQR — MIT)
scripts/        Local dev server
```
