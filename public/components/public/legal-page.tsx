import Link from "next/link";
import "./legal-page.css";

export type LegalSection = { heading: string; body: React.ReactNode };

const PAGES = [{ href: "/terms", label: "Terms of use" }, { href: "/privacy", label: "Privacy policy" }];

/** Shared layout for the terms and privacy pages. */
export function LegalPage({ title, intro, updated, sections }: { title: string; intro: string; updated: string; sections: LegalSection[] }) {
  return (
    <main id="main-content" className="legal">
      <header className="legal-hero">
        <div className="container">
          <nav className="legal-switch" aria-label="Legal pages">
            {PAGES.map(page => <Link key={page.href} href={page.href} aria-current={page.label === title ? "page" : undefined}>{page.label}</Link>)}
          </nav>
          <h1>{title}</h1>
          <p className="legal-intro">{intro}</p>
          <p className="legal-date">Last updated {updated}</p>
        </div>
      </header>
      <div className="container legal-body">
        <nav className="legal-contents" aria-label="On this page">
          <strong>On this page</strong>
          <ol>{sections.map((s, i) => <li key={s.heading}><a href={`#section-${i + 1}`}>{s.heading}</a></li>)}</ol>
        </nav>
        <div className="legal-text">
          {sections.map((s, i) => (
            <section key={s.heading} id={`section-${i + 1}`}>
              <h2>{i + 1}. {s.heading}</h2>
              {s.body}
            </section>
          ))}
          <aside className="legal-help">
            <div><h2>Questions about this page?</h2><p>Ask us anything that is not clear.</p></div>
            <Link className="btn btn-pill" href="/contact">Contact us</Link>
          </aside>
        </div>
      </div>
    </main>
  );
}
