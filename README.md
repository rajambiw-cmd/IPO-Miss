# IPOmiss

IPOmiss is a mobile-first Indian IPO watchlist and closing-day reminder app. It uses Next.js App Router, PostgreSQL, Resend email, Meta WhatsApp Cloud API, a password-protected admin panel, and a GitHub Actions schedule that checks for due reminders every 15 minutes.

> **Sample data:** The six listings seeded on first database access are fictional examples, not live IPOs or investment information. Confirm real dates and application details with an exchange or broker.

## Before launch

- Node.js 22.x and npm. `package.json` pins Vercel builds to Node 22 LTS for compatibility with the current Next.js version.
- A GitHub repository and Vercel account.
- A hosted PostgreSQL database (Supabase Postgres works).
- A Resend account for email and/or a Meta WhatsApp Cloud API app for WhatsApp.

## 1. Run and validate locally

From the project directory:

```powershell
npm install
Copy-Item .env.example .env.local
```

Edit `.env.local` and set `DATABASE_URL` to a reachable PostgreSQL connection. The app creates its tables and inserts sample IPOs on the first API request. Start and validate it:

```powershell
npm run lint
npm run typecheck
npm run build
```

Start the development server in its own terminal:

```powershell
npm run dev
```

Open `http://localhost:3000`. The app needs a working database before IPO cards, subscriptions, or alerts can be used. No provider credentials are needed to build, but delivery requests will be reported as failed until a provider is configured.

## 2. Connect PostgreSQL

Create a Supabase project, then copy its PostgreSQL connection string from **Project Settings → Database → Connection string**. Use a connection method that supports serverless workloads (Supabase's pooler is suitable) and set it as `DATABASE_URL`. Keep credentials private; never commit `.env.local`.

The app applies its `CREATE TABLE IF NOT EXISTS` schema and sample seed data on first database access. The seed includes a listing closing on the database's initialization day and upcoming/closed examples. All date and time decisions in the app use `Asia/Kolkata`, not the database server timezone.

## 3. Configure notification providers

### Email (Resend)

1. Create a Resend API key.
2. Verify a sender domain in Resend.
3. Configure `RESEND_API_KEY` and `EMAIL_FROM` (for example, `IPOmiss <alerts@your-verified-domain>`).

Resend's onboarding sender is restricted and is not suitable for sending to arbitrary friends. Use a verified sender to test delivery to another person.

### WhatsApp (Meta Cloud API)

1. Set up a Meta app with the WhatsApp product.
2. Copy the access token to `WHATSAPP_TOKEN` and the sender's phone-number ID to `WHATSAPP_PHONE_ID`.
3. For a test deployment, set `WHATSAPP_TEST_PHONE_ID` to Meta's test sender ID and set `WHATSAPP_TEST_MODE=true`. This routes subscription confirmations, scheduled alerts, and admin simulations through the test sender. The **Test instant alert** dialog also has a per-message sandbox toggle.
4. Add your friend's WhatsApp number as an allowed test recipient in Meta's WhatsApp API setup and complete Meta's displayed opt-in/join step before sending.

Meta may require approved templates for business-initiated WhatsApp messages outside its customer-service window. IPOmiss currently sends text messages; the Meta test sender is appropriate for a friend trial, but production proactive reminders require an approved template flow. Set `WHATSAPP_TEST_MODE=false` and use the production phone-number ID only after completing Meta's production setup.

## 4. Push to GitHub

This workspace is not currently connected to a Git remote. Create an empty GitHub repository, then run these PowerShell commands from the project directory. Replace the sample repository URL with your own:

```powershell
Set-Location "C:\Users\Ambiw\Desktop\IPO Web"
git init
git add .
git status --short
git check-ignore .env.local
git commit -m "Prepare IPOmiss for deployment"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/ipomiss.git
git push -u origin main
```

`git check-ignore .env.local` should print `.env.local`. If you already initialized Git, skip `git init`; if `origin` already exists, use `git remote set-url origin https://github.com/YOUR-USERNAME/ipomiss.git`. Authenticate with GitHub's browser/credential-manager prompt; do not put a personal access token in the URL or source files.

## 5. Deploy the public URL on Vercel

1. In Vercel, choose **Add New → Project**, import the GitHub repository, and keep the detected Next.js build settings (`npm run build`).
2. Add these environment variables in **Project Settings → Environment Variables**. Add them to Production; add Preview too if you will test preview URLs.
   - `DATABASE_URL` — hosted PostgreSQL connection string.
   - `ADMIN_PASSWORD` — a strong, unique admin password.
   - `CRON_SECRET` — a separate random secret; generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
   - `APP_URL` — the public origin from Vercel, e.g. `https://your-project.vercel.app`, with no trailing slash.
   - `RESEND_API_KEY` and `EMAIL_FROM`.
   - `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, and `WHATSAPP_TEST_PHONE_ID`.
   - `WHATSAPP_TEST_MODE=true` while testing with Meta's test sender.
3. Deploy. Copy the generated public `*.vercel.app` URL into `APP_URL`, save, and redeploy so notification links use the final URL.
4. Open the public URL once to initialize the database and verify the dashboard loads. The initial data is illustrative and will not update itself with real exchange listings.

`vercel.json` selects the Next.js framework. The 15-minute scheduler is deliberately **not** a Vercel Cron entry: Vercel Cron uses UTC and the Hobby plan only allows daily execution, so a `*/15` Vercel Cron would fail on that plan. See [Vercel Cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing).

## 6. Enable the 15-minute IST alert check

The workflow at `.github/workflows/ipo-alert-cron.yml` calls the deployed `/api/cron` endpoint every 15 minutes and also supports manual dispatch:

1. In the GitHub repository, open **Settings → Secrets and variables → Actions**.
2. Add repository secrets:
   - `IPOMISS_APP_URL` — the same public Vercel origin as `APP_URL`, without a trailing slash.
   - `CRON_SECRET` — exactly the same value configured in Vercel.
3. Ensure GitHub Actions is enabled and this workflow is on the repository's default branch. Check **Actions → IPO closing-day reminders** for run history. The `workflow_dispatch` button is useful to verify connectivity; it only sends alerts that are due now.

GitHub's cron expression is UTC; the endpoint computes the current Indian date/time using `Asia/Kolkata`. Every 15-minute UTC interval includes the 9:30 AM IST, 1:00 PM IST, and 4:00 PM IST checkpoints. GitHub may delay scheduled workflow starts during high load, so a due reminder is caught up on the next run before the listing closes. For a stricter production delivery SLA, use a paid scheduler with timezone support (such as Vercel Pro Cron or a managed scheduler) and call the same authenticated endpoint. GitHub scheduled workflows also depend on repository Actions availability and run from the default branch.

## 7. Friend test checklist

Give your friend the public Vercel URL. For a complete test, first make sure Resend is verified and the friend's WhatsApp number is an opted-in Meta test recipient.

1. **Instant email:** On `/`, select **Test instant alert**, enter your friend's email, leave Email checked, and send. Verify the message arrives and the admin delivery log records `sent`.
2. **Instant WhatsApp:** In the same dialog, enter the friend's number with the `+91` prefix, check WhatsApp, keep **Use WhatsApp sandbox sender** checked, and send. Verify WhatsApp delivery and the test log.
3. **Subscription:** Pick an open or upcoming sample IPO, click **Notify me**, choose the channels, and activate. The subscription should be stored and send an immediate confirmation.
4. **Last-day stages now:** Sign in at `/admin` using `ADMIN_PASSWORD`, select that IPO, and press **Simulate all 3 stages**. This sends real messages to its subscribers via the configured provider channels. Verify the three stage rows and channel statuses under **Recent notification logs**.
5. **Manage/unsubscribe:** Open `/my-alerts`, look up the subscription using the same email or phone, check stage status, and test **Unsubscribe**.
6. **Scheduled checker:** In GitHub Actions, run **IPO closing-day reminders → Run workflow** and confirm the request succeeds. For messages at arbitrary times, use the instant test or admin simulation instead; the cron only sends actual closing-day stages when they are due.

Admin simulation intentionally skips a stage/channel already marked sent, preventing duplicate reminders. Use a new subscription/IPO when you want to test the same reminder stage again.

## Alert schedule and operational notes

- Morning: 9:30 AM IST on closing day.
- Countdown: four hours before that IPO's configured close time (1:00 PM for a 5:00 PM close).
- Final: one hour before close (4:00 PM for a 5:00 PM close).

The admin form defaults to 5:00 PM IST and supports a custom close time; preview, reminder copy, and cron scheduling all use that value. Delivery rows are claimed under a database row lock. Successful channel/stage deliveries are not sent twice; failed rows can be retried by later scheduled runs before close. Provider failures are recorded in `/admin`, not reported as successful sends.

## Pages

- `/` — IPO dashboard, subscription modal, and instant test alert.
- `/my-alerts` — look up subscriptions by the email or WhatsApp contact used to subscribe; inspect stages or unsubscribe.
- `/admin` — password-protected IPO management, subscriber counts, delivery logs, and closing-day simulation.

The sample IPO data is for product testing only. Do not treat it as current market information or investment advice.
