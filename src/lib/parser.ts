import { StrKey } from '@stellar/stellar-sdk';
import { toStroops } from './amount.ts';
import type { AssetCode } from './config.ts';

export interface Draft { amount?: string; asset?: AssetCode; recipient?: string; memo?: string }
export type Result =
  | { kind: 'payment'; payment: Required<Omit<Draft, 'memo'>> & { memo?: string } }
  | { kind: 'clarify'; message: string; draft: Draft | null }
  | { kind: 'balance'; asset?: AssetCode }
  | { kind: 'history' }
  | { kind: 'cancel' }
  | { kind: 'unknown' };

const HELP_DRAFT = (message: string, draft: Draft | null): Result => ({ kind: 'clarify', message, draft });

/** Deterministic parser. It never guesses: anything doubtful becomes a question. */
export function parseCommand(input: string, previous: Draft | null = null): Result {
  let text = input.trim();
  if (/\bS[A-Z2-7]{55}\b/i.test(text))
    return HELP_DRAFT('That looks like a secret key. Never share it. I did not use or send it. Consider that key exposed if it holds real funds.', null);
  if (/^(cancel|stop|never ?mind|abort)\b/i.test(text)) return { kind: 'cancel' };
  if (/\b(don['’]?t|do not|never|not)\b.*\b(send|pay|transfer)/i.test(text))
    return HELP_DRAFT('Understood. Nothing was prepared.', null);

  let memo: string | undefined;
  const memoMatch = /\s+(?:with\s+)?memo\s*:?\s+["“]?(.+?)["”]?\s*$/i.exec(text);
  if (memoMatch) { memo = memoMatch[1]; text = text.slice(0, memoMatch.index); }

  const wantsSend = /\b(send|pay|transfer)\b/i.test(text);
  if (!wantsSend && !previous) {
    if (/\b(history|transactions?|activity|recent payments)\b/i.test(text)) return { kind: 'history' };
    if (/\b(balances?|how much|how many)\b/i.test(text)) {
      const asset = /\busdc\b/i.test(text) ? 'USDC' : /\b(xlm|lumens?)\b/i.test(text) ? 'XLM' : undefined;
      return { kind: 'balance', asset };
    }
    return { kind: 'unknown' };
  }

  const draft: Draft = wantsSend ? {} : { ...previous };
  if (memo !== undefined) {
    if (new TextEncoder().encode(memo).length > 28) return HELP_DRAFT('A memo can be at most 28 bytes. Please send the request again with a shorter one.', null);
    draft.memo = memo;
  }

  // Addresses
  const tokens = text.match(/\bG[A-Z0-9]{3,}(?:(?:\.{2,}|…)[A-Z0-9]*)?/gi) ?? [];
  const addressLike = tokens.filter((t) => t.length >= 20 || /\.\.|…/.test(t));
  if (addressLike.length > 1) return HELP_DRAFT('I found more than one address. I prepare one payment at a time, so which single recipient do you mean?', null);
  if (addressLike.length === 1) {
    const address = addressLike[0].toUpperCase();
    if (!StrKey.isValidEd25519PublicKey(address))
      return HELP_DRAFT('That address is incomplete or fails its checksum. Please paste the full 56-character address starting with G.', { ...draft, recipient: undefined });
    draft.recipient = address;
  }
  let rest = text;
  for (const t of addressLike) rest = rest.replace(t, ' ');

  // Asset
  const usdc = /usdc\b/i.test(rest);
  const xlm = /(xlm|lumens?)\b/i.test(rest);
  if (usdc && xlm) return HELP_DRAFT('Which asset: XLM or USDC? I can only send one per payment.', { ...draft, asset: undefined });
  if (usdc) draft.asset = 'USDC';
  if (xlm) draft.asset = 'XLM';

  // Amount
  if (/\b(all|half|everything|max|some)\b/i.test(rest) || /\d\s?[kmb]\b/i.test(rest))
    return HELP_DRAFT('Please give the exact amount as a number.', { ...draft, amount: undefined });
  const numbers = rest.match(/-?(?:\d[\d,]*(?:\.\d+)?|\.\d+)/g)?.map((n) => n.replace(/,$/, '')) ?? [];
  if (numbers.length > 1) return HELP_DRAFT('I see more than one number. What exact amount should I send?', { ...draft, amount: undefined });
  if (numbers.length === 1) {
    let n = numbers[0];
    if (n.includes(',')) {
      if (!/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(n)) return HELP_DRAFT('Please use a dot for decimals, for example 1.5.', { ...draft, amount: undefined });
      n = n.replace(/,/g, '');
    }
    if (n.startsWith('.')) n = '0' + n;
    const stroops = toStroops(n);
    if (stroops === null || stroops <= 0n) return HELP_DRAFT('The amount must be above zero, with at most 7 decimal places.', { ...draft, amount: undefined });
    draft.amount = n;
  }

  if (!draft.amount) return HELP_DRAFT('How much should I send?', draft);
  if (!draft.asset) return HELP_DRAFT('Which asset: XLM or USDC?', draft);
  if (!draft.recipient) return HELP_DRAFT('Who should receive it? Paste the full Stellar address (starts with G).', draft);
  return { kind: 'payment', payment: { amount: draft.amount, asset: draft.asset, recipient: draft.recipient, memo: draft.memo } };
}

/**
 * AI output is untrusted. A value is accepted only if the user literally typed it,
 * and it is then re-checked by the deterministic parser.
 */
export function fromAi(ai: unknown, input: string): Result {
  const a = ai as { intent?: string; amount?: unknown; asset?: unknown; recipient?: unknown } | null;
  if (a?.intent === 'balance') return { kind: 'balance' };
  if (a?.intent === 'history') return { kind: 'history' };
  if (a?.intent !== 'send') return { kind: 'unknown' };
  const typed = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && input.includes(v);
  const parts = ['send'];
  if (typed(a.amount) && input.match(/\d[\d,.]*\d|\d/g)?.includes(a.amount)) parts.push(a.amount);
  if ((a.asset === 'XLM' && /\b(xlm|lumens?)\b/i.test(input)) || (a.asset === 'USDC' && /\busdc\b/i.test(input))) parts.push(a.asset);
  if (typed(a.recipient)) parts.push(a.recipient);
  return parseCommand(parts.join(' '));
}
