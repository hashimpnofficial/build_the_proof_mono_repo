import Link from "next/link";

export type LegalSection = { heading: string; body: React.ReactNode };

/** Shared layout for the terms and privacy pages. */
export function LegalPage({ title, intro, updated, sections }: { title: string; intro: string; updated: string; sections: LegalSection[] }) {
  return (
    <main id="main-content">
      <section className="page-section compact">
        <div className="container" style={{ maxWidth: 780 }}>
          <h1 className="page-title">{title}</h1>
          <p className="lede">{intro}</p>
          <p className="tiny subtle">Last updated {updated}</p>
          <nav aria-label="On this page" style={{ margin: "24px 0", padding: 16, border: "1px solid #e2e8f0", borderRadius: 12, background: "#f8fafc" }}>
            <strong style={{ fontSize: 14 }}>On this page</strong>
            <ol style={{ margin: "8px 0 0", paddingLeft: 20, display: "grid", gap: 4, fontSize: 14 }}>
              {sections.map((s, i) => <li key={s.heading}><a href={`#section-${i + 1}`}>{s.heading}</a></li>)}
            </ol>
          </nav>
          {sections.map((s, i) => (
            <section key={s.heading} id={`section-${i + 1}`} style={{ marginBlock: 28, scrollMarginTop: 80 }}>
              <h2 style={{ fontSize: 22, margin: "0 0 8px" }}>{i + 1}. {s.heading}</h2>
              <div className="subtle" style={{ lineHeight: 1.75, display: "grid", gap: 10 }}>{s.body}</div>
            </section>
          ))}
          <p className="subtle">Questions about this page? <Link href="/contact">Contact us</Link>.</p>
        </div>
      </section>
    </main>
  );
}
