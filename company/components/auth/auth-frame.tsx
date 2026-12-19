"use client";
import type { CSSProperties, ReactNode } from "react";

/*
 * The sign-in and sign-up frame: a photo with floating cards on the left, the form on the right.
 * The same file (with app/auth-frame.css) is in proof-builder, company and public, so both account
 * types look alike; proof-builder/tests/auth-shared.test.cjs keeps the copies equal.
 */
export type FrameCard = { icon: ReactNode; title: string; tone: "blue" | "amber" | "violet" | "green" };

export function AuthFrame({ photo, line, accent, cards, back, children }: {
  /** Path of the picture in this app's public folder. */
  photo: string; line: string; accent: string; cards: FrameCard[]; back: { href: string; label: string }; children: ReactNode;
}) {
  return (
    <main id="main-content" className="auth-stage">
      <div className="auth-frame">
        {/* Decoration: the cards are not links and nothing here is needed to sign in. */}
        <div className="auth-photo" aria-hidden="true" style={{ "--auth-photo": `url(${photo})` } as CSSProperties}>
          <span className="auth-photo-brand">Build The Proof</span>
          <div className="auth-photo-cards">{cards.map(card => <span className={"auth-photo-card auth-photo-" + card.tone} key={card.title}><i>{card.icon}</i><b>{card.title}</b></span>)}</div>
          <p className="auth-photo-line">{line}<br /><span>{accent}</span></p>
        </div>
        <section className="auth-side" aria-label="Your account">
          <a className="auth-back" href={back.href} aria-label={back.label}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg></a>
          <div className="auth-side-inner">{children}</div>
        </section>
      </div>
    </main>
  );
}

export type Audience = "builder" | "company";
const AUDIENCES: [Audience, string][] = [["builder", "I’m a Builder"], ["company", "I’m a Company"]];

/** Builder or company. Sign-in lives in two apps, so there the other side is a link; sign-up switches in place. */
export function AudienceTabs({ active, hrefs, onChange }: { active: Audience; hrefs?: Record<Audience, string>; onChange?: (next: Audience) => void }) {
  return (
    <div className="auth-tabs" role="group" aria-label="Account type">
      {AUDIENCES.map(([key, label]) => hrefs
        ? <a key={key} href={hrefs[key]} aria-current={key === active ? "page" : undefined}>{label}</a>
        : <button type="button" key={key} aria-pressed={key === active} onClick={() => onChange?.(key)}>{label}</button>)}
    </div>
  );
}

export function AuthOr() { return <p className="auth-or"><span>or continue with email</span></p>; }

export function AuthLegal({ verb, termsHref, privacyHref }: { verb: string; termsHref: string; privacyHref: string }) {
  return <p className="auth-legal">By {verb}, you accept the <a href={termsHref}>Terms of Service</a> and acknowledge our <a href={privacyHref}>Privacy Policy</a>.</p>;
}
