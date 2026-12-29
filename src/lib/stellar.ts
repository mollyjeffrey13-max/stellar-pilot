import {
  Asset, BASE_FEE, Horizon, Memo, NotFoundError, Operation, StrKey, Transaction, TransactionBuilder,
} from '@stellar/stellar-sdk';
import { HORIZON_URL, NETWORK_PASSPHRASE, USDC_ISSUER, type AssetCode } from './config.ts';
import { fromStroops, toStroops } from './amount.ts';

export const server = new Horizon.Server(HORIZON_URL);
const usdc = () => new Asset('USDC', USDC_ISSUER);
const BASE_RESERVE = 5_000_000n; // 0.5 XLM

export interface Account {
  funded: boolean;
  xlm: string;
  xlmSpendable: string;
  usdc: string | null; // null = no trustline
  usdcSpendable: string;
}

async function loadOrNull(id: string) {
  try { return await server.loadAccount(id); }
  catch (e) { if (e instanceof NotFoundError) return null; throw e; }
}
type Loaded = NonNullable<Awaited<ReturnType<typeof loadOrNull>>>;

const s = (v?: string) => toStroops(v ?? '0') ?? 0n;
const isUsdc = (b: any) => b.asset_code === 'USDC' && b.asset_issuer === USDC_ISSUER;

function summarise(a: Loaded): Account {
  const native: any = a.balances.find((b) => b.asset_type === 'native');
  const line: any = a.balances.find(isUsdc);
  const reserve = BigInt(2 + a.subentry_count + (a.num_sponsoring ?? 0) - (a.num_sponsored ?? 0)) * BASE_RESERVE;
  const spendable = s(native?.balance) - reserve - s(native?.selling_liabilities);
  return {
    funded: true,
    xlm: native?.balance ?? '0',
    xlmSpendable: fromStroops(spendable > 0n ? spendable : 0n),
    usdc: line ? line.balance : null,
    usdcSpendable: line ? fromStroops(s(line.balance) - s(line.selling_liabilities)) : '0',
  };
}

export async function getAccount(id: string): Promise<Account> {
  const a = await loadOrNull(id);
  return a ? summarise(a) : { funded: false, xlm: '0', xlmSpendable: '0', usdc: null, usdcSpendable: '0' };
}

async function feeStroops(): Promise<string> {
  try {
    const stats = await server.feeStats();
    const p90 = Number(stats.fee_charged.p90);
    return String(Math.min(Math.max(p90 || 0, Number(BASE_FEE)), 100_000));
  } catch { return String(Number(BASE_FEE) * 10); }
}

export interface Prepared {
  kind: 'payment' | 'trustline';
  source: string;
  recipient?: string;
  amount?: string;
  asset: AssetCode;
  memo?: string;
  createsAccount: boolean;
  feeXlm: string;
  totalText: string;
  tx: Transaction;
}

async function builder(source: Loaded) {
  const fee = await feeStroops();
  return { fee, b: new TransactionBuilder(source, { fee, networkPassphrase: NETWORK_PASSPHRASE }) };
}

export async function preparePayment(
  source: string,
  p: { recipient: string; amount: string; asset: AssetCode; memo?: string },
): Promise<Prepared> {
  if (!StrKey.isValidEd25519PublicKey(p.recipient)) throw new Error('The recipient address is not valid.');
  if (p.recipient === source) throw new Error('The recipient is your own address.');
  const amount = toStroops(p.amount);
  if (amount === null || amount <= 0n) throw new Error('The amount is not valid.');

  const from = await loadOrNull(source);
  if (!from) throw new Error('Your account is not funded on Testnet yet. Fund it with Friendbot first.');
  const have = summarise(from);
  const to = await loadOrNull(p.recipient);
  const { fee, b } = await builder(from);
  const spendable = s(have.xlmSpendable);
  let createsAccount = false;

  if (p.asset === 'XLM') {
    if (amount + BigInt(fee) > spendable)
      throw new Error(`Insufficient XLM. You can spend ${have.xlmSpendable} XLM, including the fee (the rest is Stellar's minimum reserve).`);
    if (!to) {
      if (amount < 10_000_000n) throw new Error('The recipient account does not exist yet. Creating it needs at least 1 XLM.');
      createsAccount = true;
      b.addOperation(Operation.createAccount({ destination: p.recipient, startingBalance: p.amount }));
    } else {
      b.addOperation(Operation.payment({ destination: p.recipient, asset: Asset.native(), amount: p.amount }));
    }
  } else {
    if (have.usdc === null) throw new Error('Your account has no USDC trustline. Add it from the dashboard first.');
    if (amount > s(have.usdcSpendable)) throw new Error(`Insufficient USDC. You can spend ${have.usdcSpendable} USDC.`);
    if (BigInt(fee) > spendable) throw new Error('Not enough spendable XLM to pay the network fee.');
    const line: any = to?.balances.find(isUsdc);
    if (p.recipient !== USDC_ISSUER) {
      if (!line) throw new Error('The recipient cannot receive USDC yet: they need a trustline for Circle Testnet USDC.');
      if (line.is_authorized === false) throw new Error('The recipient is not authorised to hold USDC.');
      if (amount > s(line.limit) - s(line.balance) - s(line.buying_liabilities)) throw new Error("This would exceed the recipient's USDC limit.");
    }
    b.addOperation(Operation.payment({ destination: p.recipient, asset: usdc(), amount: p.amount }));
  }

  if (p.memo) b.addMemo(Memo.text(p.memo));
  const tx = b.setTimeout(180).build();
  if (!p.memo) {
    // SEP-29: some recipients (e.g. exchanges) require a memo.
    try { await server.checkMemoRequired(tx); }
    catch (e) {
      if ((e as Error).name === 'AccountRequiresMemoError') throw new Error('This recipient requires a memo. Add "memo <text>" to your request.');
      throw e;
    }
  }
  const feeXlm = fromStroops(BigInt(fee));
  return {
    kind: 'payment', source, ...p, createsAccount, feeXlm, tx,
    totalText: p.asset === 'XLM' ? `${fromStroops(amount + BigInt(fee))} XLM` : `${p.amount} USDC + ${feeXlm} XLM fee`,
  };
}

export async function prepareTrustline(source: string): Promise<Prepared> {
  const from = await loadOrNull(source);
  if (!from) throw new Error('Your account is not funded on Testnet yet.');
  const { fee, b } = await builder(from);
  if (s(summarise(from).xlmSpendable) < BASE_RESERVE + BigInt(fee))
    throw new Error('Adding USDC needs 0.5 XLM of extra reserve plus the fee.');
  const tx = b.addOperation(Operation.changeTrust({ asset: usdc() })).setTimeout(180).build();
  const feeXlm = fromStroops(BigInt(fee));
  return { kind: 'trustline', source, asset: 'USDC', createsAccount: false, feeXlm, totalText: `${feeXlm} XLM fee (0.5 XLM reserved)`, tx };
}

export type Outcome =
  | { status: 'success'; hash: string }
  | { status: 'failed'; hash: string; reason: string }
  | { status: 'unknown'; hash: string };

const REASONS: Record<string, string> = {
  tx_bad_seq: 'Your account changed while you were reviewing. Prepare the payment again.',
  tx_too_late: 'The approval window expired. Prepare the payment again.',
  tx_insufficient_fee: 'The network is busy and the fee was too low. Try again.',
  tx_insufficient_balance: 'Insufficient balance for the fee and reserve.',
  op_underfunded: 'Insufficient balance.',
  op_no_trust: 'The recipient has no trustline for this asset.',
  op_no_destination: 'The recipient account does not exist.',
  op_line_full: "The recipient's limit for this asset is full.",
  op_low_reserve: 'Not enough XLM to meet the minimum reserve.',
};

/** Asks Horizon what really happened to a hash. */
export async function lookup(hash: string): Promise<'success' | 'failed' | 'missing'> {
  try {
    const t = await server.transactions().transaction(hash).call();
    return (t as any).successful ? 'success' : 'failed';
  } catch (e) {
    if (e instanceof NotFoundError) return 'missing';
    throw e;
  }
}

export async function submit(signed: Transaction): Promise<Outcome> {
  const hex = Array.from(signed.hash(), (x) => x.toString(16).padStart(2, '0')).join('');
  try {
    const res = await server.submitTransaction(signed, { skipMemoRequiredCheck: true });
    return res.successful ? { status: 'success', hash: hex } : { status: 'failed', hash: hex, reason: 'The network rejected the transaction.' };
  } catch (e: any) {
    const codes = e?.response?.data?.extras?.result_codes;
    // Timeouts and lost connections are NOT failures: the transaction may still land.
    try {
      const found = await lookup(hex);
      if (found === 'success') return { status: 'success', hash: hex };
      if (found === 'failed') return { status: 'failed', hash: hex, reason: 'The transaction failed on the ledger.' };
    } catch { return { status: 'unknown', hash: hex }; }
    if (!codes) return { status: 'unknown', hash: hex };
    const code: string = codes.operations?.find((c: string) => c !== 'op_success') ?? codes.transaction;
    return { status: 'failed', hash: hex, reason: REASONS[code] ?? `Rejected by the network (${code}).` };
  }
}

export interface Activity {
  id: string; hash: string; successful: boolean; date: string;
  direction: 'sent' | 'received'; amount: string; asset: string; recipient: string;
}

export async function getHistory(id: string): Promise<Activity[]> {
  let records: any[];
  try {
    records = (await server.payments().forAccount(id).includeFailed(true).order('desc').limit(25).call()).records;
  } catch (e) { if (e instanceof NotFoundError) return []; throw e; }
  const code = (r: any) => r.asset_type === 'native' ? 'XLM'
    : r.asset_code === 'USDC' && r.asset_issuer !== USDC_ISSUER ? 'USDC (other issuer)' : r.asset_code;
  return records.flatMap((r): Activity[] => {
    const base = { id: r.id, hash: r.transaction_hash, successful: r.transaction_successful, date: r.created_at };
    if (r.type === 'create_account')
      return [{ ...base, direction: r.funder === id ? 'sent' : 'received', amount: r.starting_balance, asset: 'XLM', recipient: r.account }];
    if (r.type === 'payment' || r.type.startsWith('path_payment'))
      return [{ ...base, direction: r.from === id ? 'sent' : 'received', amount: r.amount, asset: code(r), recipient: r.to }];
    return [];
  });
}
