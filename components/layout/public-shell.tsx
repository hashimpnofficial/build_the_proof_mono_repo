"use client";
import Link from "next/link";
import { useState } from "react";
import { Menu, ShieldCheck, X } from "lucide-react";

const links = [
  ["How it works", "/how-it-works"], ["Proofs", "/proofs"], ["For companies", "/companies"]
];

export function PublicHeader() {
  const [open,setOpen] = useState(false);
  return <header className="public-header"><div className="container public-nav"><Link className="brand" href="/"><span className="brand-mark"><ShieldCheck size={20}/></span>Build The Proof</Link><nav className={`nav-links ${open?"open":""}`} aria-label="Main navigation">{links.map(([label,href])=><Link onClick={()=>setOpen(false)} className="nav-link" href={href} key={href}>{label}</Link>)}</nav><div className="actions"><Link className="btn btn-secondary btn-sm" href="/login">Sign in</Link><Link className="btn btn-sm" href="/signup">Get started</Link><button className="mobile-toggle" aria-label="Toggle navigation" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?<X size={20}/>:<Menu size={20}/>}</button></div></div></header>;
}

export function PublicFooter() {
  return <footer className="public-footer"><div className="container"><div className="footer-grid"><div><Link className="brand" href="/"><span className="brand-mark"><ShieldCheck size={20}/></span>Build The Proof</Link><p style={{color:"#b9cac4",maxWidth:330,lineHeight:1.6}}>The evidence layer for skills. Publish verified real-world work that people can inspect and trust.</p></div><div><strong>Discover</strong><div className="footer-links" style={{marginTop:14}}><Link href="/proofs">Proof directory</Link><Link href="/companies">For companies</Link></div></div><div><strong>Get started</strong><div className="footer-links" style={{marginTop:14}}><Link href="/signup">Sign up</Link><Link href="/login">Sign in</Link></div></div><div><strong>Support</strong><div className="footer-links" style={{marginTop:14}}><Link href="/how-it-works">How it works</Link><Link href="/contact">Contact</Link></div></div></div><div className="footer-bottom"><span>© 2026 Build The Proof.</span><span>Privacy · Terms · Accessibility</span></div></div></footer>;
}
