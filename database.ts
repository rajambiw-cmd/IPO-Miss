import { Pool } from "pg";
import { addDays, istDate } from "@/lib/time";

const globalForPg = globalThis as unknown as { pgPool?: Pool; dbReady?: Promise<void> };
function databaseSslOptions() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return undefined;
  try {
    const host = new URL(connectionString).hostname;
    if (["localhost", "127.0.0.1", "::1"].includes(host)) return undefined;
  } catch {
    return { rejectUnauthorized: false };
  }
  return { rejectUnauthorized: false };
}

const pool =
  globalForPg.pgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: databaseSslOptions(),
  });

if (process.env.NODE_ENV !== "production") globalForPg.pgPool = pool;

export async function query<T extends import("pg").QueryResultRow = import("pg").QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<import("pg").QueryResult<T>> {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured. Add a PostgreSQL connection string to .env.local.");
  }
  await ensureDatabase();
  return pool.query<T>(text, values);
}

async function ensureDatabase(): Promise<void> {
  if (!globalForPg.dbReady) {
    globalForPg.dbReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ipos (
          id BIGSERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT NOT NULL UNIQUE,
          category TEXT NOT NULL CHECK (category IN ('Mainboard', 'SME')),
          open_date DATE NOT NULL,
          close_date DATE NOT NULL,
          close_time TIME NOT NULL DEFAULT '17:00',
          price_band TEXT NOT NULL,
          lot_size INTEGER NOT NULL,
          min_investment NUMERIC(12, 2) NOT NULL,
          subscription_status TEXT NOT NULL DEFAULT '—',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS subscriptions (
          id BIGSERIAL PRIMARY KEY,
          ipo_id BIGINT NOT NULL REFERENCES ipos(id) ON DELETE CASCADE,
          user_name TEXT,
          user_email TEXT,
          user_whatsapp TEXT,
          notify_email BOOLEAN NOT NULL DEFAULT TRUE,
          notify_whatsapp BOOLEAN NOT NULL DEFAULT FALSE,
          morning_sent BOOLEAN NOT NULL DEFAULT FALSE,
          four_hr_sent BOOLEAN NOT NULL DEFAULT FALSE,
          one_hr_sent BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CHECK (notify_email OR notify_whatsapp)
        );
        CREATE INDEX IF NOT EXISTS subscriptions_ipo_idx ON subscriptions(ipo_id);
        CREATE INDEX IF NOT EXISTS subscriptions_email_idx ON subscriptions(LOWER(user_email));
        CREATE INDEX IF NOT EXISTS subscriptions_phone_idx ON subscriptions(user_whatsapp);
        CREATE TABLE IF NOT EXISTS notification_logs (
          id BIGSERIAL PRIMARY KEY,
          subscription_id BIGINT REFERENCES subscriptions(id) ON DELETE CASCADE,
          ipo_id BIGINT NOT NULL REFERENCES ipos(id) ON DELETE CASCADE,
          channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
          alert_stage TEXT NOT NULL CHECK (alert_stage IN ('morning', '4hr', '1hr', 'test', 'confirmation')),
          status TEXT NOT NULL CHECK (status IN ('sent', 'pending', 'failed')),
          error TEXT,
          sent_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE(subscription_id, channel, alert_stage)
        );
      `);
      await seedIpos();
    })().catch((error) => {
      globalForPg.dbReady = undefined;
      throw error;
    });
  }
  await globalForPg.dbReady;
}

async function seedIpos(): Promise<void> {
  const today = istDate();
  const seeds = [
    ["Aarohan Mobility", "aarohan-mobility", "Mainboard", addDays(today, -2), today, "₹186 – ₹196", 76, 14896, "4.2x"],
    ["Nivara Diagnostics", "nivara-diagnostics", "SME", addDays(today, 1), addDays(today, 4), "₹92 – ₹98", 1200, 117600, "—"],
    ["Kaveri Solar Systems", "kaveri-solar-systems", "Mainboard", addDays(today, 3), addDays(today, 6), "₹310 – ₹326", 46, 14996, "—"],
    ["Bluepeak Logistics", "bluepeak-logistics", "SME", addDays(today, -8), addDays(today, -5), "₹118 – ₹124", 1000, 124000, "18.6x"],
    ["Sattva Foods", "sattva-foods", "Mainboard", addDays(today, -11), addDays(today, -8), "₹205 – ₹216", 69, 14904, "7.1x"],
    ["Oriole Engineering", "oriole-engineering", "SME", addDays(today, -15), addDays(today, -12), "₹64 – ₹68", 2000, 136000, "2.8x"],
  ] as const;
  for (const [name, slug, category, open, close, price, lot, investment, status] of seeds) {
    await pool.query(
      `INSERT INTO ipos (name, slug, category, open_date, close_date, price_band, lot_size, min_investment, subscription_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (slug) DO NOTHING`,
      [name, slug, category, open, close, price, lot, investment, status],
    );
  }
}

export async function getPool(): Promise<Pool> {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured. Add a PostgreSQL connection string to .env.local.");
  }
  await ensureDatabase();
  return pool;
}
