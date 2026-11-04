/**
 * Contact and social details that must be real, so they come from the environment instead of being
 * written into the page. Anything not configured is simply not shown: a fake phone number or a link
 * to the front page of a social network is worse than no link (BTP-QA-023).
 *
 * The NEXT_PUBLIC_* variables are read directly (not through a loop) because Next only inlines them
 * when each name appears literally in the source.
 */
export const CONTACT_PHONE = process.env.NEXT_PUBLIC_CONTACT_PHONE?.trim() ?? "";

export type SocialNetwork = "linkedin" | "instagram" | "youtube" | "x";

const SOCIAL_URLS: Record<SocialNetwork, string | undefined> = {
  linkedin: process.env.NEXT_PUBLIC_SOCIAL_LINKEDIN,
  instagram: process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM,
  youtube: process.env.NEXT_PUBLIC_SOCIAL_YOUTUBE,
  x: process.env.NEXT_PUBLIC_SOCIAL_X,
};

/** The networks that have a valid https address configured, in a stable order. */
export function configuredSocials(urls: Partial<Record<SocialNetwork, string | undefined>> = SOCIAL_URLS): Array<{ network: SocialNetwork; url: string }> {
  const order: SocialNetwork[] = ["linkedin", "instagram", "youtube", "x"];
  return order.flatMap((network) => {
    const value = urls[network]?.trim();
    if (!value) return [];
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" && parsed.pathname.replace(/\//g, "") !== "" ? [{ network, url: parsed.href }] : [];
    } catch {
      return [];
    }
  });
}

/** Digits with a leading plus, as `tel:` links want, or null when there is no usable number. */
export function telHref(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, "");
  return /^\+?\d{7,15}$/.test(digits) ? `tel:${digits.startsWith("+") ? digits : `+${digits}`}` : null;
}

/** A wa.me chat link, which wants the number without the plus sign. */
export function whatsappHref(phone: string): string | null {
  const tel = telHref(phone);
  return tel ? `https://wa.me/${tel.slice("tel:+".length)}` : null;
}
