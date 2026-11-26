import { z } from 'zod';

export const email = z.string().trim().toLowerCase().email().max(254);

export const password = z
  .string()
  .min(8, "Password must be at least 8 characters and include a lowercase letter with an uppercase letter, number, or symbol.")
  .regex(/^(?=.*[a-z])(?=.*[A-Z0-9\W]).*$/, "Password must be at least 8 characters and include a lowercase letter with an uppercase letter, number, or symbol.")
  .max(128);

export const shortText = (max: number) => z.string().trim().min(1).max(max);

export const longText = (max: number) => z.string().trim().max(max);

// Developer text is stored verbatim. Renderers must escape it, never inject HTML.
export const markdownText = (max: number) =>
  z
    .string()
    .trim()
    .max(max);

export const uuid = z.string().guid();

export const httpsUrl = z.string().url().startsWith('https://').max(500);

export const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(80);

export const isoDate = z.coerce.date();

export const futureDate = isoDate.refine((d) => d > new Date(), 'must be in the future');

export const pastOrPresentDate = isoDate.refine((d) => d <= new Date(), 'must not be in the future');

export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const countryCode = z.string().length(2).toUpperCase();

export const currencyCode = z.string().length(3).toUpperCase();

export const positiveInt = z.number().int().min(1);

/**
 * Update (PATCH) version of an object schema: every key optional and, unlike zod 4's own
 * `.partial()`, defaults are stripped so a missing key stays missing. zod 4 applies `.default()`
 * values inside optional fields, which would overwrite stored data with defaults on every edit;
 * this keeps zod 3's partial semantics.
 */
export function patchOf<S extends z.ZodRawShape>(schema: z.ZodObject<S>): z.ZodObject<{ [K in keyof S]: z.ZodOptional<S[K]> }> {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(schema.shape)) {
    const inner = field instanceof z.ZodDefault ? (field.unwrap() as z.ZodType) : (field as z.ZodType);
    shape[key] = inner.optional();
  }
  return z.object(shape) as unknown as z.ZodObject<{ [K in keyof S]: z.ZodOptional<S[K]> }>;
}
