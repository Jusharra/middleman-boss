# Middleman Mafia HQ (admin)

Private admin dashboard for the digital twin business. React + Vite + GSAP, deployed on Netlify.
It shows **sample data** until Airtable is connected.

## Pages
Dashboard, Calls, Leads (potential partners only: board / cards / list, drag between stages, CSV import), Websites,
Active Numbers, Buy a Number, Campaigns, Clients (every customer whose job came through a site: job stage, follow-ups and repeat codes), Partners (opportunities board, forecast, pipelines, bulk actions, and a profile for each partner with jobs and a printable statement), Assistants, Settings.
Top bar: search, site guide, notifications, avatar menu (settings, sign out).

## Run
```
npm install
npm run dev
npm test
```

## Go live (in this order)
1. **Login (GitHub, no database):** create a GitHub OAuth app with callback URL `https://YOUR-SITE/api/auth/callback`. In Netlify add `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `ADMIN_GITHUB_USERS` (who is allowed in) and `SESSION_SECRET` (random, 32+ characters). Until all four are set, the site stays in demo mode. Changing `SESSION_SECRET` signs everyone out.
2. **Airtable:** create a personal access token at https://airtable.com/create/tokens with the scopes `data.records:read` and `data.records:write`, limited to the Middleman Mafia HQ base. Add it in Netlify as `AIRTABLE_TOKEN`, set `AIRTABLE_BASE_ID`, and redeploy. Until then the pages show sample data. `netlify/functions/airtable.js` is the only code that talks to Airtable, and `netlify/lib/shape.js` maps tables to pages. Lead moves, CSV imports and number assignments save back to Airtable.
3. **CallFire:** add `CALLFIRE_LOGIN` and `CALLFIRE_PASSWORD` in Netlify only. The site reads your numbers, their call settings and 180 days of inbound calls straight from CallFire, and searches numbers for sale. Each number's page can change its forwarding, keypad menu, greeting, whisper, screening, recording, voicemail and renewal, always after a confirmation. Buy a Number orders one number at a time with your CallFire credit, after a confirmation.

Never put the Airtable token or CallFire login in the front end or in chat.

## Free trials and outreach

Start a free trial by moving a business to the Free Trial stage, on its page or on the Leads board: HQ asks for the number, the service and city, and how many leads are free. Running trials show on the Dashboard and on the business's card. Every 10 minutes the `log-calls` function saves that number's CallFire calls to Airtable, only from the moment the trial began. When the answered calls reach the free amount, the bell alerts you and Outreach has the email ready. HQ never sends it: it opens in your own email for you to send.

## Partner email

A scheduled Claude task (not this site) reads the Gmail inboxes switched on in the Airtable Inboxes table, and keeps one row per partner conversation in Emails: a summary, the next step and a suggested reply saved as a Gmail draft. It never sends anything. This site shows those rows on Outreach and on each partner's page. Conversations are matched by the partner's email address.

## Leads and partners

Every business is one record in the Airtable Partners table. Its Stage decides the page: Prospect, In Conversation, Free Trial, Pitched and Not Ready - Follow Up show on Leads; Appointment, Ballpark To Send, Ballpark Sent, Negotiating, Paying, Exclusive and Churned show on Partners. The names shown on screen are in `src/lib/partners.js`. A new stage has to exist in Airtable first. Moving someone to Paying or Exclusive also turns their free trial area and phone number into paid ones. Forecast lists the Territories that have no partner yet.

Every business has three labels: industry (Home Services), trade (Plumbing) and services (Water Heater). The list is the Airtable Niches table, one row per service, where Category holds the trade. Add or rename a label there and the menus follow. "Add one that isn't listed" in HQ adds a row there too.
