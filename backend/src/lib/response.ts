export interface ListMeta {
  nextCursor: string | null;
  hasMore: boolean;
}

export interface OkEnvelope<T> {
  data: T;
}

export interface OkListEnvelope<T> {
  data: T[];
  meta: ListMeta;
}

// data is always an object for a single resource, an array for a collection —
// never sometimes one and sometimes the other for the same endpoint.
export function ok<T>(data: T): OkEnvelope<T> {
  if (Array.isArray(data)) {
    throw new Error('ok(data): data must not be an array — use okList() for a collection.');
  }
  return { data };
}

export function okList<T>(data: T[], meta: ListMeta): OkListEnvelope<T> {
  if (!Array.isArray(data)) {
    throw new Error('okList(data, meta): data must be an array — use ok() for a single resource.');
  }
  return { data, meta };
}
