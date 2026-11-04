/**
 * The password rule, stated once. It mirrors the server (`password` in the backend's
 * lib/validators.ts): 8 to 128 characters, with a lowercase letter and an uppercase letter, number
 * or symbol. The server additionally refuses very common passwords (`PASSWORD_TOO_WEAK`); that list
 * cannot be shipped to the browser, so the hint says so and the server error is shown as returned.
 * Keep this file identical in all three apps (BTP-QA-032, BTP-QA-042).
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const PASSWORD_HINT =
  "At least 8 characters, with a lowercase letter and an uppercase letter, number or symbol. Very common passwords are not accepted.";

/** Returns what is wrong with the password, or null when it passes the checks the browser can make. */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (password.length > PASSWORD_MAX_LENGTH) return `Use at most ${PASSWORD_MAX_LENGTH} characters.`;
  if (!/[a-z]/.test(password)) return "Include a lowercase letter.";
  if (!/[A-Z0-9\W]/.test(password)) return "Include an uppercase letter, a number or a symbol.";
  return null;
}
