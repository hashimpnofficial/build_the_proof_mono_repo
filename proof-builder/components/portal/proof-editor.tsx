"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createProof, updateProof, getProof, uploadProofFile, addEvidenceLink, removeEvidence, submitProofForReview, type AppData, type ProofFormInput } from "@/lib/data";
import type { ProofDto } from "@/types";
import { BlockEditor, type Block } from "./block-editor";
import { PageHeader } from "@/components/common";

export function ProofEditor({ data, initial }: { data: AppData; initial?: ProofDto }) {
  const router = useRouter();
  const [proof, setProof] = useState(initial);
  const [values, setValues] = useState<ProofFormInput>(() => ({
    title: initial?.title ?? "", summary: initial?.summary ?? "", description: initial?.description ?? "",
    skillCategoryId: initial?.skillCategory?.id, skillIds: initial?.skills.map(s => s.id) ?? [],
    proofType: initial?.proofType ?? "PROJECT", clientType: initial?.clientType ?? "", clientName: initial?.clientName ?? "",
    showClientName: initial?.showClientName ?? false, durationText: initial?.durationText ?? "",
    roleTitle: initial?.roleTitle ?? "", contribution: initial?.contribution ?? "", challenge: initial?.challenge ?? "",
    approach: initial?.approach ?? "", solution: initial?.solution ?? "", outcome: initial?.outcome ?? "",
    keyOutcomes: initial?.keyOutcomes ?? "", methods: initial?.methods ?? "", tools: initial?.tools ?? [],
    visibility: initial?.visibility ?? "PUBLIC",
  }));
  const [blocks, setBlocks] = useState<Block[]>(initial?.contentBlocks ?? []);
  const [tools, setTools] = useState(initial?.tools.join(", ") ?? "");
  const [evidenceDescription,setEvidenceDescription]=useState("");
  const [presentation,setPresentation]=useState("LINK");
  const [link, setLink] = useState(""); const [label, setLabel] = useState("");
  const [savedState,setSavedState] = useState(() => JSON.stringify({values,blocks,tools}));
  const dirty=JSON.stringify({values,blocks,tools})!==savedState;
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [message, setMessage] = useState("");
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue=""; };
    window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function change(key: keyof ProofFormInput, value: string | boolean | string[]) { setValues(v => ({ ...v, [key]:value })); setMessage(""); }
  async function save() {
    const contentBlocks = blocks.map(({url, ...block}) => block.type === "image" ? block : {...block, ...(url ? {url} : {})});
    const payload = { ...values, skillCategoryId:values.skillCategoryId || null, tools:tools.split(",").map(t => t.trim()).filter(Boolean), contentBlocks };
    const saved = proof ? await updateProof(proof.id, payload) : await createProof(payload);
    setProof(saved); setSavedState(JSON.stringify({values,blocks,tools})); return saved;
  }
  async function act(operation: () => Promise<void>) { setBusy(true); setError(""); setMessage(""); try { await operation(); } catch(e) { setError(e instanceof Error ? e.message : "Could not save your work."); } finally { setBusy(false); } }
  const text = (key:keyof ProofFormInput, title:string, max=2000, multiline=true) => <label className="field" key={key}><span>{title}</span>{multiline ? <textarea className="textarea" maxLength={max} value={String(values[key] ?? "")} onChange={e => change(key,e.target.value)} /> : <input className="input" maxLength={max} value={String(values[key] ?? "")} onChange={e => change(key,e.target.value)} />}</label>;
  return <div className="page-stack"><PageHeader eyebrow="Your work" title={initial ? "Edit proof" : "Create proof"} description="Save a draft at any point. Publish when your story and evidence are ready."/><form className="form-stack" onSubmit={e => {e.preventDefault(); void act(async () => {await save(); setMessage(proof?.status === "PUBLISHED" || proof?.status === "FEATURED" ? "Changes saved." : "Draft saved.");});}}>
    <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}><section className="card card-pad"><h2>Basic information</h2>{text("title","Title",100,false)}{text("summary","Short description",300)}{text("roleTitle","Your role",100,false)}{text("contribution","Your contribution")}
    <label className="field"><span>Proof type</span><select className="input" value={values.proofType} onChange={e => change("proofType",e.target.value)}>{["PROJECT","CASE_STUDY","DESIGN_SYSTEM","CODE_REPOSITORY","CAMPAIGN","RESEARCH"].map(t => <option key={t} value={t}>{t.replaceAll("_"," ")}</option>)}</select></label>
    {text("clientType","Client or project context",100,false)}{text("clientName","Client name",200,false)}<label><input type="checkbox" checked={values.showClientName} onChange={e => change("showClientName",e.target.checked)}/> Show client name to viewers</label>{text("durationText","Project duration",200,false)}</section>
    <section className="card card-pad"><h2>Your story</h2>{text("description","Project description",5000)}{text("challenge","Problem or challenge")}{text("approach","Approach")}{text("solution","Solution")}{text("outcome","Results")}{text("keyOutcomes","Key outcomes")}{text("methods","Methods")}</section>
    <section className="card card-pad"><h2>Skills and tools</h2><label className="field"><span>Category</span><select className="input" value={values.skillCategoryId ?? ""} onChange={e => change("skillCategoryId",e.target.value)}><option value="">Select a category</option>{data.skillCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><div className="chip-row">{data.skills.filter(s => !values.skillCategoryId || s.categoryId === values.skillCategoryId).map(s => <label key={s.id} className="badge"><input type="checkbox" checked={values.skillIds.includes(s.id)} onChange={e => change("skillIds",e.target.checked ? [...values.skillIds,s.id] : values.skillIds.filter(id => id !== s.id))}/> {s.name}</label>)}</div><label className="field"><span>Tools, separated by commas</span><input className="input" value={tools} onChange={e => setTools(e.target.value)}/></label></section>
    <section className="card card-pad"><h2>Evidence</h2><p className="subtle">Files use private storage. Shared Drive URLs should be accessible to your intended viewers.</p><label className="field"><span>Evidence title</span><input className="input" value={label} maxLength={120} onChange={e => setLabel(e.target.value)}/></label><label className="field"><span>Evidence description</span><textarea className="textarea" maxLength={2000} value={evidenceDescription} onChange={e=>setEvidenceDescription(e.target.value)}/></label><label className="field"><span>Evidence presentation</span><select className="input" value={presentation} onChange={e=>setPresentation(e.target.value)}>{["LINK","IMAGE","VIDEO","DOCUMENT"].map(p=><option key={p} value={p}>{p}</option>)}</select></label><label className="field"><span>Upload file</span><input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.zip,.docx,.pptx,.xlsx" onChange={e => {const file=e.target.files?.[0]; if(file) void act(async () => {const saved=await save(); await uploadProofFile(saved.id,file,{label,description:evidenceDescription,presentation}); setProof(await getProof(saved.id)); setMessage("File uploaded.");}); e.target.value="";}}/></label>
    <label className="field"><span>HTTPS link, video, or shared Drive URL</span><input type="url" className="input" value={link} onChange={e => setLink(e.target.value)}/></label><button type="button" className="btn btn-secondary" disabled={!link.trim()} onClick={() => void act(async () => {const saved=await save(); await addEvidenceLink(saved.id,link,label,{description:evidenceDescription,presentation}); setProof(await getProof(saved.id)); setLink(""); setLabel("");})}>Add link</button>
    {proof?.files.map(f => <div className="list-row" key={f.id}><a href={f.url ?? undefined} target="_blank" rel="noreferrer">{f.label || f.kind}</a><button className="btn btn-secondary" type="button" onClick={() => void act(async () => {await removeEvidence(proof.id,f.id);setProof(await getProof(proof.id));})}>Remove</button></div>)}
    <BlockEditor proofId={proof?.id} blocks={blocks} onChange={setBlocks}/>{!proof && <p className="tiny">Save the draft before adding an image block.</p>}</section>
    <section className="card card-pad"><h2>Visibility</h2><label className="field"><span>Who can see this proof?</span><select className="input" value={values.visibility} onChange={e => change("visibility",e.target.value)}><option value="PUBLIC">Public — discoverable</option><option value="UNLISTED">Unlisted — accessible by link</option><option value="PRIVATE">Private — only you</option></select></label><p className="subtle">Sharing a proof in an application requires consent and sends a snapshot only to that company.</p></section></fieldset>
    {error && <p role="alert" className="notice notice-danger">{error}</p>}{message && <p role="status">{message}</p>}<div className="action-row"><button className="btn btn-secondary" disabled={busy} type="submit">{busy ? "Saving…" : proof?.status === "PUBLISHED" || proof?.status === "FEATURED" ? "Save changes" : "Save draft"}</button>{(!proof || proof.status === "DRAFT") && <button className="btn btn-primary" disabled={busy} type="button" onClick={() => void act(async () => {const saved=await save(); await submitProofForReview(saved.id); router.push("/user/proofs/"+saved.id); router.refresh();})}>Publish proof</button>}<Link className="btn btn-secondary" href={proof ? "/user/proofs/"+proof.id : "/user/proofs"}>Back to proofs</Link></div></form></div>;
}
