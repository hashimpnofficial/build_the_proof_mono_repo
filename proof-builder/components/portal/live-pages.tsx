/* eslint-disable @next/next/no-img-element -- API media uses signed URLs. */
"use client";
import { ListSkeleton, DetailSkeleton } from "@/components/common/skeleton";
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useRef } from 'react';
import { Bookmark, ArrowRight, FileText, Plus, Briefcase, Zap, Bell, Search, MoreVertical, Building2, UserRound } from 'lucide-react';
import { apiClient } from '@/lib/api/client';
import { publicAppHref } from '@/lib/role-apps';
import { formatEnumLabel } from '@/lib/utils';
import type { ProofDto, PublicOpportunityDto, BuilderApplicationDto, User } from '@/types';
import { type AppData, getProfileStrength, updateProof, deleteProof } from '@/lib/data';
import { StatusBadge } from '@/components/common';
import { builderShortcuts, numbers, profileNudge, showNumbers, type Stats } from '@/lib/dashboard';

type Page<T>={data:T[];meta:{hasMore:boolean;nextCursor:string|null}};
export type BookmarkItem={type:'proof'|'opportunity'|'challenge';id:string;title:string;description:string|null;author:string;href:string;imageUrl:string|null;savedAt:string;skills:string[];status:string};
export function useCollection<T>(url:string){
 const [items,setItems]=useState<T[]>([]),[cursor,setCursor]=useState<string|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false),[version,setVersion]=useState(0);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>{const controller=new AbortController();active.current=controller;setItems([]);setCursor(null);setBusy(false);setLoading(true);setError('');apiClient(url,{signal:controller.signal}).then((r:Page<T>)=>{if(!controller.signal.aborted){setItems(r.data);setCursor(r.meta?.nextCursor??null);}}).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[url,version]);
 async function more(){const controller=active.current;if(!cursor||busy||!controller)return;setBusy(true);try{const r:Page<T>=await apiClient(url+(url.includes('?')?'&':'?')+'cursor='+encodeURIComponent(cursor),{signal:controller.signal});if(!controller.signal.aborted){setItems(old=>[...old,...r.data]);setCursor(r.meta.nextCursor);}}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Could not load more results.');}finally{if(!controller.signal.aborted)setBusy(false);}}
 return {items,cursor,loading,error,busy,more,reload:()=>setVersion(v=>v+1)};
}
function useDebounced(value:string){const [v,setV]=useState(value);useEffect(()=>{const timer=setTimeout(()=>setV(value),300);return()=>clearTimeout(timer);},[value]);return v;}
export function useBookmarks(type:BookmarkItem['type']){
 const [items,setItems]=useState<BookmarkItem[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState('');
 useEffect(()=>{let active=true;async function load(){try{const all:BookmarkItem[]=[];let cursor:string|null=null;do{const r:Page<BookmarkItem>=await apiClient('/bookmarks?type='+type+'&limit=100'+(cursor?'&cursor='+cursor:''));all.push(...r.data);cursor=r.meta.nextCursor;}while(cursor);if(active)setItems(all);}catch(e){if(active)setError(e instanceof Error?e.message:'Could not load bookmarks.');}}void load();return()=>{active=false;};},[type]);
 async function toggle(id:string,href:string){setBusy(id);setError('');const saved=items.some(s=>s.id===id);try{await apiClient('/bookmarks/'+type+'/'+id,{method:saved?'DELETE':'PUT'});if(saved)setItems(old=>old.filter(s=>s.id!==id));else setItems(old=>[...old,{id,type,href,title:'',description:null,author:'',imageUrl:null,savedAt:new Date().toISOString(),skills:[],status:''}]);}catch(e){setError(e instanceof Error?e.message:'Could not update bookmark.');}finally{setBusy('');}}
 return {items,error,busy,toggle};
}
function Banner({title,text,action}:{title:string;text:string;action?:React.ReactNode}){return <header className="live-banner"><div><span className="live-eyebrow">Your proof workspace</span><h1>{title}</h1><p>{text}</p></div>{action}</header>;}
function State({loading,error,empty,onRetry}:{loading:boolean;error:string;empty:boolean;onRetry:()=>void}){if(loading)return <ListSkeleton label="Loading your records"/>;if(error)return <div className="live-state" role="alert"><h2>Could not load this view</h2><p>{error}</p><button className="btn btn-secondary" onClick={onRetry}>Try again</button></div>;if(empty)return <div className="live-state"><FileText size={32}/><h2>Nothing here yet</h2><p>Your work and activity will appear here as you get started.</p></div>;return null;}
function More({collection}:{collection:{cursor:string|null;busy:boolean;more:()=>void}}){return collection.cursor?<button className="btn btn-secondary live-more" onClick={collection.more} disabled={collection.busy}>{collection.busy?'Loading…':'Load more'}</button>:null;}
function ProofCardMenu({proof,onChanged}:{proof:ProofDto;onChanged:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[confirming,setConfirming]=useState(false);
 async function run(action:()=>Promise<unknown>){setBusy(true);setError('');try{await action();setConfirming(false);onChanged();}catch(e){setError(e instanceof Error?e.message:'Could not update this proof.');}finally{setBusy(false);}}
 const editable=['DRAFT','PUBLISHED','FEATURED'].includes(proof.status);
 return <details className="proof-menu"><summary aria-label={'Actions for '+proof.title}><MoreVertical size={18}/></summary><div className="proof-menu-panel">
  {editable&&<Link href={'/user/proofs/'+proof.id+'?edit=1'}>{proof.status==='DRAFT'?'Continue draft':'Edit proof'}</Link>}
  <div className="proof-menu-group" role="group" aria-label="Visibility"><span>Visibility</span>{(['PUBLIC','UNLISTED','PRIVATE'] as const).map(v=><button type="button" key={v} aria-pressed={proof.visibility===v} disabled={busy||proof.visibility===v} onClick={()=>void run(()=>updateProof(proof.id,{visibility:v}))}>{formatEnumLabel(v)}</button>)}</div>
  {confirming?<div className="proof-menu-confirm" role="alertdialog" aria-label="Confirm delete"><p>Delete this proof? It is removed from your profile and search.</p><button type="button" className="danger" disabled={busy} onClick={()=>void run(()=>deleteProof(proof.id))}>{busy?'Deleting…':'Delete proof'}</button><button type="button" disabled={busy} onClick={()=>setConfirming(false)}>Cancel</button></div>:<button type="button" className="danger" onClick={()=>setConfirming(true)}>Delete…</button>}
  {error&&<p role="alert" className="proof-menu-error">{error}</p>}
 </div></details>;
}
function ProofCard({proof,onChanged}:{proof:ProofDto;onChanged?:()=>void}){return <article className="live-card"><Link className="live-cover" href={'/user/proofs/'+proof.id}>{proof.thumbnailUrl?<img src={proof.thumbnailUrl} alt={proof.title} loading="lazy"/>:<div className="live-image-empty"><FileText size={36}/></div>}</Link><div className="live-card-body"><div className="live-row"><span className="live-eyebrow">{proof.skillCategory?.name ?? "Uncategorized"}</span><span className="proof-card-flags"><StatusBadge value={proof.status}/>{onChanged&&<ProofCardMenu proof={proof} onChanged={onChanged}/>}</span></div><h2><Link href={'/user/proofs/'+proof.id}>{proof.title}</Link></h2><p>{proof.summary}</p><div className="tag-row">{proof.skills.slice(0,3).map(s=><span className="tag" key={s.id}>{s.name}</span>)}</div><div className="live-row"><small>Updated {new Date(proof.updatedAt).toLocaleDateString()}</small><Link className="text-link" href={'/user/proofs/'+proof.id}>View project <ArrowRight size={14}/></Link></div></div></article>;}
const SHORTCUT_ICONS: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = { create: Plus, challenge: Zap, opportunities: Briefcase, companies: Building2, bookmarks: Bookmark, profile: UserRound };
const shortDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
/** Canva-style card: the thumbnail sits in a grey tile; title and one meta line sit below it. */
function ProofTile({ proof }: { proof: ProofDto }) {
 return <Link className="tile" href={'/user/proofs/' + proof.id}>
  <span className="tile-thumb">{proof.thumbnailUrl ? <img src={proof.thumbnailUrl} alt="" loading="lazy" /> : <FileText size={28} aria-hidden="true" />}</span>
  <span className="tile-title">{proof.title}</span>
  <span className="tile-meta">{formatEnumLabel(proof.status)} · edited {shortDay(proof.updatedAt)}</span>
 </Link>;
}
export function LiveDashboard({ data, profile }: { data: AppData; profile: User }) {
 const [stats, setStats] = useState<Stats>(null), [error, setError] = useState('');
 const [strength, setStrength] = useState<{ score: number; unmet: string[] } | null>(null);
 const [liveNow, setLiveNow] = useState<{ id: string; title: string; deadline: string | null; company: { displayName: string } }[]>([]);
 const [q, setQ] = useState('');
 const router = useRouter();
 useEffect(() => {
  apiClient('/public/challenges?limit=24').then(r => setLiveNow((r.data as { id: string; title: string; status: string; deadline: string | null; company: { displayName: string } }[]).filter(c => c.status === 'LIVE').slice(0, 3))).catch(() => setLiveNow([]));
  apiClient('/proofs/analytics/summary').then(r => setStats(r.data)).catch(e => setError(e.message));
  getProfileStrength().then(s => setStrength(s)).catch(() => {});
 }, []);
 const shortcuts = builderShortcuts({ live: liveNow.length > 0, strength: strength?.score ?? null });
 return <div className="home">
  <section className="hero" aria-labelledby="home-title">
   <h1 id="home-title" className="hero-title">What will you create today, {profile.name.split(' ')[0]}?</h1>
   <form className="hero-search" role="search" onSubmit={e => { e.preventDefault(); const term = q.trim(); if (term.length >= 2) router.push('/user/opportunities?q=' + encodeURIComponent(term)); }}>
    <Search size={20} aria-hidden="true" />
    <input type="search" aria-label="Search opportunities" placeholder="Search opportunities, companies or skills" value={q} onChange={e => setQ(e.target.value)} />
   </form>
   <ul className="shortcuts">{shortcuts.map(s => {
    const Icon = SHORTCUT_ICONS[s.key] ?? Plus;
    return <li key={s.key}><Link className="shortcut" href={s.key === 'companies' ? publicAppHref(s.href) : s.href}>
     <span className={'shortcut-circle tone-' + s.tone}><Icon size={22} />{s.live && <span className="shortcut-dot" />}</span>
     <span className="shortcut-label">{s.label}{s.live && <span className="visually-hidden"> (live now)</span>}</span>
    </Link></li>;
   })}</ul>
  </section>
  {strength && strength.score < 100 && <section className="nudge" aria-label="Profile completeness">
   <div className="nudge-main">
    <strong>Your profile is {strength.score}% complete</strong>
    <span className="nudge-bar" role="progressbar" aria-label="Profile completeness" aria-valuemin={0} aria-valuemax={100} aria-valuenow={strength.score}><span style={{ width: strength.score + '%' }} /></span>
   </div>
   <div className="nudge-chips">{profileNudge(strength.unmet ?? []).map(c => <Link key={c.label} href={c.href} className="chip">{c.label}</Link>)}</div>
   <Link className="text-link nudge-link" href="/user/settings">Finish profile <ArrowRight size={14} /></Link>
  </section>}
  {error && <p role="alert" className="home-error">Your numbers could not be loaded. {error}</p>}
  <section aria-labelledby="continue-title">
   <div className="section-head"><h2 id="continue-title">Continue working</h2><Link href="/user/proofs">See all</Link></div>
   {data.proofs.length
    ? <div className="tile-grid">{data.proofs.slice(0, 6).map(p => <ProofTile proof={p} key={p.id} />)}</div>
    : <div className="tile-grid"><Link className="tile tile-create" href="/user/proofs/new"><span className="tile-thumb"><Plus size={30} aria-hidden="true" /></span><span className="tile-title">Create your first proof</span><span className="tile-meta">It takes a few minutes</span></Link></div>}
  </section>
  {stats && showNumbers(stats) && <section aria-labelledby="numbers-title">
   <h2 id="numbers-title" className="visually-hidden">Your numbers</h2>
   <dl className="stat-strip">{numbers(stats).map(n => <div key={n.label}><dt>{n.label}</dt><dd>{n.value.toLocaleString()}</dd></div>)}</dl>
  </section>}
  {liveNow.length > 0 && <section aria-labelledby="live-title">
   <div className="section-head"><h2 id="live-title">Live challenges</h2><Link href="/user/challenges">See all</Link></div>
   <ul className="live-cards">{liveNow.map(c => <li key={c.id}><Link href={'/user/challenges/' + c.id}><span className="badge badge-success">Live</span><strong>{c.title}</strong><small>{c.company.displayName}{c.deadline ? ' · closes ' + shortDay(c.deadline) : ''}</small></Link></li>)}</ul>
  </section>}
 </div>;
}
export function LiveProofs(){const [q,setQ]=useState(''),[status,setStatus]=useState(''),[sort,setSort]=useState('updatedAt:desc'),search=useDebounced(q);const params=new URLSearchParams({limit:'12'});if(search.trim().length>=2)params.set('q',search.trim());if(status)params.set('status',status);{const [by,order]=sort.split(':');params.set('sort',by!);params.set('order',order!);}const result=useCollection<ProofDto>('/proofs?'+params);
 return <div className="live-workspace"><Banner title="Your work. Your proof." text="Keep your projects, evidence and publication history in one place." action={<Link className="btn" href="/user/proofs/new"><Plus size={18}/> Create proof</Link>}/><div className="live-toolbar"><label className="live-search"><Search size={18}/><input aria-label="Search your proofs" placeholder="Search your projects…" value={q} onChange={e=>setQ(e.target.value)}/></label><select aria-label="Proof status" className="input" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{['DRAFT','PUBLISHED','FEATURED','ARCHIVED'].map(s=><option value={s} key={s}>{formatEnumLabel(s)}</option>)}</select><select aria-label="Sort proofs" className="input" value={sort} onChange={e=>setSort(e.target.value)}><option value="updatedAt:desc">Latest updated</option><option value="updatedAt:asc">Oldest updated</option><option value="createdAt:desc">Newest created</option><option value="createdAt:asc">Oldest created</option></select></div><State loading={result.loading} error={result.error} empty={!result.items.length} onRetry={result.reload}/>{!result.loading&&!result.error&&<div className="live-grid">{result.items.map(p=><ProofCard proof={p} key={p.id} onChanged={result.reload}/>)}</div>}<More collection={result}/></div>;
}
const OPPORTUNITY_TABS: { id: string; label: string; types: string[] }[] = [
 { id: 'all', label: 'All', types: [] },
 { id: 'jobs', label: 'Jobs', types: ['FULL_TIME', 'PART_TIME', 'CONTRACT'] },
 { id: 'internships', label: 'Internships', types: ['INTERNSHIP', 'APPRENTICESHIP', 'CAMPUS', 'GRADUATE'] },
 { id: 'freelance', label: 'Freelance projects', types: ['FREELANCE'] },
];
const EXPERIENCE_LEVELS = ['INTERN', 'ENTRY', 'JUNIOR', 'MID', 'SENIOR', 'LEAD'];
function daysBetween(from: Date, to: Date) { return Math.floor((to.getTime() - from.getTime()) / 86400000); }
function postedAgo(iso: string) {
 const days = Math.max(0, daysBetween(new Date(iso), new Date()));
 return days === 0 ? 'Posted today' : days === 1 ? 'Posted yesterday' : days < 30 ? `Posted ${days} days ago` : `Posted ${Math.floor(days / 30)} mo ago`;
}
/** Closing within a week (and not already past) is flagged urgent. */
function deadlineInfo(iso: string | null) {
 if (!iso) return null;
 const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
 if (days < 0) return null;
 return { urgent: days <= 7, text: days === 0 ? 'Closes today' : days === 1 ? 'Closes tomorrow' : `Closes in ${days} days` };
}
export function LiveOpportunities(){
 const [q,setQ]=useState(()=>typeof window==='undefined'?'':new URLSearchParams(window.location.search).get('q')??''),[tab,setTab]=useState('all'),[workMode,setWorkMode]=useState(''),[city,setCity]=useState(''),[skill,setSkill]=useState(''),[level,setLevel]=useState(''),[sort,setSort]=useState('publishedAt'),[actionError,setActionError]=useState(''),[skills,setSkills]=useState<{slug:string;name:string}[]>([]);
 const search=useDebounced(q),place=useDebounced(city),saved=useBookmarks('opportunity');
 useEffect(()=>{apiClient('/skills?limit=100').then(r=>setSkills(r.data)).catch(()=>setSkills([]));},[]);
 const params=new URLSearchParams({limit:'12',sort});
 if(search.trim().length>=2)params.set('q',search.trim());
 if(place.trim())params.set('city',place.trim());
 if(workMode)params.set('workMode',workMode);
 if(skill)params.set('skillSlug',skill);
 if(level)params.set('experienceLevel',level);
 for(const type of OPPORTUNITY_TABS.find(t=>t.id===tab)!.types)params.append('type',type);
 const result=useCollection<PublicOpportunityDto>('/public/opportunities?'+params);
 const filtered=Boolean(search.trim().length>=2||place.trim()||workMode||skill||level||tab!=='all');
 function reset(){setQ('');setCity('');setWorkMode('');setSkill('');setLevel('');setTab('all');setSort('publishedAt');}
 async function bookmark(item:PublicOpportunityDto){try{const r=await apiClient('/public/companies/'+item.company.slug+'/opportunities/'+item.slug);await saved.toggle(r.data.id,'/opportunities/'+item.company.slug+'/'+item.slug);}catch(e){setActionError(e instanceof Error?e.message:'Could not save role.');}}
 return <div className="live-workspace"><Banner title="Open doors. Real opportunities." text="Find teams that value your skills and the work behind them."/>
  <div className="opp-tabs" role="tablist" aria-label="Opportunity categories">{OPPORTUNITY_TABS.map(t=><button key={t.id} type="button" role="tab" aria-selected={tab===t.id} className={tab===t.id?'active':''} onClick={()=>setTab(t.id)}>{t.label}</button>)}</div>
  <p className="subtle opp-note">Hackathons and time-boxed contests live under <Link href="/user/challenges">Challenges</Link>.</p>
  <div className="live-toolbar opp-filters"><label className="live-search"><Search size={18}/><input aria-label="Search opportunities" placeholder="Role, company, or skill…" value={q} onChange={e=>setQ(e.target.value)}/></label>
   <input className="input" aria-label="Location" placeholder="City" value={city} onChange={e=>setCity(e.target.value)}/>
   <select aria-label="Work mode" className="input" value={workMode} onChange={e=>setWorkMode(e.target.value)}><option value="">Every work mode</option>{['REMOTE','HYBRID','ON_SITE'].map(s=><option value={s} key={s}>{formatEnumLabel(s)}</option>)}</select>
   <select aria-label="Skill" className="input" value={skill} onChange={e=>setSkill(e.target.value)}><option value="">Any skill</option>{skills.map(s=><option value={s.slug} key={s.slug}>{s.name}</option>)}</select>
   <select aria-label="Experience level" className="input" value={level} onChange={e=>setLevel(e.target.value)}><option value="">Any level</option>{EXPERIENCE_LEVELS.map(s=><option value={s} key={s}>{formatEnumLabel(s)}</option>)}</select>
   <select aria-label="Sort opportunities" className="input" value={sort} onChange={e=>setSort(e.target.value)}><option value="publishedAt">Latest</option><option value="applicationDeadline">Closing soon</option></select>
   {filtered&&<button type="button" className="btn btn-secondary" onClick={reset}>Clear filters</button>}
  </div>
  {(saved.error||actionError)&&<p role="alert">{saved.error||actionError}</p>}
  <State loading={result.loading} error={result.error} empty={!result.items.length} onRetry={result.reload}/>
  <div className="live-grid">{!result.loading&&result.items.map(o=>{const href='/opportunities/'+o.company.slug+'/'+o.slug,isSaved=saved.items.some(s=>s.href===href),closing=deadlineInfo(o.applicationDeadline);return <article className="live-card live-job" key={href}><div className="live-card-body"><div className="live-row"><div className="live-company">{o.company.logoUrl?<img src={o.company.logoUrl} alt=""/>:<Briefcase size={28}/>}<strong>{o.company.displayName}</strong></div><button className="live-icon" aria-label={(isSaved?'Unsave ':'Save ')+o.title} aria-pressed={isSaved} disabled={!!saved.busy} onClick={()=>bookmark(o)}><Bookmark size={21} fill={isSaved?'currentColor':'none'}/></button></div>
   <div className="opp-flags"><span className="tag">{formatEnumLabel(o.type)}</span>{closing?.urgent&&<span className="badge badge-danger">Urgent</span>}</div>
   <h2>{o.title}</h2><p>{formatEnumLabel(o.workMode)} · {o.location?.city??'Flexible location'} · {formatEnumLabel(o.experienceLevel)}</p><div className="tag-row">{o.skills.slice(0,4).map(s=><span className="tag" key={s.slug}>{s.name}</span>)}</div><p>{o.compensation?`${o.compensation.currency} ${o.compensation.min.toLocaleString()}–${o.compensation.max.toLocaleString()} / ${formatEnumLabel(o.compensation.period)}`:'Discuss compensation with the team'}</p>
   <small className="opp-meta">{postedAgo(o.publishedAt)}{closing?` · ${closing.text}`:''}</small>
   <div className="opp-actions"><Link className="btn btn-secondary" href={'/user'+href}>View details</Link><Link className="btn" href={'/user'+href+'#apply'}>Apply now <ArrowRight size={16}/></Link></div></div></article>;})}</div><More collection={result}/></div>;
}
type MyChallenge={challengeId:string;title:string;company:{displayName:string;slug:string};challengeStatus:string;deadline:string|null;joinedAt:string;submittedAt:string|null;participation:'JOINED'|'SUBMITTED'|'UNDER_REVIEW'|'SHORTLISTED'|'WINNER'|'NOT_SELECTED';winnerRank:number|null};
const TRACK_STEPS=['Applied','Under review','Shortlisted','Interview','Result'];
function trackIndex(stage:string){return ({APPLIED:0,UNDER_REVIEW:1,SHORTLISTED:2,INTERVIEW:3,HIRED:4,REJECTED:4} as Record<string,number>)[stage]??0;}
const shortDate=(iso:string)=>new Date(iso).toLocaleDateString(undefined,{day:'numeric',month:'short'});
function ApplicationTracker({a}:{a:BuilderApplicationDto}){
 const at=trackIndex(a.stage),finished=a.stage==='HIRED'||a.stage==='REJECTED';
 return <ol className={'app-tracker'+(a.withdrawnAt?' withdrawn':'')} aria-label="Application progress">{TRACK_STEPS.map((label,i)=>{
  const state=i<at||(finished&&i===at)?'done':i===at?'current':'todo';
  const text=i===4&&finished?(a.stage==='HIRED'?'Hired':'Not selected'):label;
  const when=i===0?a.createdAt:i===at&&at>0?a.stageChangedAt:null;
  return <li key={label} className={state+(i===4&&a.stage==='REJECTED'?' rejected':'')} aria-current={state==='current'?'step':undefined}><span className="dot"/><strong>{text}</strong>{when&&<small>{shortDate(when)}</small>}</li>;
 })}</ol>;
}
export function LiveApplications(){
 const [tab,setTab]=useState<'jobs'|'challenges'>('jobs');
 const [stage,setStage]=useState(''),[q,setQ]=useState(''),[standing,setStanding]=useState('');
 const result=useCollection<BuilderApplicationDto>('/applications?limit=100&includeWithdrawn=true');
 const [mine,setMine]=useState<MyChallenge[]>([]),[mineLoading,setMineLoading]=useState(true),[mineError,setMineError]=useState('');
 useEffect(()=>{let active=true;apiClient('/me/challenges').then(r=>{if(active)setMine(r.data);}).catch(e=>{if(active)setMineError(e instanceof Error?e.message:'Could not load your challenges.');}).finally(()=>{if(active)setMineLoading(false);});return()=>{active=false;};},[]);
 const all=result.items,effective=(a:BuilderApplicationDto)=>a.withdrawnAt?'WITHDRAWN':a.stage;
 const count=(fn:(a:BuilderApplicationDto)=>boolean)=>all.filter(fn).length;
 const tiles:[string,number][]=[['Total',all.length],['Under review',count(a=>effective(a)==='UNDER_REVIEW')],['Shortlisted',count(a=>effective(a)==='SHORTLISTED')],['Interview',count(a=>effective(a)==='INTERVIEW')],['Hired',count(a=>effective(a)==='HIRED')],['Not selected',count(a=>effective(a)==='REJECTED')],['Withdrawn',count(a=>effective(a)==='WITHDRAWN')]];
 const needle=q.trim().toLowerCase();
 const shown=all.filter(a=>(!stage||effective(a)===stage)&&(!needle||(a.opportunity.title+' '+a.opportunity.company.displayName).toLowerCase().includes(needle)));
 const shownChallenges=mine.filter(c=>!standing||c.participation===standing);
 return <div className="live-workspace">
   <Banner title="Track your next chapter." text="Follow your job applications, submitted work, and challenge participations."/>
   <div className="opp-tabs" role="tablist" aria-label="Applications and challenges">
     <button type="button" role="tab" aria-selected={tab==='jobs'} className={tab==='jobs'?'active':''} onClick={()=>setTab('jobs')}>Job applications ({all.length}{result.cursor?'+':''})</button>
     <button type="button" role="tab" aria-selected={tab==='challenges'} className={tab==='challenges'?'active':''} onClick={()=>setTab('challenges')}>My challenges ({mine.length})</button>
   </div>
   {tab==='jobs'?(
     <>
       <div className="app-summary" aria-label="Application summary">{tiles.map(([label,value])=><div key={label}><span>{label}</span><strong>{result.loading?'—':value}</strong></div>)}</div>
       <div className="live-toolbar"><label className="live-search"><Search size={18}/><input aria-label="Search applications" placeholder="Search by role or company…" value={q} onChange={e=>setQ(e.target.value)}/></label>
         <select className="input" aria-label="Application stage" value={stage} onChange={e=>setStage(e.target.value)}><option value="">All stages</option>{['APPLIED','UNDER_REVIEW','SHORTLISTED','INTERVIEW','HIRED','REJECTED','WITHDRAWN'].map(s=><option value={s} key={s}>{s==='REJECTED'?'Not selected':formatEnumLabel(s)}</option>)}</select></div>
       <State loading={result.loading} error={result.error} empty={!result.loading&&!result.error&&!all.length} onRetry={result.reload}/>
       {!result.loading&&!result.error&&all.length>0&&!shown.length&&<div className="live-state"><h2>No applications match</h2><p>Try a different search or stage.</p></div>}
       <div className="live-list">{!result.loading&&shown.map(a=><article className="live-card live-application app-card" key={a.id}><div><span className="live-eyebrow">{a.opportunity.company.displayName}</span><h2>{a.opportunity.title}</h2><p>{a.proofs.length} submitted proof{a.proofs.length===1?'':'s'} · Applied {new Date(a.createdAt).toLocaleDateString()}</p></div><StatusBadge value={a.withdrawnAt?'WITHDRAWN':a.stage}/><Link className="btn btn-secondary" href={'/user/applications/'+a.id}>View application</Link><ApplicationTracker a={a}/></article>)}</div>
       <More collection={result}/>
     </>
   ):(
     <>
       <div className="live-toolbar"><select className="input" aria-label="Challenge status" value={standing} onChange={e=>setStanding(e.target.value)}><option value="">All statuses</option>{['JOINED','SUBMITTED','UNDER_REVIEW','SHORTLISTED','WINNER','NOT_SELECTED'].map(s=><option value={s} key={s}>{formatEnumLabel(s)}</option>)}</select></div>
       <State loading={mineLoading} error={mineError} empty={!mineLoading&&!mineError&&!mine.length} onRetry={()=>window.location.reload()}/>
       <div className="live-list">
         {shownChallenges.map(c=>(
           <article className="live-card live-application" key={c.challengeId}>
             <div>
               <span className="live-eyebrow">{c.company.displayName}</span>
               <h2>{c.title}</h2>
               <p>Joined {new Date(c.joinedAt).toLocaleDateString()}{c.submittedAt?` · Submitted ${new Date(c.submittedAt).toLocaleDateString()}`:''}{c.deadline&&c.participation==='JOINED'?` · Deadline ${new Date(c.deadline).toLocaleDateString()}`:''}</p>
             </div>
             <div style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap'}}>
               <span className={'badge '+(c.participation==='WINNER'?'badge-success':c.participation==='NOT_SELECTED'?'badge-danger':'badge-info')}>{c.participation==='WINNER'&&c.winnerRank?`Winner · #${c.winnerRank}`:formatEnumLabel(c.participation)}</span>
               <Link className="btn btn-secondary" href={`/user/challenges/${c.challengeId}`}>View challenge →</Link>
             </div>
           </article>
         ))}
       </div>
       {!mineLoading&&!mineError&&mine.length>0&&!shownChallenges.length&&<div className="live-state"><h2>No challenges with that status</h2></div>}
     </>
   )}
 </div>;
}
export function LiveApplication({id}:{id:string}){
  const [app,setApp]=useState<BuilderApplicationDto|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[confirmWithdraw,setConfirmWithdraw]=useState(false);
  useEffect(()=>{apiClient('/applications/'+id).then(r=>setApp(r.data)).catch(e=>setError(e.message));},[id]);
  async function withdraw(){
    setBusy(true);setError('');
    try{
      const r=await apiClient('/applications/'+id+'/withdraw',{method:'POST'});
      if(r?.data)setApp(r.data);
      else setApp(a=>a?{...a,withdrawnAt:new Date().toISOString()}:a);
      setConfirmWithdraw(false);
    }catch(e){setError(e instanceof Error?e.message:'Could not withdraw.');}finally{setBusy(false);}
  }
  const stages = [
    { key: "APPLIED", label: "Applied" },
    { key: "UNDER_REVIEW", label: "Under Review" },
    { key: "SHORTLISTED", label: "Shortlisted" },
    { key: "INTERVIEW", label: "Interview" },
    { key: "HIRED", label: "Hired" },
  ];
  const mappedStage = app ? app.stage : '';
  const currentIndex = stages.findIndex(s => s.key === mappedStage);
  return (
    <div className="live-workspace">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Link href="/user/applications" className="btn btn-secondary btn-sm">← All applications</Link>
        {app && <StatusBadge value={app.withdrawnAt ? 'WITHDRAWN' : mappedStage} />}
      </div>
      {error && <p role="alert" className="notice notice-danger">{error}</p>}
      {app ? (
        <>
          <Banner title={app.opportunity.title} text={app.opportunity.company.displayName} />

          {/* Canonical 5-Stage Stepper Tracker (B9) */}
          <div className="application-stepper-container">
            {app.withdrawnAt ? (
              <div style={{ padding: '8px 4px', color: '#64748b', fontSize: 14 }}>
                <strong>Application Withdrawn</strong> on {new Date(app.withdrawnAt).toLocaleDateString()}. This application is no longer active.
              </div>
            ) : app.stage === 'REJECTED' ? (
              <div style={{ padding: '8px 4px', color: '#dc2626', fontSize: 14 }}>
                <strong>Application Closed:</strong> The company has concluded review for this role.
              </div>
            ) : (
              <div className="application-stepper">
                <div
                  className="stepper-progress-line"
                  style={{
                    width: `${Math.max(0, Math.min(100, (currentIndex / (stages.length - 1)) * 100))}%`
                  }}
                />
                {stages.map((st, idx) => {
                  const isDone = currentIndex > idx;
                  const isActive = currentIndex === idx;
                  return (
                    <div
                      key={st.key}
                      className={`stepper-step ${isDone ? 'completed' : ''} ${isActive ? 'active' : ''}`}
                    >
                      <div className="stepper-circle">
                        {isDone ? '✓' : idx + 1}
                      </div>
                      <span className="stepper-label">{st.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <section className="live-card live-card-body">
            <h2>Submitted Work & Proofs ({app.proofs.length})</h2>
            <div style={{ display: 'grid', gap: 10 }}>
              {app.proofs.map(p => (
                <div key={p.proofId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#f8fafc', borderRadius: 8 }}>
                  <div>
                    <strong>{p.snapshotTitle}</strong>
                    <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>{p.snapshotSummary}</p>
                  </div>
                  {p.proofAvailable ? (
                    <a className="btn btn-secondary btn-sm" href={publicAppHref('/proofs/' + p.snapshotSlug)} target="_blank" rel="noreferrer">
                      View proof ↗
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
            {app.coverNote && (
              <div style={{ marginTop: 14 }}>
                <h3>Cover Note</h3>
                <p style={{ whiteSpace: 'pre-wrap', color: '#475569', fontSize: 14 }}>{app.coverNote}</p>
              </div>
            )}
          </section>

          <section className="live-card live-card-body">
            <h2>Interview Schedule</h2>
            {app.interviews?.length ? (
              <div style={{ display: 'grid', gap: 10 }}>
                {app.interviews.map(i => (
                  <div key={i.id} style={{ padding: '12px 16px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8 }}>
                    <strong>{formatEnumLabel(i.type)} Interview</strong> · {new Date(i.scheduledAt).toLocaleString()} ({i.durationMinutes} mins)
                    {i.location && <p style={{ margin: '4px 0 0', fontSize: 13, color: '#166534' }}>Location: {i.location}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: '#64748b', margin: 0 }}>No interviews scheduled at this time.</p>
            )}
          </section>

          <section className="live-card live-card-body">
            <h2>Application History</h2>
            <div style={{ display: 'grid', gap: 8 }}>
              {app.stageEvents.map(e => (
                <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
                  <span>Stage changed to <strong>{formatEnumLabel(e.toStage)}</strong></span>
                  <span style={{ color: '#64748b' }}>{new Date(e.createdAt).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Withdrawal flow with confirmation prompt */}
          {!app.withdrawnAt && !['HIRED', 'REJECTED'].includes(app.stage) && (
            <div style={{ marginTop: 8 }}>
              {confirmWithdraw ? (
                <div className="withdrawal-prompt">
                  <strong>Are you sure you want to withdraw this application?</strong>
                  <p style={{ margin: 0, fontSize: 13, color: '#7f1d1d' }}>
                    Withdrawing will notify {app.opportunity.company.displayName} that you are no longer considering this role. This action cannot be reversed.
                  </p>
                  <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                    <button className="btn" style={{ background: '#dc2626', borderColor: '#dc2626' }} disabled={busy} onClick={withdraw}>
                      {busy ? 'Withdrawing…' : 'Yes, withdraw application'}
                    </button>
                    <button className="btn btn-secondary" disabled={busy} onClick={() => setConfirmWithdraw(false)}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button className="btn btn-secondary" onClick={() => setConfirmWithdraw(true)}>
                  Withdraw application
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        !error && <DetailSkeleton label="Loading application details"/>
      )}
    </div>
  );
}
export function LiveBookmarks(){const [pendingProof,setPendingProof]=useState<string|null>(null);useEffect(()=>{const id=new URLSearchParams(window.location.search).get('saveProof');if(id&&/^[0-9a-f-]{36}$/i.test(id))setPendingProof(id);},[]);async function savePending(){if(!pendingProof)return;try{await apiClient('/bookmarks/proof/'+pendingProof,{method:'PUT'});setPendingProof(null);window.history.replaceState(null,'','/user/bookmarks');result.reload();}catch(e){setError(e instanceof Error?e.message:'Could not save proof.');}}const [type,setType]=useState<BookmarkItem['type']>('proof'),[q,setQ]=useState(''),search=useDebounced(q),[error,setError]=useState('');const result=useCollection<BookmarkItem>('/bookmarks?type='+type+'&limit=12'+(search?'&q='+encodeURIComponent(search):''));async function remove(item:BookmarkItem){try{await apiClient('/bookmarks/'+item.type+'/'+item.id,{method:'DELETE'});result.reload();}catch(e){setError(e instanceof Error?e.message:'Could not remove bookmark.');}}return <div className="live-workspace"><Banner title="Keep good work close." text="Your saved projects, opportunities and challenges, ready when you need them."/>{pendingProof&&<div className="live-card live-card-body"><h2>Save the proof you just viewed?</h2><div className="actions"><button className="btn btn-primary" onClick={savePending}>Save this proof</button><button className="btn btn-secondary" onClick={()=>setPendingProof(null)}>Cancel</button></div></div>}<div className="live-toolbar"><div className="live-tabs">{(['proof','opportunity','challenge'] as const).map(t=><button aria-pressed={type===t} onClick={()=>setType(t)} key={t}>{t==='proof'?'Saved proofs':t==='opportunity'?'Opportunities':'Challenges'}</button>)}</div><input className="input" aria-label="Search bookmarks" value={q} onChange={e=>setQ(e.target.value)} placeholder="Search saved work…"/></div>{error&&<p role="alert">{error}</p>}<State loading={result.loading} error={result.error} empty={!result.items.length} onRetry={result.reload}/><div className="live-grid">{!result.loading&&result.items.map(s=><article className="live-card" key={s.type+s.id}>{s.imageUrl&&<img className={s.type==='proof'?'live-bookmark-cover':'live-bookmark-logo'} src={s.imageUrl} alt={s.title}/>}<div className="live-card-body"><div className="live-row"><small>{s.author}</small><button className="live-icon" aria-label={'Remove '+s.title} onClick={()=>remove(s)}><Bookmark fill="currentColor" size={20}/></button></div><h2>{s.title}</h2><p>{s.description}</p><div className="tag-row">{s.skills.slice(0,3).map(s=><span className="tag" key={s}>{s}</span>)}</div><Link className="btn btn-secondary" href={s.type==='proof'?publicAppHref(s.href):'/user'+s.href}>View {s.type} →</Link></div></article>)}</div><More collection={result}/></div>;}
export function LiveNotifications(){const [actionError,setActionError]=useState('');const result=useCollection<{id:string;title:string;href:string;readAt:string|null;createdAt:string}>('/notifications?limit=20');async function read(id:string){try{await apiClient('/notifications/'+id+'/read',{method:'POST'});result.reload();}catch(e){setActionError(e instanceof Error?e.message:'Could not mark notification read.');}}async function readAll(){try{await apiClient('/notifications/read-all',{method:'POST'});result.reload();}catch(e){setActionError(e instanceof Error?e.message:'Could not mark notifications read.');}}const hasUnread=result.items.some(n=>!n.readAt);return <div className="live-workspace"><Banner title="Your latest updates." text="Application activity and hiring conversations in one place." action={hasUnread?<button type="button" className="btn btn-secondary" onClick={readAll}>Mark all as read</button>:undefined}/>{actionError&&<p role="alert">{actionError}</p>}<State loading={result.loading} error={result.error} empty={!result.items.length} onRetry={result.reload}/><div className="live-list">{result.items.map(n=><article className="live-card live-application" key={n.id}><Bell size={24}/><div><h2><Link href={n.href}>{n.title}</Link></h2><p>{new Date(n.createdAt).toLocaleString()}</p></div>{!n.readAt&&<button className="btn btn-secondary" onClick={()=>read(n.id)}>Mark read</button>}</article>)}</div><More collection={result}/></div>;}
