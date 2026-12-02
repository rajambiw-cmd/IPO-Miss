"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertModal, Ipo } from "@/components/AlertModal";
import { formatDate } from "@/lib/time";

type Tab = "open" | "upcoming" | "closed";

function countdown(closeDate: string, closeTime: string, now: number): string {
  const target = new Date(`${closeDate}T${closeTime}:00+05:30`).getTime();
  const remaining = target - now;
  if (remaining <= 0) return "Applications closed";
  const days = Math.floor(remaining / 86400000);
  const hours = Math.floor((remaining % 86400000) / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  return days ? `${days}d ${hours}h left` : `${hours}h ${minutes}m left`;
}

export default function HomePage() {
  const [ipos, setIpos] = useState<Ipo[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("open");
  const [selected, setSelected] = useState<Ipo | null>(null);
  const [testMode, setTestMode] = useState(false);
  const [activeAlerts, setActiveAlerts] = useState<number[]>([]);
  const [now, setNow] = useState(Date.now());
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/ipos").then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load IPO listings.");
      setIpos(data.ipos);
    }).catch((error: unknown) => setLoadError(error instanceof Error ? error.message : "Could not load IPO listings."))
      .finally(() => setLoading(false));
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const visibleIpos = useMemo(() => ipos.filter((ipo) => ipo.status === activeTab), [ipos, activeTab]);
  const openCount = ipos.filter((ipo) => ipo.status === "open").length;
  const testIpo = ipos.find((ipo) => ipo.status === "open") ?? ipos[0];

  function showTest() {
    setTestMode(true);
    setSelected(testIpo ?? null);
  }

  return (
    <main>
      <header className="site-header">
        <Link href="/" className="brand"><span className="brand-mark">i</span> IPOmiss</Link>
        <nav className="header-nav"><Link href="/my-alerts">My alerts</Link><Link href="/admin" className="admin-link">Admin ↗</Link></nav>
      </header>
      <section className="hero">
        <div className="hero-content">
          <div className="hero-kicker"><span className="live-dot" /> MADE FOR YOUR IPO WATCHLIST</div>
          <h1>Never miss an IPO<br /><span>closing date again.</span></h1>
          <p className="hero-copy">The right reminder, at the right time. Get three closing-day nudges for the IPOs you care about.</p>
          <div className="hero-actions">
            <a className="button button-primary" href="#ipos">Explore IPOs <span>↓</span></a>
            <button type="button" className="button button-outline" onClick={showTest}>↗ &nbsp; Test instant alert</button>
          </div>
          <div className="hero-proof"><span className="proof-check">✓</span> Free to use <span className="proof-separator">·</span> Email + WhatsApp <span className="proof-separator">·</span> IST-aware</div>
        </div>
        <div className="hero-visual" aria-label="Three alert reminders preview">
          <div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" />
          <div className="phone-card">
            <div className="phone-head"><span className="phone-logo">i</span><span>IPOmiss <small>JUST NOW</small></span><b>•••</b></div>
            <div className="phone-message"><span className="message-tag">IPO REMINDER</span><h3>Today is the last day to apply for Aarohan Mobility.</h3><p>Applications close at 5:00 PM IST. Don’t leave it to the last minute.</p><div className="message-meta">Price band <b>₹186 – ₹196</b></div></div>
            <div className="alert-timeline"><span className="timeline-dot active" /><div><b>9:30 AM</b><small>Morning nudge</small></div><i /><span className="timeline-dot" /><div><b>1:00 PM</b><small>4 hours left</small></div><i /><span className="timeline-dot" /><div><b>4:00 PM</b><small>Final reminder</small></div></div>
          </div>
          <div className="floating-badge"><span>✓</span> Right on time</div>
          <div className="hero-sparkle sparkle-a">✳</div><div className="hero-sparkle sparkle-b">✳</div>
        </div>
      </section>

      <section className="steps-section">
        <div className="section-overline">SIMPLE BY DESIGN</div><h2>Three nudges. Zero missed deadlines.</h2>
        <div className="steps-grid">
          <article className="step-card"><span className="step-icon">⌕</span><span className="step-num">01</span><h3>Pick your IPO</h3><p>Browse open and upcoming Indian IPOs in one place.</p></article>
          <article className="step-card"><span className="step-icon">✉</span><span className="step-num">02</span><h3>Choose how to reach you</h3><p>Subscribe with email, WhatsApp, or both.</p></article>
          <article className="step-card"><span className="step-icon">◷</span><span className="step-num">03</span><h3>Apply before the bell</h3><p>Get three clear reminders on the closing day, in IST.</p></article>
        </div>
      </section>

      <section id="ipos" className="ipo-section">
        <div className="ipo-heading"><div><div className="section-overline">THE IPO RADAR</div><h2>Find your next opportunity.</h2><p>Keep an eye on the dates that matter.</p></div><div className="market-status"><span className="live-dot" /> {openCount} IPO{openCount === 1 ? "" : "s"} open now</div></div>
        <div className="ipo-tabs" role="tablist">
          {(["open", "upcoming", "closed"] as Tab[]).map((tab) => <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? "ipo-tab selected" : "ipo-tab"} onClick={() => setActiveTab(tab)}>{tab === "open" ? "Open now" : tab === "upcoming" ? "Upcoming" : "Recently closed"}<span>{ipos.filter((ipo) => ipo.status === tab).length}</span></button>)}
        </div>
        {loadError && <div className="inline-error" role="alert"><b>IPO listings unavailable.</b> {loadError}</div>}
        {loading && <div className="empty-state">Loading IPO listings…</div>}
        {!loading && !loadError && visibleIpos.length === 0 && <div className="empty-state">No IPOs in this category just yet. Check back soon.</div>}
        <div className="ipo-grid">
          {visibleIpos.map((ipo) => <article className="ipo-card" key={ipo.id}>
            <div className="card-top"><span className={`category-pill ${ipo.category === "SME" ? "sme" : ""}`}>{ipo.category}</span><span className={ipo.status === "open" ? "status-pill status-open" : "status-pill"}>{ipo.status === "open" ? "● Open" : ipo.status === "upcoming" ? "◷ Upcoming" : "Closed"}</span></div>
            <h3>{ipo.name}</h3><div className="card-dates"><span>{formatDate(ipo.open_date)} <small>OPEN</small></span><span className="date-arrow">→</span><span>{formatDate(ipo.close_date)} <small>CLOSE</small></span></div>
            <div className="card-details"><div><span>PRICE BAND</span><b>{ipo.price_band}</b></div><div><span>LOT SIZE</span><b>{ipo.lot_size.toLocaleString("en-IN")} shares</b></div><div><span>MIN. INVESTMENT</span><b>₹{ipo.min_investment.toLocaleString("en-IN")}</b></div><div><span>SUBSCRIBED</span><b>{ipo.subscription_status}</b></div></div>
            <div className="card-footer">
              {ipo.status === "open" ? <span className="countdown"><span>◷</span> {countdown(ipo.close_date, ipo.close_time, now)}</span> : <span className="subscriber-count">{ipo.subscriber_count} tracking</span>}
              <button type="button" className={activeAlerts.includes(ipo.id) ? "button alert-active" : "button button-card"} onClick={() => { setTestMode(false); setSelected(ipo); }} disabled={ipo.status === "closed"}>{activeAlerts.includes(ipo.id) ? "✓ Alert active" : ipo.status === "closed" ? "Closed" : "Notify me"} <span>{activeAlerts.includes(ipo.id) ? "" : "→"}</span></button>
            </div>
          </article>)}
        </div>
        <p className="data-note">Demo listings are illustrative sample data, not live issue information. Always verify IPO dates, price bands, and application details with your broker or exchange.</p>
      </section>
      <footer className="site-footer"><Link href="/" className="brand"><span className="brand-mark">i</span> IPOmiss</Link><span>Helpful reminders for decisions that are yours.</span><Link href="/my-alerts">Manage my alerts ↗</Link></footer>
      {selected && <AlertModal ipo={selected} testMode={testMode} onClose={() => setSelected(null)} onSubscribed={(id) => setActiveAlerts((ids) => ids.includes(id) ? ids : [...ids, id])} />}
    </main>
  );
}
