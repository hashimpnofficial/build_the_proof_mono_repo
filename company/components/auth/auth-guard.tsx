import Link from "next/link";
import { EmptyState } from "@/components/common";
import { publicAppHref } from "@/lib/role-apps";

export function WrongWorkspace({ role, expected }: { role: string; expected: string }) {
  return <EmptyState
    title="Wrong workspace"
    description={`This account is a "${role}" account, not "${expected}". Sign out and use the right account for this workspace.`}
    action={<Link className="btn" href={publicAppHref("/login")}>Switch workspace</Link>}
  />;
}
