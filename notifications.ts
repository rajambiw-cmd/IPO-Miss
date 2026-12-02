import { getPool, query } from "@/lib/database";
import { adjustClockMinutes, formatClockTime } from "@/lib/time";

export type Channel = "email" | "whatsapp";
export type AlertStage = "morning" | "4hr" | "1hr" | "test" | "confirmation";

type IpoInfo = {
  id: number;
  name: string;
  price_band: string;
  lot_size: number;
  min_investment: string | number;
  close_date: string;
  close_time: string;
};

type Recipient = {
  id: number;
  user_name: string | null;
  user_email: string | null;
  user_whatsapp: string | null;
  notify_email: boolean;
  notify_whatsapp: boolean;
};

const stageLabel: Record<AlertStage, string> = {
  morning: "Morning reminder",
  "4hr": "4-hour countdown",
  "1hr": "Final 1-hour reminder",
  test: "Instant test alert",
  confirmation: "Subscription confirmation",
};

function alertCopy(ipo: IpoInfo, stage: AlertStage): string {
  const closeTime = formatClockTime(ipo.close_time);
  if (stage === "confirmation") {
    return `You're subscribed to last-day alerts for ${ipo.name}. We'll remind you on ${ipo.close_date} at 9:30 AM, ${formatClockTime(adjustClockMinutes(ipo.close_time, -240))}, and ${formatClockTime(adjustClockMinutes(ipo.close_time, -60))} IST.`;
  }
  if (stage === "morning") return `Today is the last day to apply for ${ipo.name}. The IPO closes at ${closeTime} IST.`;
  if (stage === "4hr") return `4 hours left to apply for ${ipo.name}. Applications close today at ${closeTime} IST.`;
  if (stage === "1hr") return `Final call: 1 hour left to apply for ${ipo.name}. Applications close at ${closeTime} IST.`;
  return `This is your IPOmiss test alert for ${ipo.name}. Your reminder channels are ready.`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

async function deliver(channel: Channel, target: string, ipo: IpoInfo, stage: AlertStage, whatsappTestMode = false): Promise<void> {
  const message = alertCopy(ipo, stage);
  const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, "");
  const manageLink = appUrl ? `<p><a href="${escapeHtml(appUrl)}/my-alerts">Manage your reminders</a></p>` : "";
  if (channel === "email") {
    if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is not configured.");
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "IPOmiss <onboarding@resend.dev>",
        to: [target],
        subject: `${stageLabel[stage]}: ${ipo.name}`,
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#15251f"><div style="font-weight:800;color:#087a52;font-size:20px">IPOmiss</div><h2>${escapeHtml(message)}</h2><table style="width:100%;border-collapse:collapse"><tr><td style="padding:8px 0;color:#66736d">Price band</td><td>${escapeHtml(ipo.price_band)}</td></tr><tr><td style="padding:8px 0;color:#66736d">Lot size</td><td>${ipo.lot_size} shares</td></tr><tr><td style="padding:8px 0;color:#66736d">Minimum investment</td><td>₹${Number(ipo.min_investment).toLocaleString("en-IN")}</td></tr></table><p style="font-size:13px;color:#66736d">IPOmiss reminders are informational. Confirm dates and application details with your broker.</p>${manageLink}</div>`,
      }),
    });
    if (!response.ok) throw new Error(`Resend delivery failed (${response.status}): ${await response.text()}`);
    return;
  }

  const useTestSender = stage === "test"
    ? whatsappTestMode
    : process.env.WHATSAPP_TEST_MODE === "true";
  const phoneId = useTestSender
    ? process.env.WHATSAPP_TEST_PHONE_ID
    : process.env.WHATSAPP_PHONE_ID;
  if (!process.env.WHATSAPP_TOKEN || !phoneId) {
    throw new Error(useTestSender
      ? "WHATSAPP_TOKEN and WHATSAPP_TEST_PHONE_ID are required for sandbox WhatsApp delivery."
      : "WHATSAPP_TOKEN and WHATSAPP_PHONE_ID are required for WhatsApp delivery.");
  }
  const response = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: target.replace(/[^\d]/g, ""),
      type: "text",
      text: { body: `${message}\n\nPrice band: ${ipo.price_band} | Lot: ${ipo.lot_size} shares${appUrl ? `\nManage reminders: ${appUrl}/my-alerts` : ""}\nIPOmiss — always verify details with your broker.` },
    }),
  });
  if (!response.ok) throw new Error(`WhatsApp delivery failed (${response.status}): ${await response.text()}`);
}

export async function sendAndLog(
  ipo: IpoInfo,
  recipient: Recipient,
  stage: AlertStage,
  channels?: Channel[],
  whatsappTestMode = false,
): Promise<{ sent: number; failed: number }> {
  const requested = channels ?? ([
    recipient.notify_email && recipient.user_email ? "email" : null,
    recipient.notify_whatsapp && recipient.user_whatsapp ? "whatsapp" : null,
  ].filter(Boolean) as Channel[]);
  let sent = 0;
  let failed = 0;

  for (const channel of requested) {
    const target = channel === "email" ? recipient.user_email : recipient.user_whatsapp;
    if (!target) continue;

    const pool = await getPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const log = await client.query<{ id: number; status: string }>(
        `INSERT INTO notification_logs (subscription_id, ipo_id, channel, alert_stage, status)
         VALUES ($1, $2, $3, $4, 'pending')
         ON CONFLICT (subscription_id, channel, alert_stage) DO NOTHING
         RETURNING id, status`,
        [stage === "test" ? null : recipient.id, ipo.id, channel, stage],
      );
      const selected = log.rows[0] ?? (await client.query<{ id: number; status: string }>(
        `SELECT id, status FROM notification_logs
         WHERE subscription_id = $1 AND channel = $2 AND alert_stage = $3
         FOR UPDATE`,
        [recipient.id, channel, stage],
      )).rows[0];
      if (!selected) throw new Error("Could not claim the notification delivery log.");
      if (selected.status === "sent") {
        await client.query("COMMIT");
        continue;
      }

      await client.query(
        `UPDATE notification_logs SET status = 'pending', error = NULL, created_at = NOW() WHERE id = $1`,
        [selected.id],
      );
      await deliver(channel, target, ipo, stage, whatsappTestMode && channel === "whatsapp");
      await client.query(
        `UPDATE notification_logs SET status = 'sent', sent_at = NOW(), error = NULL WHERE id = $1`,
        [selected.id],
      );
      await client.query("COMMIT");
      sent++;
    } catch (error) {
      await client.query("ROLLBACK");
      const reason = error instanceof Error ? error.message : "Unknown delivery error";
      await client.query(
        `INSERT INTO notification_logs (subscription_id, ipo_id, channel, alert_stage, status, error)
         VALUES ($1, $2, $3, $4, 'failed', $5)
         ON CONFLICT (subscription_id, channel, alert_stage)
         DO UPDATE SET status = 'failed', error = EXCLUDED.error
         WHERE notification_logs.status <> 'sent'`,
        [stage === "test" ? null : recipient.id, ipo.id, channel, stage, reason.slice(0, 1000)],
      );
      failed++;
    } finally {
      client.release();
    }
  }

  if (stage !== "test" && recipient.id) {
    const flags: Partial<Record<AlertStage, string>> = {
      morning: "morning_sent",
      "4hr": "four_hr_sent",
      "1hr": "one_hr_sent",
    };
    const flag = flags[stage];
    if (flag) {
      await query(
        `UPDATE subscriptions SET ${flag} = NOT EXISTS (
          SELECT 1 FROM notification_logs
          WHERE subscription_id = $1 AND alert_stage = $2 AND status <> 'sent'
        ) AND EXISTS (
          SELECT 1 FROM notification_logs
          WHERE subscription_id = $1 AND alert_stage = $2
        ) WHERE id = $1`,
        [recipient.id, stage],
      );
    }
  }
  return { sent, failed };
}

export async function getIpo(id: number): Promise<IpoInfo | null> {
  const result = await query<IpoInfo>(
    `SELECT id, name, price_band, lot_size, min_investment::text, TO_CHAR(close_date, 'YYYY-MM-DD') AS close_date,
            TO_CHAR(close_time, 'HH24:MI') AS close_time
     FROM ipos WHERE id = $1`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function sendConfiguredChannels(
  ipo: IpoInfo,
  recipient: Recipient,
  stage: AlertStage,
): Promise<{ sent: number; failed: number }> {
  return sendAndLog(ipo, recipient, stage);
}
