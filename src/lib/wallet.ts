import { getAddress, getNetwork, isConnected, requestAccess, signTransaction } from '@stellar/freighter-api';
import { Transaction, TransactionBuilder } from '@stellar/stellar-sdk';
import { NETWORK_PASSPHRASE } from './config.ts';

const hex = (t: Transaction) => Array.from(t.hash(), (x) => x.toString(16).padStart(2, '0')).join('');

async function assertTestnet() {
  const n = await getNetwork();
  if (n.error) throw new Error(n.error.message);
  if (n.networkPassphrase !== NETWORK_PASSPHRASE) throw new Error('Switch Freighter to Test Net, then try again.');
}

export async function connectWallet(): Promise<string> {
  const c = await isConnected();
  if (c.error || !c.isConnected) throw new Error('Freighter was not detected. Install the extension on a desktop browser, then reload.');
  const a = await requestAccess();
  if (a.error || !a.address) throw new Error(a.error?.message ?? 'Wallet access was declined.');
  await assertTestnet();
  return a.address;
}

export async function currentAddress(): Promise<string | null> {
  const a = await getAddress();
  return a.error ? null : a.address || null;
}

/** Signing happens inside Freighter. The result must be exactly what was reviewed. */
export async function signWithWallet(tx: Transaction, address: string): Promise<Transaction> {
  await assertTestnet();
  if ((await currentAddress()) !== address) throw new Error('The active Freighter account changed. Reconnect and prepare the payment again.');
  const res = await signTransaction(tx.toXDR(), { networkPassphrase: NETWORK_PASSPHRASE, address });
  if (res.error || !res.signedTxXdr) throw new Error(res.error?.message ?? 'Signing was declined.');
  const signed = TransactionBuilder.fromXDR(res.signedTxXdr, NETWORK_PASSPHRASE);
  if (!(signed instanceof Transaction) || hex(signed) !== hex(tx)) throw new Error('The wallet returned a different transaction. Nothing was submitted.');
  return signed;
}
