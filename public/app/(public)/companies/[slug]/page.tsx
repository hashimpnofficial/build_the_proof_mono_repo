import { CompanyCareer } from "@/components/public/company-career";
export default async function Page({params}:{params:Promise<{slug:string}>}){const {slug}=await params;return <CompanyCareer slug={slug}/>;}
