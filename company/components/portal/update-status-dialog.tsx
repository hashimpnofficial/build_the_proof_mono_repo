"use client";
/** "Update Application Status": one popup for moving a candidate, planning an interview, hiring and rejecting. */
import { useId, useState } from "react";
import { ArrowRight, Calendar, CheckCircle2, Check, Clock3, FileText, Link2, MapPin, RefreshCw, Trophy, Video, X, XCircle, type LucideIcon } from "@/lib/icons";
import { apiClient, ApiError } from "@/lib/api/client";
import { rejectApplication, scheduleInterview, updateApplicationStage, updateInterview } from "@/lib/data";
import { dayValue, EMPTY_INTERVIEW, interviewData, interviewForm, lengthOptions, MODES, type InterviewForm, type InterviewMode } from "@/lib/interview-form";
import { isMoveBack, statusChoices } from "@/lib/review";
import { nextInterview } from "@/lib/role-detail";
import type { ApplicationStageValue, CompanyApplicationDto } from "@/types";
import { Feedback, useModal } from "./ui";

const ICON: Partial<Record<ApplicationStageValue, LucideIcon>> = { UNDER_REVIEW: Clock3, SHORTLISTED: CheckCircle2, INTERVIEW: Calendar, HIRED: Trophy, REJECTED: XCircle };

function Label({ htmlFor, icon: Icon, children, isRequired = false, isOptional = false }: { htmlFor: string; icon: LucideIcon; children: React.ReactNode; isRequired?: boolean; isOptional?: boolean }) {
  return <label htmlFor={htmlFor}><Icon size={18} aria-hidden="true" /><span>{children}{isRequired && <span className="required"> *</span>}{isOptional && <small> (Optional)</small>}</span></label>;
}

function InterviewFields({ form, onChange }: { form: InterviewForm; onChange: (change: Partial<InterviewForm>) => void }) {
  const id = useId(), isOnline = form.mode === "MEET" || form.mode === "VIDEO", isInPerson = form.mode === "IN_PERSON";
  return (
    <div className="us-fields">
      <div className="us-field"><Label htmlFor={id + "d"} icon={Calendar} isRequired>Interview Date</Label><input id={id + "d"} type="date" className="input" required min={dayValue(new Date())} value={form.date} onChange={e => onChange({ date: e.target.value })} /></div>
      <div className="us-field"><Label htmlFor={id + "t"} icon={Clock3} isRequired>Interview Time</Label><input id={id + "t"} type="time" className="input" required value={form.time} onChange={e => onChange({ time: e.target.value })} /></div>
      <div className="us-field"><Label htmlFor={id + "l"} icon={Clock3}>Length</Label><select id={id + "l"} className="input" value={form.minutes} onChange={e => onChange({ minutes: e.target.value })}>{lengthOptions(form.minutes).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></div>
      <div className="us-field"><Label htmlFor={id + "m"} icon={Video} isRequired>Interview Mode</Label><select id={id + "m"} className="input" value={form.mode} onChange={e => onChange({ mode: e.target.value as InterviewMode })}>{MODES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></div>
      {isOnline && <div className="us-field half"><Label htmlFor={id + "u"} icon={Link2} isRequired>{form.mode === "MEET" ? "Google Meet Link" : "Meeting Link"}</Label><input id={id + "u"} type="url" className="input" required maxLength={1000} placeholder={form.mode === "MEET" ? "https://meet.google.com/xyz-abcd-efg" : "https://"} value={form.link} onChange={e => onChange({ link: e.target.value })} /></div>}
      <div className={isOnline ? "us-field half" : "us-field full"}><Label htmlFor={id + "p"} icon={MapPin} isRequired={isInPerson} isOptional={!isInPerson}>{form.mode === "PHONE" ? "Phone Number" : "Location"}</Label><input id={id + "p"} className="input" required={isInPerson} maxLength={1000} placeholder={form.mode === "PHONE" ? "Number to call" : "Office address or location"} value={form.place} onChange={e => onChange({ place: e.target.value })} /></div>
      <p className="us-hint full">Times are in your time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone}). The candidate sees them in theirs.</p>
    </div>
  );
}

/** `onDone` gets the fresh application: after a change with what was done, or without words when it had changed elsewhere. */
export function UpdateStatusDialog({ app, onClose, onDone }: { app: CompanyApplicationDto; onClose: () => void; onDone: (app: CompanyApplicationDto, message?: string) => void }) {
  const ref = useModal(), id = useId(), planned = app.stage === "INTERVIEW" ? nextInterview(app.interviews) : null, before = planned ? interviewForm(planned) : undefined;
  const [stage, setStage] = useState<ApplicationStageValue | null>(null), [form, setForm] = useState<InterviewForm>(before ?? EMPTY_INTERVIEW);
  const [words, setWords] = useState<string | null>(null), [reason, setReason] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const isInterview = stage === "INTERVIEW", isBack = stage !== null && stage !== "REJECTED" && isMoveBack(app.stage, stage), isFinalStep = stage === "HIRED" || stage === "REJECTED";
  // Until something is typed, a planned interview shows the instructions it already has.
  const notes = words ?? (isInterview ? planned?.instructions ?? "" : ""), name = app.applicant.displayName;
  const close = () => { if (!busy) onClose(); };

  async function save() {
    if (!stage) return;
    const said = notes.trim() || undefined;
    let action: () => Promise<unknown>, done: string;
    if (stage === "INTERVIEW") {
      const result = interviewData(form, notes, new Date(), before);
      if ("error" in result) { setError(result.error); return; }
      action = () => planned ? updateInterview(app.id, planned.id, result.data) : scheduleInterview(app.id, result.data);
      done = planned ? "Interview changed." : "Interview scheduled.";
    } else if (stage === "REJECTED") {
      action = () => rejectApplication(app.id, app.updatedAt, { reason: reason.trim() || undefined, candidateMessage: said }); done = "Application rejected.";
    } else {
      if (isBack && reason.trim().length < 5) { setError("Say why this candidate moves back, in at least 5 characters."); return; }
      action = () => updateApplicationStage(app.id, stage, app.updatedAt, { note: reason.trim() || undefined, candidateMessage: said });
      done = "Status changed to " + statusChoices(app.stage).find(c => c.stage === stage)!.label + ".";
    }
    setBusy(true); setError("");
    try { await action(); }
    catch (e) {
      setError(e instanceof Error ? e.message : "Could not update this application.");
      // Someone else changed it first: load it again, so the next try works on what is true now.
      if (e instanceof ApiError && e.status === 409) { try { onDone((await apiClient("/applications/" + app.id)).data); setStage(null); setError("This application changed while you were here. Look at its status and try again."); } catch { /* The first message says enough. */ } }
      setBusy(false); return;
    }
    // It is saved. A failed reload must not look like a failed update, or people would send it twice.
    let fresh = app;
    try { fresh = (await apiClient("/applications/" + app.id)).data; } catch { /* The list shows it on the next visit. */ }
    onDone(fresh, done); onClose();
  }

  return (
    <dialog ref={ref} className="us-dialog" aria-labelledby={id} onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <form className="us-inner" noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
        <header className="us-head"><RefreshCw size={24} aria-hidden="true" /><div><h2 id={id}>Update Application Status</h2><p>{name}</p></div><button type="button" className="icon-button" aria-label="Close" onClick={close}><X size={22} /></button></header>
        <div className="us-body">
          <fieldset className="us-choices"><legend className="visually-hidden">New status</legend>
            {statusChoices(app.stage).map(c => {
              const Icon = ICON[c.stage]!, text = c.blocked ?? (c.stage === "INTERVIEW" && planned ? "Change the planned interview." : c.text);
              return (
                <label key={c.stage} className={"us-choice us-" + c.stage.toLowerCase()} data-blocked={c.blocked ? "" : undefined}>
                  <input type="radio" name="status" value={c.stage} checked={stage === c.stage} disabled={Boolean(c.blocked) || busy} onChange={() => { setStage(c.stage); setError(""); }} />
                  <Icon size={34} weight="fill" aria-hidden="true" /><strong>{c.label}</strong><span>{text}</span><i aria-hidden="true"><Check size={13} weight="bold" /></i>
                </label>
              );
            })}
          </fieldset>
          {isInterview && <InterviewFields form={form} onChange={change => setForm(old => ({ ...old, ...change }))} />}
          {(isBack || stage === "REJECTED") && <div className="us-field"><Label htmlFor={id + "r"} icon={FileText} isRequired={isBack} isOptional={!isBack}>Private reason</Label><textarea id={id + "r"} className="textarea" rows={2} maxLength={2000} required={isBack} value={reason} onChange={e => setReason(e.target.value)} aria-describedby={id + "rh"} /><small id={id + "rh"} className="us-hint">Only your team sees this.</small></div>}
          {stage && <div className="us-field"><Label htmlFor={id + "n"} icon={FileText} isOptional>Notes</Label><textarea id={id + "n"} className="textarea" rows={2} maxLength={1000} placeholder="Add any additional notes…" value={notes} onChange={e => setWords(e.target.value)} aria-describedby={id + "nh"} /><small id={id + "nh"} className="us-hint">{isInterview ? "The candidate sees these as interview instructions." : "The candidate sees these."}</small></div>}
          {isFinalStep && <p className="us-warning">{stage === "HIRED" ? `This closes ${name}’s application as hired.` : `This closes ${name}’s application.`} It cannot be undone.</p>}
          <Feedback error message={error} />
        </div>
        <footer className="us-foot"><button type="button" className="btn btn-secondary" disabled={busy} onClick={close}>Cancel</button><button className={"btn" + (stage === "REJECTED" ? " btn-danger" : "")} disabled={!stage || busy}>{busy ? "Saving…" : <>Update Status <ArrowRight size={18} /></>}</button></footer>
      </form>
    </dialog>
  );
}
