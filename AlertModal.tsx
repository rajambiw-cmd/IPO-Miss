"use client";

import { FormEvent, useState } from "react";
import { adjustClockMinutes, formatClockTime } from "@/lib/time";

export type Ipo = {
  id: number;
  name: string;
  slug: string;
  category: "Mainboard" | "SME";
  open_date: string;
  close_date: string;
  close_time: string;
  price_band: string;
  lot_size: number;
  min_investment: number;
  subscription_status: string;
  subscriber_count: number;
  status: "open" | "upcoming" | "closed";
};

export function AlertModal({
  ipo,
  testMode,
  onClose,
  onSubscribed,
}: {
  ipo: Ipo;
  testMode: boolean;
  onClose: () => void;
  onSubscribed?: (ipoId: number) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifyWhatsapp, setNotifyWhatsapp] = useState(false);
  const [whatsappTestMode, setWhatsappTestMode] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const response = await fetch(testMode ? "/api/notifications/test" : "/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ipoId: ipo.id,
          name,
          email,
          whatsapp: whatsapp ? `+91${whatsapp.replace(/\D/g, "")}` : "",
          notifyEmail,
          notifyWhatsapp,
          whatsappTestMode,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Something went wrong.");
      if (testMode) {
        setSuccess(`Test alert sent via ${[notifyEmail && "email", notifyWhatsapp && "WhatsApp"].filter(Boolean).join(" and ")}.`);
      } else {
        onSubscribed?.(ipo.id);
        setSuccess(data.confirmationFailed
          ? "Your alert is active. The confirmation message could not be delivered; check your provider settings."
          : "Your alert is active. Your confirmation is on its way.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-heading">
        <button className="modal-close" type="button" onClick={onClose} aria-label="Close dialog">×</button>
        <span className="eyebrow">{testMode ? "TRY IT NOW" : "LAST-DAY REMINDERS"}</span>
        <h2 id="modal-heading">{testMode ? "Get a test alert" : `Track ${ipo.name}`}</h2>
        <p className="muted">{testMode ? "See what an IPOmiss reminder looks like in your inbox or WhatsApp." : `Three useful reminders on ${ipo.close_date} (IST), so the deadline doesn’t sneak up on you.`}</p>
        <form onSubmit={submit} className="modal-form">
          {!testMode && <label>Your name <span className="muted">(optional)</span><input value={name} onChange={(event) => setName(event.target.value)} placeholder="How should we address you?" maxLength={100} /></label>}
          <label>Email address{notifyEmail && <span className="required"> *</span>}<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" /></label>
          <label>WhatsApp number{notifyWhatsapp && <span className="required"> *</span>}
            <div className="phone-input"><span>🇮🇳 +91</span><input inputMode="numeric" value={whatsapp} onChange={(event) => setWhatsapp(event.target.value.replace(/[^\d]/g, "").slice(0, 10))} placeholder="98765 43210" autoComplete="tel-national" /></div>
          </label>
          <div className="channel-options">
            <label className="check-option"><input type="checkbox" checked={notifyEmail} onChange={(event) => setNotifyEmail(event.target.checked)} /> Email</label>
            <label className="check-option"><input type="checkbox" checked={notifyWhatsapp} onChange={(event) => setNotifyWhatsapp(event.target.checked)} /> WhatsApp</label>
          </div>
          {testMode && notifyWhatsapp && <label className="check-option test-toggle"><input type="checkbox" checked={whatsappTestMode} onChange={(event) => setWhatsappTestMode(event.target.checked)} /> Use WhatsApp sandbox sender</label>}
          {!testMode && <div className="schedule-box">
            <strong>Your closing-day schedule <span>IST</span></strong>
            <div><span>9:30 AM</span><span>Morning heads-up</span></div>
            <div><span>{formatClockTime(adjustClockMinutes(ipo.close_time, -240))}</span><span>4 hours left</span></div>
            <div><span>{formatClockTime(adjustClockMinutes(ipo.close_time, -60))}</span><span>1 hour left</span></div>
          </div>}
          {error && <p className="form-message error" role="alert">{error}</p>}
          {success && <p className="form-message success" role="status">{success}</p>}
          <button className="button button-primary full-button" type="submit" disabled={busy || (!notifyEmail && !notifyWhatsapp)}>
            {busy ? "One moment…" : testMode ? "Send test alert" : "Activate my alerts"}
          </button>
          <p className="fine-print">No spam. Unsubscribe any time. IPO details are informational, not investment advice.</p>
        </form>
      </section>
    </div>
  );
}
