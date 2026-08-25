import Link from "next/link";
import { SearchX } from "lucide-react";

export default function NotFound() {
  return <main id="main-content" className="container page-section"><div className="card empty"><div><SearchX size={42}/><h1>We could not find that page</h1><p className="subtle">The record or route may have moved.</p><Link className="btn" href="/">Return home</Link></div></div></main>;
}
