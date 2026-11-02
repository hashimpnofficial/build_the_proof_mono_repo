"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, MessageSquare, Search, Send } from "@/lib/icons";
import { apiClient } from "@/lib/api/client";

type Message={id:string;senderId:string;text:string;clientMessageId:string;createdAt:string};
type Conversation={id:string;builderId:string;unread:number;builder:{displayName:string;builderProfile:{headline:string|null;username:string}|null};company:{displayName:string};messages:Message[]};
export function ConversationWorkspace({companyId,userId,builderId}:{companyId?:string;userId:string;profileBase?:string;builderId?:string}){
  const params=useSearchParams(),router=useRouter(),[selected,setSelected]=useState(params.get("conversation")??""),[query,setQuery]=useState(""),[source,setSource]=useState("all");
  const [conversations,setConversations]=useState<Conversation[]>([]),[listCursor,setListCursor]=useState<string|null>(null),[messages,setMessages]=useState<Message[]>([]),[messageCursor,setMessageCursor]=useState<string|null>(null),[error,setError]=useState(""),[text,setText]=useState(""),[sending,setSending]=useState(false),[loading,setLoading]=useState(true),[pending,setPending]=useState<{id:string;text:string}|null>(null);
  const scroller=useRef<HTMLDivElement>(null),selectedRef=useRef(selected);
  selectedRef.current=selected;
  useEffect(()=>{const id=params.get("conversation");if(id)setSelected(id);},[params]);
  useEffect(()=>{if(!companyId||!builderId)return;let cancelled=false;apiClient("/companies/"+companyId+"/conversations",{method:"POST",body:JSON.stringify({builderId})}).then(r=>{if(!cancelled){const id=r.data.id;setSelected(id);router.replace("?conversation="+id,{scroll:false});}}).catch(e=>{if(!cancelled)setError(e instanceof Error?e.message:"Could not start this conversation.");});return()=>{cancelled=true;};},[companyId,builderId,router]);
  const listUrl="/conversations?limit=20"+(companyId?"&companyId="+companyId:"")+"&q="+encodeURIComponent(query)+"&source="+source;
  useEffect(()=>{
    let cancelled=false;
    async function poll(){if(document.hidden)return;try{const r=await apiClient(listUrl);if(!cancelled){setConversations(r.data);setListCursor(r.meta.nextCursor);setError("");}}catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Could not load conversations.");}finally{if(!cancelled)setLoading(false);}}
    setLoading(true);const debounce=setTimeout(poll,200),timer=setInterval(poll,30000);
    return()=>{cancelled=true;clearTimeout(debounce);clearInterval(timer);};
  },[listUrl]);
  useEffect(()=>{
    if(!selected){setMessages([]);return;}
    let cancelled=false,initialized=false;setMessages([]);setMessageCursor(null);setPending(null);setText("");setError("");
    async function poll(){
      if(document.hidden)return;
      try{
        const r=await apiClient("/conversations/"+selected+"/messages?limit=50");
        if(cancelled)return;
        const rows=(r.data as Message[]).reverse();
        const el=scroller.current,nearBottom=!el||el.scrollHeight-el.scrollTop-el.clientHeight<100;
        setMessages(old=>[...new Map([...old,...rows].map(m=>[m.id,m])).values()].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id)));
        if(!initialized){setMessageCursor(r.meta.nextCursor);initialized=true;}
        if(rows.length){await apiClient("/conversations/"+selected+"/read",{method:"POST",body:JSON.stringify({messageId:rows.at(-1)!.id})});if(!cancelled)setConversations(old=>old.map(c=>c.id===selected?{...c,unread:0}:c));}
        if(nearBottom)requestAnimationFrame(()=>{if(el)el.scrollTop=el.scrollHeight;});
      }catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Could not load messages.");}
    }
    void poll();const timer=setInterval(poll,10000);return()=>{cancelled=true;clearInterval(timer);};
  },[selected]);
  function choose(id:string){setSelected(id);router.replace("?conversation="+id,{scroll:false});}
  async function send(retry=false){
    const draft=retry&&pending?pending:{id:crypto.randomUUID(),text:text.trim()};
    if(!draft.text)return;setSending(true);setError("");setPending(draft);
    const target=selectedRef.current;
    try{
      const r=await apiClient("/conversations/"+target+"/messages",{method:"POST",body:JSON.stringify({text:draft.text,clientMessageId:draft.id})});
      if(selectedRef.current!==target)return;
      setMessages(old=>old.some(m=>m.id===r.data.id)?old:[...old,r.data]);setPending(null);setText("");
      requestAnimationFrame(()=>{if(scroller.current)scroller.current.scrollTop=scroller.current.scrollHeight;});
    }catch(e){if(selectedRef.current===target)setError(e instanceof Error?e.message:"Message could not be sent. Your text is saved below.");}
    finally{setSending(false);}
  }
  const active=conversations.find(c=>c.id===selected),name=active?(companyId?active.builder.displayName:active.company.displayName):"Hiring conversation";
  return <div className={"workspace-chat"+(selected?" thread-open":"")}><aside className="chat-list"><div className="chat-list-heading"><h2>Conversations</h2>{companyId&&<div className="chat-tabs">{["all","applicants","saved"].map(s=><button type="button" aria-pressed={source===s} className={source===s?"active":""} key={s} onClick={()=>setSource(s)}>{s[0].toUpperCase()+s.slice(1)}</button>)}</div>}<div className="chat-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} aria-label="Search conversations" placeholder="Search conversations…"/></div></div><div className="chat-conversations">{loading?<p className="chat-hint">Loading conversations…</p>:conversations.length?conversations.map(c=><button type="button" key={c.id} className={"chat-conversation"+(selected===c.id?" active":"")} onClick={()=>choose(c.id)}><span className="chat-avatar">{(companyId?c.builder.displayName:c.company.displayName).split(" ").map(s=>s[0]).slice(0,2).join("")}</span><span><strong>{companyId?c.builder.displayName:c.company.displayName}</strong><small>{companyId?c.builder.builderProfile?.headline:"Hiring team"}</small><p>{c.messages[0]?.text??"Start a conversation"}</p></span>{c.unread>0&&<b>{c.unread}</b>}</button>):<div className="chat-empty"><MessageSquare size={30}/><strong>No conversations yet</strong><p>{companyId?"Start a conversation from a candidate’s talent card.":"Hiring conversations will appear here when a company contacts you."}</p></div>}{listCursor&&<button type="button" className="chat-more" onClick={async()=>{try{const r=await apiClient(listUrl+"&cursor="+listCursor);setConversations(old=>[...old,...r.data]);setListCursor(r.meta.nextCursor);}catch(e){setError(e instanceof Error?e.message:"Could not load conversations.");}}}>Load more conversations</button>}</div></aside><section className="chat-thread" aria-label="Message thread">{selected?<><header className="chat-thread-heading"><button type="button" className="chat-back" aria-label="Back to conversations" onClick={()=>setSelected("")}><ArrowLeft size={21}/></button><span className="chat-avatar">{name.slice(0,2)}</span><div><strong>{name}</strong><small>{companyId?active?.builder.builderProfile?.headline:"Company hiring team"}</small></div>{companyId&&active?.builder.builderProfile?.username&&<a href={"/company/talent?q="+encodeURIComponent(active.builder.displayName)} target="_blank" rel="noreferrer">View profile ↗</a>}</header><div className="chat-messages" ref={scroller} aria-live="polite">{messageCursor&&<button type="button" className="chat-more" onClick={async()=>{try{const el=scroller.current,oldHeight=el?.scrollHeight??0;const r=await apiClient("/conversations/"+selected+"/messages?limit=50&cursor="+messageCursor);setMessages(old=>[...(r.data as Message[]).reverse(),...old]);setMessageCursor(r.meta.nextCursor);requestAnimationFrame(()=>{if(el)el.scrollTop=el.scrollHeight-oldHeight;});}catch(e){setError(e instanceof Error?e.message:"Could not load earlier messages.");}}}>Load earlier messages</button>}{messages.length?messages.map(m=><article key={m.id} className={"chat-message"+(m.senderId===userId?" mine":"")}><p>{m.text}</p><time dateTime={m.createdAt}>{new Date(m.createdAt).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</time></article>):<div className="chat-empty"><MessageSquare size={36}/><strong>Start the conversation</strong><p>Introduce your company and the opportunity.</p></div>}</div>{error&&<div className="chat-error" role="alert">{error}{pending&&!sending&&<button type="button" onClick={()=>send(true)}>Retry message</button>}</div>}<form className="chat-composer" onSubmit={e=>{e.preventDefault();void send();}}><textarea aria-label="Message" placeholder="Type a message…" value={text} maxLength={5000} rows={2} onChange={e=>{setText(e.target.value);setPending(null);}} disabled={sending}/><button type="submit" aria-label="Send message" disabled={sending||!text.trim()}><Send size={22}/></button></form></>:<div className="chat-empty"><MessageSquare size={42}/><h2>Your hiring conversations</h2><p>Select a conversation to read and reply.</p>{error&&<p role="alert">{error}</p>}</div>}</section></div>;
}
