"use client";
import { useWorkspace, canRecruit } from "@/lib/workspace";
import { publicAppHref } from "@/lib/role-apps";
import { ConversationWorkspace } from "./conversation-workspace";
import { Empty } from "./ui";
export function MessagesWorkspace(){const {data,auth}=useWorkspace();if(!canRecruit(data.company!))return <Empty title="Recruiter access required" description="Hiring conversations are available to Recruiters, Admins, and Owners."/>;return <div className="page-stack"><div className="page-header"><div><h1>Messages</h1><p className="subtle">Connect with candidates and keep your hiring conversations moving.</p></div></div><ConversationWorkspace key={data.company!.id} companyId={data.company!.id} userId={auth.profile!.id} profileBase={publicAppHref().replace(/\/$/,"")}/></div>;}
