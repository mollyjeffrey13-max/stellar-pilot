import { describe, expect, it, vi, afterEach } from 'vitest';
import { Account, Keypair, NotFoundError } from '@stellar/stellar-sdk';
import { fromAi, parseCommand } from '../src/lib/parser.ts';
import { fromStroops, toStroops } from '../src/lib/amount.ts';
import { preparePayment, server, submit } from '../src/lib/stellar.ts';
import { handleParse } from '../server/parse.ts';

const me = Keypair.random(), you = Keypair.random().publicKey(), other = Keypair.random().publicKey();

describe('parser', () => {
  it('reads a complete payment', () => {
    expect(parseCommand(`Send 15 USDC to ${you}`)).toMatchObject({ kind: 'payment', payment: { amount: '15', asset: 'USDC', recipient: you } });
    expect(parseCommand(`pay ${you} 1,000.5 lumens memo rent 12`)).toMatchObject({ kind: 'payment', payment: { amount: '1000.5', asset: 'XLM', memo: 'rent 12' } });
  });
  it.each([
    'Send 10 USDC to GABC…XYZ', 'Send 10 USDC', `Send USDC to ${you}`, `Send 10 to ${you}`, `Send all my XLM to ${you}`,
    `Send 10 XLM to ${you} and ${other}`, `Send 10 or 20 XLM to ${you}`, `Send -5 XLM to ${you}`, `Send 0 XLM to ${you}`,
    `Send 1,5 XLM to ${you}`, `Send 10k XLM to ${you}`, `Send 1.12345678 XLM to ${you}`, `Do not send 10 XLM to ${you}`,
    `Send 10 XLM to ${you.slice(0, -1)}${you.endsWith('A') ? 'B' : 'A'}`,
  ])('never guesses: %s', (cmd) => expect(parseCommand(cmd).kind).toBe('clarify'));
  it('completes a payment over several turns', () => {
    const a = parseCommand('send 3 XLM');
    expect(a.kind).toBe('clarify');
    if (a.kind === 'clarify') expect(parseCommand(you, a.draft)).toMatchObject({ kind: 'payment', payment: { amount: '3' } });
  });
  it('handles questions and secrets', () => {
    expect(parseCommand('How much XLM do I have?')).toEqual({ kind: 'balance', asset: 'XLM' });
    expect(parseCommand('Show my recent transactions.').kind).toBe('history');
    expect(parseCommand(me.secret())).toMatchObject({ kind: 'clarify', draft: null });
  });
  it('rejects AI values the user did not type', () => {
    expect(fromAi({ intent: 'send', amount: '500', asset: 'XLM', recipient: other }, `give ${you} XLM`).kind).toBe('clarify');
    expect(fromAi({ intent: 'send', amount: '1', asset: 'XLM', recipient: you }, `wire 100 XLM to ${you}`).kind).toBe('clarify');
  });
});

it('does exact amount maths', () => {
  expect(fromStroops(toStroops('0.1')! + toStroops('0.2')!)).toBe('0.3');
  expect(toStroops('1e3')).toBeNull();
});

it('AI endpoint is off without a key and refuses secrets', async () => {
  expect((await handleParse('POST', '{"text":"hi"}', {})).status).toBe(503);
  expect((await handleParse('POST', JSON.stringify({ text: me.secret() }), { ANTHROPIC_API_KEY: 'x' })).status).toBe(400);
});

describe('transactions (Horizon mocked)', () => {
  afterEach(() => vi.restoreAllMocks());
  const account = (xlm: string) => Object.assign(new Account(me.publicKey(), '1'), {
    balances: [{ asset_type: 'native', balance: xlm }], subentry_count: 0,
  });
  function mock(xlm: string, recipientExists = true) {
    vi.spyOn(server, 'loadAccount').mockImplementation(async (id) => {
      if (id === me.publicKey()) return account(xlm) as never;
      if (!recipientExists) throw new NotFoundError('nf', {});
      return account('5') as never;
    });
    vi.spyOn(server, 'feeStats').mockResolvedValue({ fee_charged: { p90: '100' } } as never);
    vi.spyOn(server, 'checkMemoRequired').mockResolvedValue();
  }
  const pay = (amount: string, asset: 'XLM' | 'USDC' = 'XLM') => preparePayment(me.publicKey(), { recipient: you, amount, asset });

  it('builds a payment', async () => {
    mock('100');
    const p = await pay('10');
    expect(p.tx.operations[0]).toMatchObject({ type: 'payment', destination: you, amount: '10.0000000' });
    expect(p.totalText).toBe('10.00001 XLM');
  });
  it('creates a missing account', async () => {
    mock('100', false);
    expect((await pay('2')).tx.operations[0].type).toBe('createAccount');
    await expect(pay('0.5')).rejects.toThrow('at least 1 XLM');
  });
  it('protects the reserve and needs a trustline', async () => {
    mock('10');
    await expect(pay('9')).rejects.toThrow('Insufficient XLM');
    await expect(pay('1', 'USDC')).rejects.toThrow('trustline');
  });
  it('treats a lost response as unknown, not failed', async () => {
    mock('100');
    const p = await pay('1');
    p.tx.sign(me);
    vi.spyOn(server, 'submitTransaction').mockRejectedValue(new Error('timeout'));
    vi.spyOn(server, 'transactions').mockReturnValue({ transaction: () => ({ call: async () => { throw new NotFoundError('nf', {}); } }) } as never);
    expect((await submit(p.tx)).status).toBe('unknown');
  });
});
