/** Pure decisions behind the company home page, kept out of the component so they can be tested. */
export type Change = { thisMonth: number; lastMonth: number };
export type Shortcut = { key: string; label: string; href: string; tone: "blue" | "amber" | "green" | "red" | "violet" | "cyan" };

export function changeText(c: Change): string {
  const diff = c.thisMonth - c.lastMonth;
  const versus = diff === 0 ? "same as last month" : (diff > 0 ? "+" : "−") + Math.abs(diff) + " vs last month";
  return c.thisMonth + " this month · " + versus;
}

/** Same gates as the nav: posting and messaging need recruiting rights. Challenges are started from their own page. */
export function companyShortcuts(caps: { savedTalent?: boolean; messages?: boolean }, recruit: boolean): Shortcut[] {
  const list: (Shortcut | false)[] = [
    recruit && { key: "job", label: "Post a job", href: "/company/opportunities/new", tone: "blue" },
    { key: "talent", label: "Find talent", href: "/company/talent", tone: "violet" },
    { key: "applications", label: "Applications", href: "/company/applications", tone: "green" },
    !!caps.savedTalent && { key: "saved", label: "Saved talent", href: "/company/saved-talent", tone: "cyan" },
    recruit && !!caps.messages && { key: "messages", label: "Messages", href: "/company/messages", tone: "amber" },
    { key: "profile", label: "Company profile", href: "/company/profile", tone: "red" },
  ];
  return list.filter((s): s is Shortcut => Boolean(s));
}
