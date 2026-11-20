"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, FileText, Github, Lock, Search } from "lucide-react";
import type { AppData } from "@/lib/data";
import { connectGithub, getGithubStatus, importGithubRepo, listGithubRepos, type GithubImport, type GithubRepo, type GithubStatus } from "@/lib/github";
import { DetailSkeleton, FormSkeleton, ListSkeleton } from "@/components/common/skeleton";
import { PageHeader } from "@/components/common";
import { ProofEditor } from "./proof-editor";

const RETURN_TO = "/user/proofs/new?source=github";

function message(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function ago(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (!Number.isFinite(days)) return "";
  if (days < 1) return "today";
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

/** The first screen of "Create a proof": start from scratch, or from a GitHub repository. */
export function ProofStart({ data }: { data: AppData }) {
  const [mode, setMode] = useState<"loading" | "choose" | "github" | "editor">("loading");
  const [prefill, setPrefill] = useState<GithubImport | undefined>();
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Challenge proofs arrive with their own context: no chooser.
    if (params.get("challengeId")) { setMode("editor"); return; }
    if (params.get("github") === "error") setNotice("GitHub could not be connected. Please try again.");
    const returning = params.get("source") === "github" || Boolean(params.get("github"));
    let active = true;
    // With GitHub import switched off (or unreachable) the chooser would be a pointless extra click.
    getGithubStatus()
      .then(status => { if (active) setMode(status.configured || returning ? (returning ? "github" : "choose") : "editor"); })
      .catch(() => { if (active) setMode("editor"); });
    return () => { active = false; };
  }, []);

  if (mode === "loading") return <FormSkeleton fields={3} label="Preparing your proof" />;
  if (mode === "editor") return <ProofEditor data={data} {...(prefill ? { prefill } : {})} />;

  return (
    <div className="page-stack" style={{ maxWidth: 880, margin: "0 auto" }}>
      <PageHeader eyebrow="New proof" title="How do you want to start?" description="Import a GitHub repository and we will fill in what it already says. You add the rest." />
      {mode === "choose" ? (
        <div className="proof-start-grid">
          <button type="button" className="proof-start-card" onClick={() => setMode("github")}>
            <Github size={26} aria-hidden="true" />
            <strong>Import from GitHub</strong>
            <span>Pick a repository. We read its README, languages, dependencies and history, then ask only for what is missing.</span>
          </button>
          <button type="button" className="proof-start-card" onClick={() => setMode("editor")}>
            <FileText size={26} aria-hidden="true" />
            <strong>Start from scratch</strong>
            <span>Write your proof yourself and attach files, links or a case study.</span>
          </button>
        </div>
      ) : (
        <RepoPicker
          notice={notice}
          onBack={() => { setNotice(""); setMode("choose"); }}
          onImported={result => { setPrefill(result); setMode("editor"); }}
        />
      )}
    </div>
  );
}

function RepoPicker({ notice, onBack, onImported }: { notice: string; onBack: () => void; onImported: (result: GithubImport) => void }) {
  const [status, setStatus] = useState<GithubStatus | null>(null);
  const [repos, setRepos] = useState<GithubRepo[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [error, setError] = useState(notice);
  const [importing, setImporting] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const latest = useRef(0);

  useEffect(() => { getGithubStatus().then(setStatus).catch(e => setError(message(e, "Could not check your GitHub connection."))); }, []);

  useEffect(() => {
    if (!status?.connected) return;
    const run = ++latest.current;
    setRepos(null); setError(notice);
    const timer = window.setTimeout(() => {
      listGithubRepos(query, 1)
        .then(r => { if (run === latest.current) { setRepos(r.repos); setHasMore(r.hasMore); setPage(1); } })
        .catch(e => { if (run === latest.current) { setError(message(e, "Could not load your repositories.")); setRepos([]); } });
    }, query ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [status?.connected, query, notice]);

  async function more() {
    try {
      const next = await listGithubRepos(query, page + 1);
      setRepos(old => [...(old ?? []), ...next.repos]); setHasMore(next.hasMore); setPage(page + 1);
    } catch (e) { setError(message(e, "Could not load more repositories.")); }
  }

  async function pick(repo: GithubRepo) {
    setImporting(repo.fullName); setError("");
    try { onImported(await importGithubRepo(repo.fullName)); }
    catch (e) { setError(message(e, "Could not import that repository.")); setImporting(null); }
  }

  async function connect() {
    setConnecting(true); setError("");
    try { await connectGithub(RETURN_TO); }
    catch (e) { setError(message(e, "Could not reach GitHub.")); setConnecting(false); }
  }

  const back = <button type="button" className="btn btn-secondary" onClick={onBack}><ArrowLeft size={15} /> Back</button>;

  if (importing) return (
    <div className="card card-pad"><p role="status" className="subtle">Reading <strong>{importing}</strong>…</p><DetailSkeleton label={`Importing ${importing}`} /></div>
  );
  if (!status) return <div className="card card-pad">{error ? <p role="alert" className="notice notice-danger">{error}</p> : <ListSkeleton rows={3} label="Checking GitHub" />}</div>;
  if (!status.configured) return (
    <div className="card card-pad"><h2>GitHub import is not available yet</h2><p className="subtle">It has not been set up on this server. You can still create your proof by hand.</p>{back}</div>
  );
  if (!status.connected) return (
    <div className="card card-pad github-connect">
      <Github size={30} aria-hidden="true" />
      <h2>Connect your GitHub account</h2>
      <p className="subtle">Build The Proof reads the repository you choose (including private ones) to draft your proof. GitHub&apos;s permission is called <em>repo</em>; we only read, and you can disconnect at any time in Settings.</p>
      {error && <p role="alert" className="notice notice-danger">{error}</p>}
      <div className="github-actions">{back}<button type="button" className="btn" disabled={connecting} onClick={() => void connect()}>{connecting ? "Opening GitHub…" : "Connect GitHub"}</button></div>
    </div>
  );

  return (
    <div className="card card-pad github-picker">
      <div className="github-picker-head">
        {back}
        <label className="live-search"><Search size={16} aria-hidden="true" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search your repositories" aria-label="Search your repositories" /></label>
        <small className="subtle">Signed in to GitHub as <strong>@{status.login}</strong></small>
      </div>
      {error && <p role="alert" className="notice notice-danger">{error}</p>}
      {repos === null ? <ListSkeleton rows={6} label="Loading your repositories" /> : repos.length === 0 ? (
        <p className="subtle" role="status">{query ? "No repositories match your search." : "No repositories found on this GitHub account."}</p>
      ) : (
        <ul className="github-repo-list">
          {repos.map(repo => (
            <li key={repo.fullName}>
              <button type="button" className="github-repo" onClick={() => void pick(repo)}>
                <span className="github-repo-main">
                  <strong>{repo.fullName}</strong>
                  {repo.private && <span className="tag"><Lock size={11} aria-hidden="true" /> Private</span>}
                  {repo.fork && <span className="tag">Fork</span>}
                </span>
                {repo.description && <span className="github-repo-desc">{repo.description}</span>}
                <span className="github-repo-meta">{[repo.language, `Updated ${ago(repo.pushedAt)}`].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {hasMore && repos !== null && <button type="button" className="btn btn-secondary" onClick={() => void more()}>Load more</button>}
    </div>
  );
}
