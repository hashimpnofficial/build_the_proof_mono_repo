"use client";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";

/** A company's cover photo. Null when it has none or its public page is off; the cover then shows a plain wash. */
export function useCompanyCover(slug: string | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (!slug) return;
    const controller = new AbortController();
    apiClient("/public/companies/" + encodeURIComponent(slug), { signal: controller.signal })
      .then(r => { if (!controller.signal.aborted) setUrl(r.data?.coverUrl ?? null); })
      .catch(() => { /* Decoration only: the page works without it. */ });
    return () => controller.abort();
  }, [slug]);
  return url;
}
