const UNIT_SECONDS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86400,
};

export function parseDurationSeconds(input: string): number {
  const trimmed = input.trim();
  const match = /^(\d+)(s|m|h|d)$/.exec(trimmed);

  if (match) {
    const amount = match[1]!;
    const unit = match[2]!;
    return Number(amount) * UNIT_SECONDS[unit]!;
  }

  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }

  throw new Error(`Invalid duration: "${input}"`);
}
