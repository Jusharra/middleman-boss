# Middleman Mafia HQ (admin)

Private admin dashboard for the digital twin business. React + Vite + GSAP, deployed on Netlify.
It shows **sample data** until Airtable is connected.

## Pages
Dashboard, Calls (each with its campaign: the niche of the number's area, or of its website), Leads (potential partners: board / cards / list, drag between stages, CSV import; totals on top for customers who called or sent a form, by date and website, in `src/lib/leadTotals.js`), Websites,
Google Listings (a list you keep by hand, grouped by Google account; saved in the Airtable Google Listings table),
Rankings,
Active Numbers, Buy a Number, Campaigns (the list of niches: add, score, compare, and pick the ones that become websites), Clients (every customer whose job came through a site: job stage, follow-ups and repeat codes), Partners (opportunities board, forecast, pipelines, bulk actions, and a profile for each partner with jobs and a printable statement), Assistants, Settings.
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

## Business email

Inboxes are added on the Outreach page. Yahoo and Hostinger need an app password, because neither offers a sign-in that this site can use. Gmail signs in with Google (an app password also works where Google allows it): the form explains how to make an OAuth client in Google's Personal mode, one per Gmail account, with `/api/google/callback` as its redirect address. The password is encrypted with a key made from `SESSION_SECRET` before it is saved in the Airtable Inboxes table, and never goes back to the page. If `SESSION_SECRET` changes, type the passwords in again.

The `check-mail` function reads each inbox over IMAP every 15 minutes without marking anything as read. The rules in `netlify/lib/sort.js` pick what HQ keeps: Netlify form emails, Airtable intake emails (from airtableemail.com, with a subject like "New roadside call: Flat Tire in Fresno"), emails from leads and partners, emails about the inbox's service, a few companies the business runs on, and any words you asked for. Only those are opened and saved in the Emails table. An inbox can also read one folder (a label in Gmail): then HQ keeps everything in that folder and never looks at the rest. HQ makes the folder if it is missing; you add the filter that fills it. The first check looks back 30 days, or takes everything in the folder. A reply is sent, or saved as a draft, only when you click.

## Website Builder

Campaigns has a "Build this site" button on each niche without a website. It opens the builder with the niche filled in.

- **Pages:** a new site starts with 15 service pages and 15 location pages, plus home and contact. The location pages are the launch city and the 14 biggest towns around it. Add more services, cities or any other page at any time. A niche can be in any industry, as long as people call for it and the provider goes to the customer. Eighteen niches have a built-in list of 15 service pages (`src/lib/nichePlans.js`). For any other niche, "Plan the service pages" asks the AI writer.
- **Drafts:** saved by themselves. The text and photos are in Netlify Blobs; the Airtable table `Website Drafts` holds one row per draft with its name, city and status. The browser keeps its own copy too.
- **Launch tracker:** sits at the top of the builder and of Quick Edit. It shows five phases (plan pages, business details, write, photos & proof, go live), what is missing in each, and opens the right section. Both read `src/lib/launchTracker.js`, so a new step reaches every website. Only the home page has to be written to publish.
- **Publish:** makes a Netlify project and uploads plain HTML, without GitHub. Connect Netlify once under Go live with a personal access token. HQ keeps it encrypted in the `Connections` table. Publishing waits until the home page is written and every fact is checked. Pages that are not written stay out.
- **Proof:** every service and city page has Stats, Case study and Project sections to fill with real content. The preview marks the empty ones, visitors never see them, and two pages with the same one stop a publish.
- **Forms:** quote and contact forms use Netlify Forms. Netlify emails each request to the website's own address and calls `/api/form-lead`, which adds a new lead to Clients. The address never shows on a website. There is no shared address: HQ suggests the Outreach inbox named after the website or its niche, and you can set another under Calls & quotes or Settings > Website forms. That card also connects every waiting website with one button. Connecting a website that ignored its forms switches them on in Netlify and rebuilds it once.
- **Brand and search:** the setup step suggests names that match the search and can check which .com looks free (`/api/domain-check`, Verisign). Guides are longer articles that link to the service pages. SEO check lists what each page is missing. Eighteen looks (`src/lib/tradeLooks.js`) fit different kinds of niches; the rest use the three general templates.
- **NAP:** the business name, address, phone and email sit together in every footer and under Get in touch on Contact. Business details has the fields, in the builder and in Quick Edit. On a site that was not made here, Quick Edit adds the address at the end of its footer and Contact page (`netlify/lib/siteNap.js`).
- **Before and after jobs, and reviews:** Photos & proof has both, in the builder and in Quick Edit (`src/components/ProofPanel.jsx`). Each photo can be uploaded or chosen from Google Drive. A job shows on the pages ticked for it as a slider, a flip card or side by side; Automatic picks one per website. Google reviews come through the SerpApi key from Rankings (2 searches each time), and only the ticked ones are shown. They are a copy and don't update by themselves. `src/lib/proof.js` makes the blocks. On a live site `netlify/lib/siteProof.js` writes them into the page's own file, or into `hq-proof.js` when many pages share one file.
- **Menus:** six kinds of menu in `src/lib/menus.js`. Every design starts with its own kind, line style and words, and Site style can pick another kind, in the builder and in Quick Edit. A website made here has the menu in every page. Any other website gets it from one file, `hq-menu.js`, which covers the website's own menu in the browser (`netlify/lib/siteMenu.js`). New pages that Quick Edit adds join the menu when HQ made it.
- **Later changes:** Quick Edit opens these websites from the copy HQ keeps of their files, and can undo the last publish. The builder asks before it replaces Quick Edit changes.

## Quick Edit

Quick Edit has the builder's sections for websites that are already live. It reads the live page, finds each text, color and photo in the site's own files, and changes only those. Site style replaces a color wherever the site uses it. Photos & proof swaps a photo in its own file, or by address when the site only links to one. New photos wait in Netlify Blobs until you publish. It can't swap the layout of a built site.

- **New pages:** Services, Locations, Guides and Other pages each add pages to a live website. Write pages fills the empty ones, and a page goes live once every fact the writer used is ticked. Each new page is a finished HTML file with the live home page's own header, footer and styles (`netlify/lib/sitePages.js`), so it works on every kind of website. It is linked from the home page, and added to `sitemap.xml` when the site keeps one in its repo. HQ publishes up to 20 at a time. A new page keeps the header it was made with.
- **Cities:** a site with a list of cities gets its own city pages, as before. Other sites get a new location page.
- **Brand facts:** shown on the home page and used by the AI writer. Empty ones never show.
- **SEO check:** reads the open page, live or new, with the builder's rules (`src/lib/seoCheck.js`).

## Campaign research

Campaigns shows how many SerpApi searches are left (`src/components/SearchCredits.jsx`), and research buttons switch off when there are not enough.

"Cities and keywords" on a niche ranks US cities for it. City populations come from GeoNames (CC BY 4.0) in `src/lib/usCities.json`, made from the `all-the-cities` package. The rest comes from the SerpApi key on the Rankings page: interest by state (Google Trends) and keyword ideas use 2 searches, and each page one check uses 1. Results are saved per niche in Netlify Blobs, so opening them again is free. Adding a niche starts this by itself with up to 7 searches: keywords and states first, then page one in the best five cities (`src/lib/researchRunner.jsx`). It runs while HQ is open on any page, carries on next time if HQ was closed, and the bell shows when it is ready or why it stopped. `src/lib/research.js` holds the score and the rules. It does not know monthly search counts or how strong a competing site is.

Import on Campaigns reads a CSV with the columns Niche, Industry, Trade / Category, Typical Ticket and Note (`nichesFromCsv` in `src/lib/niches.js`; only Niche is required). Imported niches are drafts: still being considered, with no searches used. Adding one by hand still researches it, unless it is saved as a draft.

Niches that were on the list before research existed have a Research button, and Campaigns has one button for all of them, which shows the searches it needs first. "New cities" checks 5 more (5 searches), drawn by chance from the 60 best cities that fit the rules and were never checked, in different states where it can.

## Keyword rankings

Rankings shows where each website stands in Google for its keywords. HQ reads Google through [SerpApi](https://serpapi.com): paste its key on the page, and HQ encrypts it with a key made from `SESSION_SECRET` before saving it in the Airtable Connections table. The `check-rankings` function runs every 4 hours and checks each keyword once a week, searching as if from the keyword's city. It reads up to 3 pages of Google (30 results) and stops as soon as the website turns up, so one keyword uses 1 to 3 searches. The newest result is on the Keywords row, and every check is a row in Rank History. Keywords without a Site are not checked. Each check also keeps what page one looked like, which gives the next steps, the questions to answer and the places to post.

Under each keyword is a plan made from real pages. `netlify/lib/siteRead.js` reads the website's own public pages (up to 60, free, when Rankings opens and the last reading is over 12 hours old, or with "Read it again") and, once a month per keyword, the businesses on page one. `src/lib/seoPlan.js` turns both into a page strength score, what page one covers and the page does not, places to post, whole-site checks, and keywords to add next from Campaigns research. HQ notes what changed between two readings and shows the position before and after. Readings are kept in Netlify Blobs (`google-research`), not in Airtable.

Each website also gets a percent: `siteView` in `src/lib/seoPlan.js` grades it on the owner's build list (web address, titles, headings, questions and related searches, 15 service and 15 location pages, guides, links between pages, described pictures, calls and quote forms, schema and social links), and each line has a weight. It says how well the site is built, not where it ranks. X, LinkedIn, Instagram, Facebook and Yelp always lead the list of places to post.

Social links live in `src/lib/social.js`. They are typed under Business details in the builder and Quick Edit, and go into the same footer and Contact block as the name, address and phone, and into the page's business details for Google.

## Billing

A partner's page has Deal and billing: pay per call, commission, flat fee, or a mix, with the day billing starts. `src/lib/billing.js` works out what is open from calls, finished jobs and months. Nothing before the start day is billed.

- **Invoices:** the Billing page sends them through Stripe, which emails the partner and takes the payment. Nothing goes out until you check the lines and press Send invoice.
- **Stripe key:** paste a live restricted key with Write for Customers and Invoices on the Billing page. HQ encrypts it with a key made from `SESSION_SECRET` in the Airtable Connections table and never sends it back.
- **No double billing:** each invoice is one Revenue Ledger row, saved before the email goes out. Its Items field lists what was billed. Cancelling an invoice frees those items.
- **Paid invoices:** HQ asks Stripe when the Billing page opens, and `check-invoices` asks every hour. A paid invoice also marks its jobs as paid.

## Jobs and check-in

A partner's page has Jobs and CRM: what they track jobs in, what came of the customers you sent, and their jobs. HQ does not read any CRM directly yet.

"Make their link" gives the partner a private page, `/checkin/<key>`, with no sign-in. It lists only that partner's own recent callers and open jobs. They tap Got the job, Still talking or Didn't get it, and type the job total. `netlify/lib/jobs.js` checks every answer against that list and saves it in Opportunities with the share from the deal. A new link switches the old one off.

## Leads and partners

Every business is one record in the Airtable Partners table. Its Stage decides the page: Prospect, In Conversation, Free Trial, Pitched and Not Ready - Follow Up show on Leads; Appointment, Ballpark To Send, Ballpark Sent, Negotiating, Paying, Exclusive and Churned show on Partners. The names shown on screen are in `src/lib/partners.js`. A new stage has to exist in Airtable first. Moving someone to Paying or Exclusive also turns their free trial area and phone number into paid ones. Forecast lists the Territories that have no partner yet.

Every business has three labels: industry (Home Services), trade (Plumbing) and services (Water Heater). The list is the Airtable Niches table, one row per service, where Category holds the trade. Add or rename a label there and the menus follow. "Add one that isn't listed" in HQ adds a row there too.
