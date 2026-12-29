/** Stellar amounts have 7 decimals. Integer maths avoids float rounding. */
const MAX = 9223372036854775807n;

export function toStroops(value: string): bigint | null {
  const m = /^(\d+)(?:\.(\d{1,7}))?$/.exec(value);
  if (!m) return null;
  const n = BigInt(m[1]) * 10_000_000n + BigInt((m[2] ?? '').padEnd(7, '0'));
  return n <= MAX ? n : null;
}

export function fromStroops(n: bigint): string {
  const sign = n < 0n ? '-' : '';
  const a = n < 0n ? -n : n;
  const frac = (a % 10_000_000n).toString().padStart(7, '0').replace(/0+$/, '');
  return `${sign}${a / 10_000_000n}${frac ? '.' + frac : ''}`;
}
