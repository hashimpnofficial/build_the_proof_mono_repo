import { ProofDetailPage } from "@/components/public/public-pages";
export default async function Page({params}:{params:Promise<{slug:string}>}){ const {slug}=await params; return <ProofDetailPage slug={slug}/> }
