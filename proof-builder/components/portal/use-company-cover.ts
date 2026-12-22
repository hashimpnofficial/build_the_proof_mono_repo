"use client";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";

type CompanyArt = { coverUrl: string | null; logoUrl: string | null };
const NONE: CompanyArt = { coverUrl: null, logoUrl: null };

/** A company's cover photo and logo. Both null when it has none or its public page is off; the cover then shows a plain wash. */
export function useCompanyArt(slug: string | undefined): CompanyArt {
  const [art, setArt] = useState(NONE);
  useEffect(() => {
    setArt(NONE);
    if (!slug) return;
    const controller = new AbortController();
    apiClient("/public/companies/" + encodeURIComponent(slug), { signal: controller.signal })
      .then(r => { if (!controller.signal.aborted) setArt({ coverUrl: r.data?.coverUrl ?? null, logoUrl: r.data?.logoUrl ?? null }); })
      .catch(() => { /* Decoration only: the page works without it. */ });
    return () => controller.abort();
  }, [slug]);
  return art;
}
export const useCompanyCover = (slug: string | undefined) => useCompanyArt(slug).coverUrl;
