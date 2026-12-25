# Middleman Mafia HQ (admin)

Private admin dashboard for the digital twin business. React + Vite + GSAP, deployed on Netlify.
It ships with **demo data** so you can click through every page before anything is connected.

## Pages
Dashboard, Calls, Leads (board / cards / list, drag between stages, CSV import and export), Websites,
Active Numbers, Buy a Number, Campaigns, Clients (follow-ups and repeat codes), Partners (job ledger and printable statement), Assistants, Settings.
Top bar: search, site guide, notifications, avatar menu (profile, change password, link email, sign out).

## Run
```
npm install
npm run dev
```

## Go live (in this order)
1. **Login:** create a Supabase project, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Netlify. Create your one user in Supabase and turn off public sign-ups.
2. **Airtable:** add `AIRTABLE_TOKEN` (and `AIRTABLE_BASE_ID`) in Netlify. `netlify/functions/airtable.js` reads the tables. Next step is replacing `src/data/mock.js` with calls to it. Also set `ADMIN_EMAIL`: the function rejects anyone not signed in as that address. If you change your login email, update it.
3. **CallFire:** add `CALLFIRE_LOGIN` and `CALLFIRE_PASSWORD` in Netlify only. `netlify/functions/callfire.js` is a stub until the endpoints are confirmed.

Never put the Airtable token or CallFire login in the front end or in chat.
