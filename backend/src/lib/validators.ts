import { z } from 'zod';

export const email = z.string().trim().toLowerCase().email().max(254);

export const password = z
  .string()
  .min(8, "Password must be at least 8 characters and include a lowercase letter with an uppercase letter, number, or symbol.")
  .regex(/^(?=.*[a-z])(?=.*[A-Z0-9\W]).*$/, "Password must be at least 8 characters and include a lowercase letter with an uppercase letter, number, or symbol.")
  .max(128);

export const shortText = (max: number) => z.string().trim().min(1).max(max);

export const longText = (max: number) => z.string().trim().max(max);

const noHtml = (s: string) => !/<[a-z][\s\S]*>/i.test(s);
export const markdownText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine(noHtml, 'HTML is not permitted; use Markdown');

export const uuid = z.string().uuid();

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
