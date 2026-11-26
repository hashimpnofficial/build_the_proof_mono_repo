import { IGNORED_LANGUAGES, LANGUAGE_LABEL, TECH_BY_PACKAGE } from './tech-map.js';

/**
 * Pure, rule-based mapping from what GitHub knows about a repository to proof form fields.
 * Nothing here guesses: a field is only filled when the repository states it. Everything else is
 * reported in `missing` so the builder is asked for it in the proof form.
 */
export interface RepoFacts {
  name: string;
  fullName: string;
  description: string | null;
  htmlUrl: string;
  homepage: string | null;
  topics: string[];
  createdAt: string;
  pushedAt: string;
  languages: Record<string, number>;
  readme: string | null;
  manifests: { path: string; content: string }[];
  contributors: { login: string; contributions: number }[] | null;
  /** The signed-in GitHub login, to work out the builder's share of commits. */
  viewerLogin: string;
}

export type MissingFieldId = 'title' | 'summary' | 'contribution' | 'category' | 'skills' | 'story' | 'outcomes' | 'challenge' | 'approach' | 'solution' | 'roleTitle' | 'clientType';
export interface MissingField { field: MissingFieldId; label: string; required: boolean }

export interface ProofDraft {
  title: string;
  summary: string;
  description: string;
  proofType: 'CODE_REPOSITORY';
  roleTitle: string;
  contribution: string;
  challenge: string;
  approach: string;
  solution: string;
  keyOutcomes: string;
  durationText: string;
  timelineStart: string | null;
  timelineEnd: string | null;
  tools: string[];
  links: { url: string; label: string }[];
  skillCategoryId: string | null;
  skillIds: string[];
}

// ---------- text helpers ----------

export function humanizeRepoName(name: string): string {
  const words = name.replace(/[-_.]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim().split(/\s+/).filter(Boolean);
  return words.map(w => (w === w.toUpperCase() && w.length <= 4 ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
}

export function truncate(text: string, max: number): string {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.\-–]+$/, '') + '…';
}

/** Markdown → plain text paragraphs: drops badges, images, HTML, code fences, tables and link syntax. */
export function stripMarkdown(md: string): string {
  return md
    .replace(/\r\n/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/~~~[\s\S]*?~~~/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s*\|.*\|\s*$/gm, '')
    .replace(/^\s*[-*_]{3,}\s*$/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '• ')
    .replace(/^\s*\d+\.\s+/gm, '• ')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface ReadmeParts { h1: string | null; intro: string; sections: { heading: string; body: string }[] }

export function splitReadme(markdown: string | null): ReadmeParts {
  if (!markdown) return { h1: null, intro: '', sections: [] };
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  let h1: string | null = null;
  const introLines: string[] = [];
  const sections: { heading: string; lines: string[] }[] = [];
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) { inFence = !inFence; (sections.at(-1)?.lines ?? introLines).push(line); continue; }
    const heading = !inFence ? /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line) : null;
    if (heading) {
      const level = heading[1]!.length;
      const text = stripMarkdown(heading[2]!).replace(/[:：]\s*$/, '').trim();
      if (level === 1 && h1 === null && sections.length === 0) { h1 = text || null; continue; }
      sections.push({ heading: text, lines: [] });
      continue;
    }
    (sections.at(-1)?.lines ?? introLines).push(line);
  }
  return {
    h1,
    intro: stripMarkdown(introLines.join('\n')),
    sections: sections.map(s => ({ heading: s.heading, body: stripMarkdown(s.lines.join('\n')) })).filter(s => s.heading),
  };
}

const SECTION_KEYWORDS = {
  challenge: /\b(problem|motivation|why|background|challenge|goal|purpose|the issue|pain point)/i,
  approach: /\b(how (it )?works|architecture|approach|design|implementation|tech(nical)? (stack|details)|under the hood|built with|methodology)/i,
  solution: /\b(solution|overview|about|what (is|it does)|introduction|description|summary)\b/i,
  outcomes: /\b(features|results|outcomes?|highlights|impact|achievements?|key (features|results)|performance|benchmarks?)/i,
} as const;

function pickSection(sections: ReadmeParts['sections'], kind: keyof typeof SECTION_KEYWORDS, used: Set<string>): string {
  const found = sections.find(s => !used.has(s.heading) && s.body.length >= 20 && SECTION_KEYWORDS[kind].test(s.heading));
  if (!found) return '';
  used.add(found.heading);
  return found.body;
}

function firstParagraph(text: string): string {
  return text.split(/\n{2,}/).map(p => p.trim()).find(p => p.length >= 20 && !p.startsWith('•')) ?? '';
}

// ---------- manifests → tools ----------

function addTech(into: Set<string>, key: string) {
  const name = TECH_BY_PACKAGE[key.toLowerCase().trim()];
  if (name) into.add(name);
}

export function toolsFromManifest(path: string, content: string): string[] {
  const found = new Set<string>();
  const file = path.split('/').pop() ?? path;
  try {
    if (file === 'package.json') {
      const json = JSON.parse(content) as Record<string, Record<string, string> | undefined>;
      for (const group of ['dependencies', 'devDependencies', 'peerDependencies']) for (const dep of Object.keys(json[group] ?? {})) addTech(found, dep);
    } else if (file === 'composer.json') {
      const json = JSON.parse(content) as Record<string, Record<string, string> | undefined>;
      for (const dep of Object.keys({ ...json.require, ...json['require-dev'] })) addTech(found, dep);
    } else if (file === 'requirements.txt') {
      for (const line of content.split('\n')) {
        if (line.trim().startsWith('#')) continue;
        const m = /^\s*([A-Za-z0-9_.-]+)/.exec(line);
        if (m) addTech(found, m[1]!);
      }
    } else if (file === 'pyproject.toml') {
      for (const m of content.matchAll(/^\s*"?([A-Za-z0-9_.-]+)"?\s*(?:=|\[)/gm)) addTech(found, m[1]!);
      for (const m of content.matchAll(/"([A-Za-z0-9_.-]+)\s*(?:[<>=~!][^"]*)?"/g)) addTech(found, m[1]!);
    } else if (file === 'go.mod') {
      for (const m of content.matchAll(/^\s*(?:require\s+)?([a-z0-9.-]+\.[a-z]+\/\S+)\s+v/gm)) {
        const mod = m[1]!;
        addTech(found, mod);
        addTech(found, mod.split('/').slice(0, 3).join('/'));
      }
    } else if (file === 'Cargo.toml') {
      for (const m of content.matchAll(/^\s*([A-Za-z0-9_-]+)\s*=/gm)) addTech(found, m[1]!);
    } else if (file === 'Gemfile') {
      for (const m of content.matchAll(/^\s*gem\s+['"]([^'"]+)['"]/gm)) addTech(found, m[1]!);
    } else if (file === 'pom.xml' || file === 'build.gradle') {
      for (const m of content.matchAll(/(spring-boot-starter(?:-web)?|hibernate|junit)/gi)) addTech(found, m[1]!);
    } else if (file === 'Dockerfile' || file === 'docker-compose.yml') {
      found.add('Docker');
    }
  } catch { /* a malformed manifest simply contributes nothing */ }
  return [...found];
}

export function toolsFromFacts(facts: Pick<RepoFacts, 'languages' | 'topics' | 'manifests'>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (name: string) => {
    const key = name.toLowerCase();
    if (!seen.has(key) && name.length <= 100) { seen.add(key); out.push(name); }
  };
  const byBytes = Object.entries(facts.languages).filter(([l]) => !IGNORED_LANGUAGES.has(l)).sort((a, b) => b[1] - a[1]);
  const total = byBytes.reduce((sum, [, n]) => sum + n, 0) || 1;
  // Languages that make up at least 3% of the code; the rest is incidental.
  for (const [language, bytes] of byBytes) if (bytes / total >= 0.03) push(LANGUAGE_LABEL[language] ?? language);
  for (const manifest of facts.manifests) for (const tech of toolsFromManifest(manifest.path, manifest.content)) push(tech);
  for (const topic of facts.topics) { const mapped = TECH_BY_PACKAGE[topic.toLowerCase()]; if (mapped) push(mapped); }
  return out.slice(0, 20);
}

// ---------- duration and contribution ----------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthYear = (d: Date) => `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;

export function durationText(createdAt: string, pushedAt: string): string {
  const start = new Date(createdAt), end = new Date(pushedAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  const months = Math.max(0, (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth());
  const span = months < 1 ? 'under a month' : months === 1 ? '1 month' : months < 24 ? `${months} months` : `${Math.round(months / 12)} years`;
  const range = monthYear(start) === monthYear(end) ? monthYear(start) : `${monthYear(start)} – ${monthYear(end)}`;
  return `${range} · ${span}`;
}

export function contributionText(contributors: RepoFacts['contributors'], viewerLogin: string): string {
  if (!contributors?.length) return '';
  const total = contributors.reduce((sum, c) => sum + c.contributions, 0);
  const mine = contributors.find(c => c.login.toLowerCase() === viewerLogin.toLowerCase());
  if (!mine || total === 0) return '';
  if (contributors.length === 1) return `Sole developer: ${mine.contributions} commits.`;
  return `Contributed ${mine.contributions} of ${total} commits (${Math.round((mine.contributions / total) * 100)}%) across ${contributors.length} contributors.`;
}

// ---------- skills ----------

export interface SkillRow { id: string; name: string; slug: string; categoryId: string }
const normalize = (s: string) => s.toLowerCase().replace(/\.js$/, '').replace(/[^a-z0-9+#]/g, '');
const SKILL_ALIASES: Record<string, string> = { js: 'javascript', ts: 'typescript', py: 'python', cpp: 'c++', csharp: 'c#', node: 'nodejs', postgres: 'postgresql' };

/** Matches tool/topic names against the skill catalogue; the category is the one most matched skills share. */
export function matchSkills(names: string[], skills: SkillRow[], max = 10): { skillIds: string[]; categoryId: string | null } {
  const lookup = new Map<string, SkillRow>();
  for (const skill of skills) { lookup.set(normalize(skill.name), skill); lookup.set(normalize(skill.slug), skill); }
  const matched = new Map<string, SkillRow>();
  for (const name of names) {
    const key = normalize(name);
    const hit = lookup.get(key) ?? lookup.get(SKILL_ALIASES[key] ?? '');
    if (hit) matched.set(hit.id, hit);
    if (matched.size >= max) break;
  }
  const counts = new Map<string, number>();
  for (const skill of matched.values()) counts.set(skill.categoryId, (counts.get(skill.categoryId) ?? 0) + 1);
  const categoryId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { skillIds: [...matched.keys()], categoryId };
}

// ---------- the draft ----------

export function buildDraft(facts: RepoFacts, skills: { skillIds: string[]; categoryId: string | null }): { draft: ProofDraft; missing: MissingField[] } {
  const readme = splitReadme(facts.readme);
  const used = new Set<string>();
  const title = truncate(readme.h1 && readme.h1.length >= 3 && !/^readme/i.test(readme.h1) ? readme.h1 : humanizeRepoName(facts.name), 100);
  const summary = truncate(facts.description?.trim() || firstParagraph(readme.intro), 200);

  const challenge = truncate(pickSection(readme.sections, 'challenge', used), 2000);
  const approach = truncate(pickSection(readme.sections, 'approach', used), 2000);
  const solution = truncate(pickSection(readme.sections, 'solution', used), 2000);
  const keyOutcomes = truncate(pickSection(readme.sections, 'outcomes', used), 2000);

  const body = [readme.intro, ...readme.sections.slice(0, 6).map(s => `${s.heading}\n${s.body}`)].filter(Boolean);
  const description = truncate(body.join('\n\n'), 5000);

  const links = [{ url: facts.htmlUrl, label: 'GitHub repository' }];
  if (facts.homepage && /^https:\/\//i.test(facts.homepage)) links.push({ url: facts.homepage, label: 'Live demo' });

  const contribution = contributionText(facts.contributors, facts.viewerLogin);
  const start = new Date(facts.createdAt), end = new Date(facts.pushedAt);
  const draft: ProofDraft = {
    title, summary, description, proofType: 'CODE_REPOSITORY',
    roleTitle: contribution.startsWith('Sole developer') ? 'Developer' : '',
    contribution, challenge, approach, solution, keyOutcomes,
    durationText: durationText(facts.createdAt, facts.pushedAt),
    timelineStart: Number.isNaN(start.getTime()) ? null : start.toISOString(),
    timelineEnd: Number.isNaN(end.getTime()) ? null : end.toISOString(),
    tools: toolsFromFacts(facts), links,
    skillCategoryId: skills.categoryId, skillIds: skills.skillIds,
  };

  const missing: MissingField[] = [];
  if (draft.title.length < 5) missing.push({ field: 'title', label: 'A title (at least 5 characters)', required: true });
  if (draft.summary.length < 10) missing.push({ field: 'summary', label: 'A one-line summary', required: true });
  if (draft.description.length < 50) missing.push({ field: 'story', label: 'A description (at least 50 characters); this repository has little or no README', required: true });
  if (draft.contribution.length < 10) missing.push({ field: 'contribution', label: 'Your contribution: what you personally built or decided', required: true });
  if (!draft.keyOutcomes) missing.push({ field: 'outcomes', label: 'Key outcomes: results, numbers or impact', required: true });
  if (!draft.skillCategoryId) missing.push({ field: 'category', label: 'A skill category', required: true });
  if (draft.skillIds.length === 0) missing.push({ field: 'skills', label: 'At least one skill', required: true });
  if (!draft.challenge) missing.push({ field: 'challenge', label: 'The challenge: the problem this project addressed', required: false });
  if (!draft.approach) missing.push({ field: 'approach', label: 'Your approach: how you tackled it', required: false });
  if (!draft.solution) missing.push({ field: 'solution', label: 'The solution you built', required: false });
  if (!draft.roleTitle) missing.push({ field: 'roleTitle', label: 'Your role on the project', required: false });
  missing.push({ field: 'clientType', label: 'Who it was for (personal, client, employer…)', required: false });
  return { draft, missing };
}
