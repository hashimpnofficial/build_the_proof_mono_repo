"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="container page-section"><div className="card empty"><div><h1>Something went off track</h1><p className="subtle">This demo could not render the requested view.</p><button className="btn" onClick={reset}>Try again</button></div></div></main>;
}
