"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { DashboardSkeleton } from "@/components/common/skeleton";
import { X, FileText, ArrowRight, MoreVertical, type LucideIcon } from "@/lib/icons";

export function RibbonArt(){return <div className="ribbon-art" aria-hidden="true"><span className="ribbon mint"/><span className="ribbon blue"/><span className="ribbon yellow"/><span className="ribbon coral"/><div className="art-note">Real skills.<br/>Real people.<br/>Real impact.</div></div>;}
export function PageBanner({title,accent,description,children,large=false}:{title:string;accent?:string;description:string;children?:React.ReactNode;large?:boolean}){return <section className={"page-banner"+(large?" large":"")}><div className="banner-copy"><h1>{title} {accent&&<span>{accent}</span>}</h1><p>{description}</p>{children&&<div className="actions">{children}</div>}</div></section>;}
export function Feedback({message,error=false}:{message:string;error?:boolean}){return message?<div className={"feedback "+(error?"error":"success")} role={error?"alert":"status"}>{message}</div>:null;}
export function Panel({title,description,action,children}:{title:string;description?:string;action?:React.ReactNode;children:React.ReactNode}){return <section className="card card-pad"><div className="panel-head"><div><h2>{title}</h2>{description&&<p className="subtle">{description}</p>}</div>{action}</div>{children}</section>;}
export function Empty({title,description,action}:{title:string;description:string;action?:React.ReactNode}){return <div className="empty"><FileText size={34}/><h2>{title}</h2><p className="subtle">{description}</p>{action}</div>;}
export function Skeleton(){return <DashboardSkeleton/>;}
export function FormField({label,hint,children,required=false}:{label:string;hint?:string;children:React.ReactNode;required?:boolean}){const id=useId();return <div className="field"><span id={id} className="field-label">{label}{required&&<span className="required"> *</span>}</span><div aria-labelledby={id}>{children}</div>{hint&&<small>{hint}</small>}</div>;}
export function InputField({label,value,onChange,type="text",required=false,maxLength,min,max,hint,options,multiline=false,placeholder,disabled=false}:{label:string;value:string;onChange:(value:string)=>void;type?:string;required?:boolean;maxLength?:number;min?:string|number;max?:string|number;hint?:string;options?:Array<[string,string]>;multiline?:boolean;placeholder?:string;disabled?:boolean}){
  const id=useId();const props={id,value,required,disabled,maxLength,onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>)=>onChange(e.target.value),"aria-describedby":hint?id+"-hint":undefined};
  return <div className="field"><label htmlFor={id}>{label}{required&&<span className="required"> *</span>}</label>{options?<select {...props} className="input">{options.map(([v,text])=><option key={v} value={v}>{text}</option>)}</select>:multiline?<textarea {...props} className="textarea" placeholder={placeholder}/>:<input {...props} type={type} min={min} max={max} className="input" placeholder={placeholder}/>}<small id={id+"-hint"}>{hint}{maxLength&&multiline&&<span className="character-count">{value.length}/{maxLength.toLocaleString()}</span>}</small></div>;
}
export function Stepper({steps,step,onChange}:{steps:string[];step:number;onChange:(n:number)=>void}){return <nav className="stepper" aria-label="Form progress">{steps.map((label,i)=><button type="button" key={label} onClick={()=>onChange(i)} aria-current={step===i?"step":undefined} className={step===i?"active":step>i?"complete":""}><span>{i+1}</span><strong>{label}</strong></button>)}</nav>;}
export function ActionTile({icon:Icon,title,description,href,tone="blue"}:{icon:LucideIcon;title:string;description:string;href:string;tone?:string}){return <a href={href} className={"action-tile "+tone}><span className="icon-box"><Icon size={28}/></span><h3>{title}</h3><p>{description}</p><ArrowRight className="tile-arrow" size={24}/></a>;}
/** Opens a dialog over the page, and gives the focus back to what opened it. */
export function useModal(){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=ref.current;const previous=document.activeElement as HTMLElement;el?.showModal();return()=>{el?.close();requestAnimationFrame(()=>{const target=previous?.isConnected?previous:previous?.id?document.getElementById(previous.id):null;target?.focus();});};},[]);
  return ref;
}
export function Drawer({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}){
  const ref=useModal();
  return <dialog ref={ref} aria-label={title} className="workspace-drawer" onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="drawer-head"><h2>{title}</h2><button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={20}/></button></div><div className="drawer-content">{children}</div></dialog>;
}

/** A button that opens a small panel. It closes on Escape, on a click elsewhere and after a link or a button marked data-close. */
export function Pop({label,summary,title,className="",children}:{label?:string;summary:React.ReactNode;title?:string;className?:string;children:React.ReactNode}){
  const ref=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    const close=()=>{if(ref.current)ref.current.open=false;};
    const onPointer=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))close();};
    const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"&&ref.current?.open){close();ref.current.querySelector("summary")?.focus();}};
    document.addEventListener("pointerdown",onPointer);document.addEventListener("keydown",onKey);
    return()=>{document.removeEventListener("pointerdown",onPointer);document.removeEventListener("keydown",onKey);};
  },[]);
  return <details ref={ref} className={className}><summary aria-label={label} title={title}>{summary}</summary><div className="pop-panel" onClick={e=>{if((e.target as HTMLElement).closest("a,[data-close]")&&ref.current)ref.current.open=false;}}>{children}</div></details>;
}

export type MenuItem={label:string;href?:string;onClick?:()=>void};
/** The three-dot menu on a card or a row. Closes on Escape, on a click elsewhere and after a choice. */
export function ActionMenu({label,items,isBusy=false,isUp=false}:{label:string;items:MenuItem[];isBusy?:boolean;/** Opens above the button, for the last rows of a list. */isUp?:boolean}){
  const [open,setOpen]=useState(false),box=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null),id=useId();
  useEffect(()=>{
    if(!open)return;
    const away=(e:PointerEvent)=>{if(!box.current?.contains(e.target as Node))setOpen(false);};
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setOpen(false);button.current?.focus();}};
    document.addEventListener("pointerdown",away);document.addEventListener("keydown",key);
    return()=>{document.removeEventListener("pointerdown",away);document.removeEventListener("keydown",key);};
  },[open]);
  if(!items.length)return null;
  // The button takes the focus back first, so a dialog opened from here returns it to a button that still exists.
  return <div className="job-menu" ref={box}>
    <button type="button" id={id} ref={button} className="job-menu-button" aria-label={label} aria-expanded={open} disabled={isBusy} onClick={()=>setOpen(v=>!v)}><MoreVertical size={20} weight="bold"/></button>
    {open&&<div className={"job-menu-list"+(isUp?" up":"")}>{items.map(item=>item.href?<Link key={item.label} href={item.href}>{item.label}</Link>:<button type="button" key={item.label} onClick={()=>{button.current?.focus();setOpen(false);item.onClick?.();}}>{item.label}</button>)}</div>}
  </div>;
}
