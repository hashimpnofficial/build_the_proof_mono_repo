import { Bookmark, BriefcaseBusiness, FileCheck2, FileText, LayoutGrid } from "lucide-react";
import type { Audience, FrameCard } from "./auth-frame";

/* What the photo side of sign-in and sign-up says for each account type: things the product does, no companies, people or results. */
export const AUTH_SIDES = {
  builder: { photo: "/images/auth-builder.webp", line: "Turn your work", accent: "into proof.", cards: [
    { icon: <FileCheck2 size={19} />, title: "Publish proofs", tone: "blue" },
    { icon: <LayoutGrid size={19} />, title: "Build a portfolio", tone: "violet" },
    { icon: <BriefcaseBusiness size={19} />, title: "Apply to jobs", tone: "green" },
  ] },
  company: { photo: "/images/auth-company.webp", line: "Hire through", accent: "real proof.", cards: [
    { icon: <FileText size={19} />, title: "Review real work", tone: "blue" },
    { icon: <BriefcaseBusiness size={19} />, title: "Post a job", tone: "amber" },
    { icon: <Bookmark size={19} />, title: "Shortlist talent", tone: "violet" },
  ] },
} satisfies Record<Audience, { photo: string; line: string; accent: string; cards: FrameCard[] }>;
