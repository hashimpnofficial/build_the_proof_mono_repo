/* eslint-disable @next/next/no-img-element -- Profile photos and logos are signed URLs. */
"use client";
import { ListSkeleton } from "@/components/common/skeleton";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import NextLink from "next/link";
import { ArrowLeft, FileText, MessageSquare, Paperclip, Search, Send, Star, X } from "@/lib/icons";
import { apiClient } from "@/lib/api/client";
import { uploadMedia } from "@/lib/media-upload";
import { ReportButton } from "@/components/report-button";
import { publicAppHref } from "@/lib/role-apps";

type Attachment = { id: string; objectId: string; filename: string; mimeType: string; sizeBytes: number; url: string | null };
type Message = { id: string; senderId: string; text: string; clientMessageId: string; createdAt: string; attachments?: Attachment[] };
type Conversation = {
  id: string; builderId: string; unread: number; starred: boolean; online: boolean;
  /** HIRING: with a company. DIRECT: with another builder, who is `peer`. */
  kind?: "HIRING" | "DIRECT";
  builder: { displayName: string; avatarUrl?: string | null; builderProfile: { headline: string | null; username: string } | null };
  company: { displayName: string; slug?: string; logoUrl?: string | null } | null;
  peer?: { id: string; displayName: string; username: string | null; headline: string | null; avatarUrl: string | null } | null;
  /** A builder chat that has not been accepted yet: one I sent, or one sent to me. */
  request?: "sent" | "received" | null;
  messages: (Message & { attachments?: { id: string }[] })[];
};
type Staged = { objectId: string; filename: string; sizeBytes: number };
/** Messages from one person, each within five minutes of the one before. */
type Run = { senderId: string; mine: boolean; items: Message[] };

const IS_COMPANY = true;
const starProps = (on: boolean) => ({ weight: on ? "fill" : "regular" } as const);
const publicCompany = (slug: string) => publicAppHref("/companies/" + slug);
const TABS: [string, string][] = IS_COMPANY
  ? [["all", "All"], ["applicants", "Applicants"], ["saved", "Saved"], ["others", "Others"]]
  : [["all", "All"], ["applicants", "Applied"], ["builders", "Builders"], ["requests", "Requests"], ["saved", "Saved"], ["others", "Others"]];
const MAX_FILES = 5;
const RUN_GAP_MS = 5 * 60 * 1000;
const kb = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
const initials = (name: string) => name.split(" ").map(s => s[0]).slice(0, 2).join("");
const tone = (name: string) => [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 5;
const fileType = (a: Attachment) => (a.filename.split(".").pop() || a.mimeType.split("/").pop() || "File").toUpperCase();
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** "Today", "Yesterday", then "Mon, 14 Dec" (with the year when it is not this year). */
function dayLabel(iso: string) {
  const d = new Date(iso), now = new Date(), yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return "Today";
  if (sameDay(d, yesterday)) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}

/** Short time for the conversation list: "now", "5m", "3h", "Yesterday", "Mon", "14 Dec". */
function ago(iso: string) {
  const d = new Date(iso), seconds = (Date.now() - d.getTime()) / 1000;
  if (seconds < 60) return "now";
  if (seconds < 3600) return Math.floor(seconds / 60) + "m";
  if (sameDay(d, new Date())) return Math.floor(seconds / 3600) + "h";
  if (dayLabel(iso) === "Yesterday") return "Yesterday";
  if (seconds < 6 * 86400) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** Splits the thread into days, and each day into runs of messages from one person. */
function byDay(list: Message[], me: string) {
  const days: { label: string; runs: Run[] }[] = [];
  for (const m of list) {
    const label = dayLabel(m.createdAt);
    let day = days.at(-1);
    if (!day || day.label !== label) { day = { label, runs: [] }; days.push(day); }
    const run = day.runs.at(-1), last = run?.items.at(-1);
    if (run && last && run.senderId === m.senderId && Date.parse(m.createdAt) - Date.parse(last.createdAt) < RUN_GAP_MS) run.items.push(m);
    else day.runs.push({ senderId: m.senderId, mine: m.senderId === me, items: [m] });
  }
  return days;
}

function sendError(e: unknown) {
  const status = (e as { status?: number } | null)?.status;
  if (status === 429) return "You are sending messages too quickly. Wait a minute and try again.";
  if (status === 403) return "This person is not accepting messages.";
  if (status === 409) return "Wait for this builder to accept your message before sending another.";
  return e instanceof Error ? e.message : "Message could not be sent. Your text is saved below.";
}

function Avatar({ name, url, square, size, online }: { name: string; url?: string | null; square?: boolean; size?: "sm" | "lg"; online?: boolean }) {
  return (
    <span className={"chat-avatar tone-" + tone(name) + (square ? " square" : "") + (size ? " " + size : "")} aria-hidden={online ? undefined : true}>
      {url ? <img src={url} alt="" loading="lazy" /> : initials(name)}
      {online && <i className="presence-dot" aria-label="Online" />}
    </span>
  );
}

export function ConversationWorkspace({ companyId, userId, builderId }: { companyId?: string; userId: string; profileBase?: string; builderId?: string }) {
  const params = useSearchParams(), router = useRouter();
  const [selected, setSelected] = useState(params.get("conversation") ?? ""), [query, setQuery] = useState(""), [source, setSource] = useState(params.get("source") ?? "all");
  const [requests, setRequests] = useState(0), [reload, setReload] = useState(0), [answering, setAnswering] = useState(false), [confirmDelete, setConfirmDelete] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]), [listCursor, setListCursor] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]), [messageCursor, setMessageCursor] = useState<string | null>(null);
  const [error, setError] = useState(""), [text, setText] = useState(""), [sending, setSending] = useState(false), [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<{ id: string; text: string; attachmentObjectIds: string[] } | null>(null);
  const [staged, setStaged] = useState<Staged[]>([]), [uploading, setUploading] = useState(false);
  const scroller = useRef<HTMLDivElement>(null), selectedRef = useRef(selected), input = useRef<HTMLTextAreaElement>(null);
  selectedRef.current = selected;

  useEffect(() => { const id = params.get("conversation"); if (id) setSelected(id); }, [params]);
  useEffect(() => {
    if (!companyId || !builderId) return;
    let cancelled = false;
    apiClient("/companies/" + companyId + "/conversations", { method: "POST", body: JSON.stringify({ builderId }) })
      .then(r => { if (!cancelled) { const id = r.data.id; setSelected(id); router.replace("?conversation=" + id, { scroll: false }); } })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : "Could not start this conversation."); });
    return () => { cancelled = true; };
  }, [companyId, builderId, router]);

  const listUrl = "/conversations?limit=20" + (companyId ? "&companyId=" + companyId : "") + "&q=" + encodeURIComponent(query) + "&source=" + source;
  useEffect(() => {
    let cancelled = false;
    async function poll() {
      if (document.hidden) return;
      try {
        const r = await apiClient(listUrl);
        if (!cancelled) { setConversations(r.data); setListCursor(r.meta.nextCursor); setRequests(r.meta.requests ?? 0); setError(""); }
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : "Could not load conversations."); }
      finally { if (!cancelled) setLoading(false); }
    }
    setLoading(true);
    const debounce = setTimeout(poll, 200), timer = setInterval(poll, 30000);
    return () => { cancelled = true; clearTimeout(debounce); clearInterval(timer); };
  }, [listUrl, reload]);

  useEffect(() => {
    if (!selected) { setMessages([]); return; }
    let cancelled = false, initialized = false;
    setMessages([]); setMessageCursor(null); setPending(null); setText(""); setError(""); setStaged([]); setConfirmDelete(false);
    async function poll() {
      if (document.hidden) return;
      try {
        const r = await apiClient("/conversations/" + selected + "/messages?limit=50");
        if (cancelled) return;
        const rows = (r.data as Message[]).reverse();
        const el = scroller.current, nearBottom = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 100;
        setMessages(old => [...new Map([...old, ...rows].map(m => [m.id, m])).values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)));
        if (!initialized) { setMessageCursor(r.meta.nextCursor); initialized = true; }
        if (rows.length) {
          await apiClient("/conversations/" + selected + "/read", { method: "POST", body: JSON.stringify({ messageId: rows.at(-1)!.id }) });
          if (!cancelled) setConversations(old => old.map(c => c.id === selected ? { ...c, unread: 0 } : c));
        }
        if (nearBottom) requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight; });
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : "Could not load messages."); }
    }
    void poll();
    const timer = setInterval(poll, 10000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [selected]);

  // The message box grows with its text, up to about six lines (the CSS max-height), then scrolls.
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    const max = parseFloat(getComputedStyle(el).maxHeight) || Infinity;
    el.style.height = Math.min(el.scrollHeight + 2, max) + "px";
    el.style.overflowY = el.scrollHeight + 2 > max ? "auto" : "hidden";
  }, [text, selected]);

  function choose(id: string) { setSelected(id); router.replace("?conversation=" + id, { scroll: false }); }

  async function attach(files: FileList | null) {
    if (!files?.length || !selected) return;
    const room = MAX_FILES - staged.length;
    if (room <= 0) { setError("You can attach up to " + MAX_FILES + " files to one message."); return; }
    setUploading(true); setError("");
    try {
      for (const file of Array.from(files).slice(0, room)) {
        if (file.size > 10 * 1024 * 1024) throw new Error(file.name + " is larger than 10 MB.");
        const done = await uploadMedia("/conversations/" + selected + "/attachments", file);
        setStaged(old => [...old, { objectId: done.data.objectId, filename: done.data.filename ?? file.name, sizeBytes: done.data.sizeBytes ?? file.size }]);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Upload failed."); }
    finally { setUploading(false); }
  }

  async function send(retry = false) {
    if (sending || uploading) return;
    const draft = retry && pending ? pending : { id: crypto.randomUUID(), text: text.trim(), attachmentObjectIds: staged.map(s => s.objectId) };
    if (!draft.text && !draft.attachmentObjectIds.length) return;
    setSending(true); setError(""); setPending(draft);
    const target = selectedRef.current;
    try {
      const r = await apiClient("/conversations/" + target + "/messages", { method: "POST", body: JSON.stringify({ text: draft.text, clientMessageId: draft.id, attachmentObjectIds: draft.attachmentObjectIds }) });
      if (selectedRef.current !== target) return;
      setMessages(old => old.some(m => m.id === r.data.id) ? old : [...old, r.data]);
      setPending(null); setText(""); setStaged([]);
      requestAnimationFrame(() => { if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight; });
    } catch (e) { if (selectedRef.current === target) setError(sendError(e)); }
    finally { setSending(false); }
  }

  async function toggleStar(c: Conversation) {
    try {
      await apiClient("/conversations/" + c.id + "/star", { method: c.starred ? "DELETE" : "PUT" });
      setConversations(old => old.map(x => x.id === c.id ? { ...x, starred: !c.starred } : x));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update this conversation."); }
  }

  /** Accepts a request someone sent me, or deletes it so they cannot write again. */
  async function answer(c: Conversation, accept: boolean) {
    setAnswering(true); setError("");
    try {
      await apiClient("/conversations/" + c.id + (accept ? "/accept" : "/decline"), { method: "POST" });
      // An accepted chat moves out of Requests, so follow it to Builders.
      if (accept) { setConversations(old => old.map(x => x.id === c.id ? { ...x, request: null } : x)); setSource("builders"); }
      else { setConversations(old => old.filter(x => x.id !== c.id)); setSelected(""); router.replace("?source=requests", { scroll: false }); }
      setConfirmDelete(false); setReload(n => n + 1);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update this request."); }
    finally { setAnswering(false); }
  }

  const nameOf = (c: Conversation) => IS_COMPANY ? c.builder.displayName : c.peer?.displayName ?? c.company?.displayName ?? "Conversation";
  const photoOf = (c: Conversation) => IS_COMPANY ? c.builder.avatarUrl : c.kind === "DIRECT" ? c.peer?.avatarUrl : c.company?.logoUrl;
  // Companies get a rounded square, people a circle.
  const squareOf = (c: Conversation) => !IS_COMPANY && c.kind !== "DIRECT";
  const preview = (c: Conversation) => {
    if (c.request === "sent") return "Waiting for them to accept";
    const last = c.messages[0];
    if (!last) return "Start a conversation";
    const body = last.text || (last.attachments?.length ? "Sent an attachment" : "");
    return (last.senderId === userId ? "You: " : "") + body;
  };
  const active = conversations.find(c => c.id === selected), name = active ? nameOf(active) : "Conversation";
  const profileLink = !active ? null : IS_COMPANY ? (active.builder.builderProfile?.username ? "/company/builders/" + active.builderId : null)
    : active.kind === "DIRECT" ? (active.peer?.username ? "/user/builders/" + encodeURIComponent(active.peer.username) : null)
    : (active.company?.slug ? publicCompany(active.company.slug) : null);
  const direct = active?.kind === "DIRECT";
  const about = !active ? "" : IS_COMPANY ? active.builder.builderProfile?.headline || "Builder" : direct ? active.peer?.headline || "Builder" : "Company hiring team";
  // A request I sent holds one message until it is accepted.
  const waiting = direct && active?.request === "sent" && messages.some(m => m.senderId === userId);
  const days = byDay(messages, userId);

  return (
    <div className={"workspace-chat" + (selected ? " thread-open" : "")}>
      <aside className="chat-list">
        <div className="chat-list-heading">
          <h2>Messages</h2>
          <div className="chat-search"><Search size={16} aria-hidden="true" /><input value={query} onChange={e => setQuery(e.target.value)} aria-label="Search conversations" placeholder="Search messages" /></div>
          <div className="chat-tabs" role="group" aria-label="Show conversations">{TABS.map(([key, label]) => <button type="button" aria-pressed={source === key} className={source === key ? "active" : ""} key={key} onClick={() => setSource(key)}>{label}{key === "requests" && requests > 0 && <b className="chat-tab-count" aria-label={requests + " waiting"}>{requests}</b>}</button>)}</div>
        </div>
        <div className="chat-conversations">
          {loading ? <ListSkeleton rows={6} label="Loading conversations" /> : conversations.length ? conversations.map(c => {
            const when = c.messages[0]?.createdAt;
            return (
              <button type="button" key={c.id} className={"chat-conversation" + (selected === c.id ? " active" : "") + (c.unread > 0 ? " unread" : "")} onClick={() => choose(c.id)}>
                <Avatar name={nameOf(c)} url={photoOf(c)} square={squareOf(c)} online={c.online} />
                <span className="chat-conversation-text">
                  <span className="chat-conversation-top"><strong>{nameOf(c)}{c.starred && <Star size={13} {...starProps(true)} aria-label="Saved" />}</strong>{when && <time dateTime={when}>{ago(when)}</time>}</span>
                  <span className="chat-conversation-bottom"><span className="chat-preview">{preview(c)}</span>{c.unread > 0 && <b aria-label={c.unread + " unread"}>{c.unread}</b>}</span>
                </span>
              </button>
            );
          }) : (
            <div className="chat-empty"><span className="chat-empty-icon"><MessageSquare size={26} aria-hidden="true" /></span><strong>{source === "all" && !query ? "No conversations yet" : "Nothing here"}</strong><p>{source === "requests" && !query ? "When a builder you don’t know messages you, it waits here until you accept it." : source !== "all" || query ? "No conversations match this view." : IS_COMPANY ? "Start a conversation from a candidate’s talent card." : "Messages from companies and other builders appear here. Press Message on a builder’s profile or proof to start one."}</p></div>
          )}
          {listCursor && <button type="button" className="chat-more" onClick={async () => { try { const r = await apiClient(listUrl + "&cursor=" + listCursor); setConversations(old => [...old, ...r.data]); setListCursor(r.meta.nextCursor); } catch (e) { setError(e instanceof Error ? e.message : "Could not load conversations."); } }}>Load more conversations</button>}
        </div>
      </aside>
      <section className="chat-thread" aria-label="Message thread">
        {selected ? (
          <>
            <header className="chat-thread-heading">
              <button type="button" className="chat-back" aria-label="Back to conversations" onClick={() => setSelected("")}><ArrowLeft size={20} /></button>
              <Avatar name={name} url={active ? photoOf(active) : null} square={active ? squareOf(active) : false} online={active?.online} />
              <div className="chat-thread-title"><strong>{name}</strong><small className={active?.online ? "online" : ""}>{active?.online ? "Online" : about}</small></div>
              {active && <button type="button" className={"chat-star" + (active.starred ? " on" : "")} aria-pressed={active.starred} aria-label={active.starred ? "Remove from Saved" : "Save conversation"} onClick={() => void toggleStar(active)}><Star size={18} {...starProps(active.starred)} /></button>}
              {profileLink && (direct ? <NextLink className="chat-profile-link" href={profileLink}>View profile</NextLink> : <a className="chat-profile-link" href={profileLink} target="_blank" rel="noreferrer">View profile ↗</a>)}
            </header>
            <div className="chat-messages" ref={scroller} aria-live="polite">
              {messageCursor && <button type="button" className="chat-more" onClick={async () => { try { const el = scroller.current, oldHeight = el?.scrollHeight ?? 0; const r = await apiClient("/conversations/" + selected + "/messages?limit=50&cursor=" + messageCursor); setMessages(old => [...(r.data as Message[]).reverse(), ...old]); setMessageCursor(r.meta.nextCursor); requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - oldHeight; }); } catch (e) { setError(e instanceof Error ? e.message : "Could not load earlier messages."); } }}>Load earlier messages</button>}
              {messages.length ? days.map(day => (
                <div className="chat-day" key={day.label + day.runs[0].items[0].id}>
                  <p className="chat-day-label" role="separator">{day.label}</p>
                  {day.runs.map(run => {
                    const last = run.items.at(-1)!;
                    return (
                      <div key={run.items[0].id} className={"chat-run" + (run.mine ? " mine" : "")}>
                        {!run.mine && <Avatar name={name} url={active ? photoOf(active) : null} square={active ? squareOf(active) : false} size="sm" />}
                        <div className="chat-run-body">
                          {run.items.map((m, i) => (
                            <article key={m.id} className={"chat-message" + (run.mine ? " mine" : "") + (i === 0 ? " first" : "")}>
                              {m.text && <p title={clock(m.createdAt)} tabIndex={run.mine ? undefined : 0}>{m.text}</p>}
                              {m.attachments?.length ? <ul className="chat-attachments">{m.attachments.map(a => <li key={a.id}>{a.url
                                ? <a className="chat-file" href={a.url} target="_blank" rel="noreferrer"><span className="chat-file-icon"><FileText size={18} aria-hidden="true" /></span><span><strong>{a.filename}</strong><small>{fileType(a)} · {kb(a.sizeBytes)}</small></span></a>
                                : <span className="chat-file unavailable"><span className="chat-file-icon"><Paperclip size={18} aria-hidden="true" /></span><span><strong>{a.filename}</strong><small>Unavailable</small></span></span>}</li>)}</ul> : null}
                              <time className="sr-only" dateTime={m.createdAt}>{clock(m.createdAt)}</time>
                              {!run.mine && <span className="chat-message-tools"><ReportButton targetType="MESSAGE" targetId={m.id} label="Report message" /></span>}
                            </article>
                          ))}
                          <time className="chat-run-time" dateTime={last.createdAt} aria-hidden="true">{clock(last.createdAt)}</time>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )) : <div className="chat-empty"><span className="chat-empty-icon"><MessageSquare size={28} aria-hidden="true" /></span><strong>Start the conversation</strong><p>{IS_COMPANY ? "Introduce your company and the opportunity." : direct ? "Say hello. Your first message is sent as a request, and they choose whether to accept it." : "Say hello and ask about the role."}</p></div>}
            </div>
            {active?.request === "received" && (
              <div className="chat-request" role="region" aria-label="Message request">
                {confirmDelete ? <>
                  <p><strong>Delete this request?</strong> {name} won’t be able to message you again.</p>
                  <div className="chat-request-actions">
                    <button type="button" className="chat-pill" disabled={answering} onClick={() => setConfirmDelete(false)}>Keep it</button>
                    <button type="button" className="chat-pill danger-fill" disabled={answering} onClick={() => void answer(active, false)}>Delete request</button>
                  </div>
                </> : <>
                  <p><strong>{name} wants to message you.</strong> Accept to reply. Delete it and they can’t message you again.</p>
                  <div className="chat-request-actions">
                    <button type="button" className="chat-pill danger" disabled={answering} onClick={() => setConfirmDelete(true)}>Delete</button>
                    <button type="button" className="chat-pill primary" disabled={answering} onClick={() => void answer(active, true)}>Accept</button>
                  </div>
                </>}
              </div>
            )}
            {waiting && <p className="chat-waiting" role="status">Waiting for {name} to accept your message. You can write again once they do.</p>}
            {error && <div className="chat-error" role="alert">{error}{pending && !sending && <button type="button" onClick={() => send(true)}>Retry message</button>}</div>}
            {staged.length > 0 && <ul className="chat-staged" aria-label="Files to send">{staged.map(s => <li key={s.objectId}><Paperclip size={14} aria-hidden="true" /> {s.filename} <small>{kb(s.sizeBytes)}</small><button type="button" aria-label={"Remove " + s.filename} onClick={() => setStaged(old => old.filter(x => x.objectId !== s.objectId))}><X size={14} /></button></li>)}</ul>}
            <form className="chat-composer" onSubmit={e => { e.preventDefault(); void send(); }}>
              <div className="chat-composer-box">
                <label className="chat-attach" aria-label="Attach files" title="Attach files (PDF, images or Word, up to 10 MB each)">
                  <Paperclip size={18} aria-hidden="true" />
                  <input type="file" multiple hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.docx" disabled={sending || uploading || waiting || staged.length >= MAX_FILES} onChange={e => { void attach(e.target.files); e.target.value = ""; }} />
                </label>
                <textarea ref={input} aria-label="Message" aria-describedby="chat-composer-hint" placeholder={uploading ? "Uploading…" : waiting ? "Can’t write yet" : "Message…"} value={text} maxLength={5000} rows={1}
                  onChange={e => { setText(e.target.value); setPending(null); }}
                  onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
                  disabled={waiting} />
              </div>
              <span id="chat-composer-hint" className="sr-only">Press Enter to send, Shift and Enter for a new line.</span>
              <button type="submit" className="chat-send" aria-label="Send message" disabled={sending || uploading || waiting || (!text.trim() && !staged.length)}><Send size={20} aria-hidden="true" /></button>
            </form>
          </>
        ) : (
          <div className="chat-empty"><span className="chat-empty-icon"><MessageSquare size={30} aria-hidden="true" /></span><h2>Your conversations</h2><p>Pick a conversation to read and reply.</p>{error && <p role="alert">{error}</p>}</div>
        )}
      </section>
    </div>
  );
}
