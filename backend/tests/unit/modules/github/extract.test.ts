import { describe, expect, it } from 'vitest';
import {
  buildDraft, contributionText, durationText, humanizeRepoName, matchSkills, splitReadme, stripMarkdown, toolsFromFacts, toolsFromManifest, truncate,
  type RepoFacts, type SkillRow,
} from '@/modules/github/extract.js';

const README = `<p align="center"><img src="logo.png"></p>

# Pocket Budget

[![build](https://img.shields.io/badge/build-passing-green)](https://ci.example.com)

A tiny budgeting app that **tracks** spending across *shared* wallets for flatmates.

## Why
Splitting rent and groceries in spreadsheets kept breaking, so people stopped tracking at all.

## How it works
The API stores every expense as an event and the app replays them to compute balances offline first.

## Features
- Shared wallets
- Offline sync
- Monthly reports

## Installation
\`\`\`bash
npm install
\`\`\`
`;

const facts = (over: Partial<RepoFacts> = {}): RepoFacts => ({
  name: 'pocket-budget', fullName: 'ada/pocket-budget', description: 'Budgeting for flatmates', htmlUrl: 'https://github.com/ada/pocket-budget',
  homepage: 'https://pocket.example.com', topics: ['react', 'budget'], createdAt: '2025-03-04T10:00:00Z', pushedAt: '2025-06-20T10:00:00Z',
  languages: { TypeScript: 80000, CSS: 15000, Makefile: 900, HTML: 100 }, readme: README,
  manifests: [{ path: 'package.json', content: JSON.stringify({ dependencies: { next: '15', react: '19', prisma: '5', 'left-pad': '1' }, devDependencies: { vitest: '2', typescript: '5' } }) }],
  contributors: [{ login: 'ada', contributions: 142 }], viewerLogin: 'Ada', ...over,
});

describe('text helpers', () => {
  it('humanizes repository names', () => {
    expect(humanizeRepoName('my-cool_app')).toBe('My Cool App');
    expect(humanizeRepoName('pocketBudget')).toBe('Pocket Budget');
    expect(humanizeRepoName('api.v2')).toBe('Api V2');
    expect(humanizeRepoName('cli-UI')).toBe('Cli UI');
  });
  it('truncates on a word boundary with an ellipsis and never exceeds the limit', () => {
    const out = truncate('word '.repeat(100), 50);
    expect(out.length).toBeLessThanOrEqual(50);
    expect(out.endsWith('…')).toBe(true);
    expect(truncate('short', 50)).toBe('short');
  });
  it('strips badges, images, html, code and link syntax', () => {
    const text = stripMarkdown('<p>hi</p>\n![x](a.png)\n[![b](c)](d)\nSee [docs](http://x) and `code` and **bold**.\n```\nrm -rf\n```\n| a | b |');
    expect(text).toBe('hi\n\nSee docs and code and bold.');
  });
});

describe('splitReadme', () => {
  it('finds the title, intro and sections, ignoring headings inside code fences', () => {
    const parts = splitReadme(README + '\n```\n# not a heading\n```\n');
    expect(parts.h1).toBe('Pocket Budget');
    expect(parts.intro).toContain('tiny budgeting app');
    expect(parts.sections.map(s => s.heading)).toEqual(['Why', 'How it works', 'Features', 'Installation']);
  });
  it('copes with no readme', () => {
    expect(splitReadme(null)).toEqual({ h1: null, intro: '', sections: [] });
  });
});

describe('tools', () => {
  it('maps package.json dependencies to display names and ignores unknown packages', () => {
    expect(toolsFromManifest('package.json', facts().manifests[0]!.content).sort()).toEqual(['Next.js', 'Prisma', 'React', 'TypeScript', 'Vitest']);
  });
  it('reads other ecosystems', () => {
    expect(toolsFromManifest('requirements.txt', 'Django==4.2\n# flask\nnumpy>=1\nunknownpkg')).toEqual(['Django', 'NumPy']);
    expect(toolsFromManifest('go.mod', 'module x\n\nrequire (\n\tgithub.com/gin-gonic/gin v1.9.0\n\tgithub.com/other/thing v1.0.0\n)')).toEqual(['Gin']);
    expect(toolsFromManifest('Gemfile', "gem 'rails', '~> 7'\ngem 'rspec'")).toEqual(['Ruby on Rails', 'RSpec']);
    expect(toolsFromManifest('Cargo.toml', '[dependencies]\ntokio = "1"\nserde = "1"')).toEqual(['Tokio', 'Serde']);
    expect(toolsFromManifest('Dockerfile', 'FROM node')).toEqual(['Docker']);
  });
  it('never throws on malformed manifests', () => {
    expect(toolsFromManifest('package.json', '{ nope')).toEqual([]);
  });
  it('lists significant languages first, drops build glue and incidental languages, de-duplicates', () => {
    const tools = toolsFromFacts(facts());
    expect(tools.slice(0, 2)).toEqual(['TypeScript', 'CSS']);
    expect(tools).not.toContain('Makefile');
    expect(tools).not.toContain('HTML'); // 0.1% of the code
    expect(tools.filter(t => t === 'React')).toHaveLength(1); // package.json and the topic agree
  });
});

describe('duration and contribution', () => {
  it('describes the span between creation and last push', () => {
    expect(durationText('2025-03-04T00:00:00Z', '2025-06-20T00:00:00Z')).toBe('Mar 2025 – Jun 2025 · 3 months');
    expect(durationText('2025-03-04T00:00:00Z', '2025-03-20T00:00:00Z')).toBe('Mar 2025 · under a month');
    expect(durationText('2021-01-01T00:00:00Z', '2025-01-02T00:00:00Z')).toBe('Jan 2021 – Jan 2025 · 4 years');
    expect(durationText('nope', 'nope')).toBe('');
  });
  it('states the share of commits, case-insensitively, and says nothing when it cannot know', () => {
    expect(contributionText([{ login: 'ada', contributions: 142 }], 'ADA')).toBe('Sole developer: 142 commits.');
    expect(contributionText([{ login: 'ada', contributions: 58 }, { login: 'bo', contributions: 152 }], 'ada')).toBe('Contributed 58 of 210 commits (28%) across 2 contributors.');
    expect(contributionText([{ login: 'bo', contributions: 3 }], 'ada')).toBe('');
    expect(contributionText(null, 'ada')).toBe('');
  });
});

describe('matchSkills', () => {
  const skills: SkillRow[] = [
    { id: 's1', name: 'React', slug: 'react', categoryId: 'web' }, { id: 's2', name: 'TypeScript', slug: 'typescript', categoryId: 'web' },
    { id: 's3', name: 'Node.js', slug: 'nodejs', categoryId: 'web' }, { id: 's4', name: 'Python', slug: 'python', categoryId: 'data' },
  ];
  it('matches names, slugs and aliases and picks the dominant category', () => {
    expect(matchSkills(['React', 'TS', 'node', 'Rust'], skills)).toEqual({ skillIds: ['s1', 's2', 's3'], categoryId: 'web' });
  });
  it('returns nothing when nothing matches', () => {
    expect(matchSkills(['Haskell'], skills)).toEqual({ skillIds: [], categoryId: null });
  });
  it('caps the number of skills', () => {
    expect(matchSkills(['React', 'TS', 'node'], skills, 2).skillIds).toHaveLength(2);
  });
});

describe('buildDraft', () => {
  const skillResult = { skillIds: ['s1'], categoryId: 'web' };

  it('fills what the repository states and reports the rest', () => {
    const { draft, missing } = buildDraft(facts(), skillResult);
    expect(draft).toMatchObject({
      title: 'Pocket Budget', summary: 'Budgeting for flatmates', proofType: 'CODE_REPOSITORY', roleTitle: 'Developer',
      contribution: 'Sole developer: 142 commits.', durationText: 'Mar 2025 – Jun 2025 · 3 months', skillCategoryId: 'web', skillIds: ['s1'],
      challenge: expect.stringContaining('Splitting rent'), approach: expect.stringContaining('replays them'), keyOutcomes: expect.stringContaining('Offline sync'),
    });
    expect(draft.links).toEqual([{ url: 'https://github.com/ada/pocket-budget', label: 'GitHub repository' }, { url: 'https://pocket.example.com', label: 'Live demo' }]);
    expect(draft.description.length).toBeGreaterThan(50);
    // Only the genuinely unknown things are left for the builder.
    expect(missing.filter(m => m.required)).toEqual([]);
    expect(missing.map(m => m.field)).toEqual(expect.arrayContaining(['solution', 'clientType']));
    expect(missing.map(m => m.field)).not.toContain('challenge');
  });

  it('respects every server length limit', () => {
    const huge = '# T\n\n' + 'A long sentence about the project. '.repeat(500) + '\n\n## Why\n' + 'x '.repeat(3000);
    const { draft } = buildDraft(facts({ readme: huge, description: 'd '.repeat(300), name: 'n'.repeat(300) }), skillResult);
    expect(draft.title.length).toBeLessThanOrEqual(100);
    expect(draft.summary.length).toBeLessThanOrEqual(200);
    expect(draft.description.length).toBeLessThanOrEqual(5000);
    expect(draft.challenge.length).toBeLessThanOrEqual(2000);
    expect(draft.tools.length).toBeLessThanOrEqual(20);
  });

  it('asks for the required fields when the repository has nothing to offer', () => {
    const { draft, missing } = buildDraft(facts({ readme: null, description: null, topics: [], manifests: [], languages: {}, contributors: null, homepage: null }), { skillIds: [], categoryId: null });
    expect(draft.title).toBe('Pocket Budget');
    expect(draft.links).toEqual([{ url: 'https://github.com/ada/pocket-budget', label: 'GitHub repository' }]);
    expect(missing.filter(m => m.required).map(m => m.field)).toEqual(['summary', 'story', 'contribution', 'outcomes', 'category', 'skills']);
  });

  it('ignores a non-HTTPS homepage and a generic README title', () => {
    const { draft } = buildDraft(facts({ homepage: 'http://insecure.example.com', readme: '# README\n\nSome text that is long enough to count as an intro paragraph.' }), skillResult);
    expect(draft.links).toHaveLength(1);
    expect(draft.title).toBe('Pocket Budget');
  });

  it('does not claim a contribution it cannot verify', () => {
    const { draft } = buildDraft(facts({ contributors: [{ login: 'someone-else', contributions: 9 }] }), skillResult);
    expect(draft.contribution).toBe('');
    expect(draft.roleTitle).toBe('');
  });
});
