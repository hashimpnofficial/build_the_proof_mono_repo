// architecture/technical-design.md §6. Uniqueness is never pre-checked here —
// callers attempt the write and retry on P2002 (see lib/errors.ts + isUniqueConstraintOn).
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
