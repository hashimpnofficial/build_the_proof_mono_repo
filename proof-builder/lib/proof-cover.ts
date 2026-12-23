/** An uploaded cover is stored with a proof's files, but it is for cards only and never part of the page. */
export function pageFiles<T>(proof: { files?: T[] | null; coverObjectId?: string | null }): T[] {
  const files = proof.files ?? [], cover = proof.coverObjectId;
  return cover ? files.filter(file => (file as { objectId?: string | null }).objectId !== cover) : files;
}
