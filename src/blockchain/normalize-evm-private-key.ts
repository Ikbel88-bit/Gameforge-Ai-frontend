/** Accepts 0x-prefixed or 64-char hex (common in .env without 0x). */
export function normalizeEvmPrivateKey(pk: string): string {
  const t = (pk || '').trim();
  if (!t) return t;
  if (/^0x[0-9a-fA-F]{64}$/i.test(t)) return t.startsWith('0X') ? `0x${t.slice(2)}` : t;
  if (/^[0-9a-fA-F]{64}$/.test(t)) return `0x${t}`;
  return t;
}
