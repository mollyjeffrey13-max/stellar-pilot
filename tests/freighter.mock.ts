/** Simulated wallet, bundled only with `vite --mode e2e`. Signs with a public throwaway test seed. */
import { Keypair, TransactionBuilder } from '@stellar/stellar-sdk';
const key = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(7) as never);
export const isConnected = async () => ({ isConnected: true });
export const requestAccess = async () => ({ address: key.publicKey() });
export const getAddress = requestAccess;
export const getNetwork = async () => ({ network: 'TESTNET', networkPassphrase: 'Test SDF Network ; September 2015' });
export const signTransaction = async (xdr: string, o: { networkPassphrase: string }) => {
  const tx = TransactionBuilder.fromXDR(xdr, o.networkPassphrase);
  tx.sign(key);
  return { signedTxXdr: tx.toXDR(), signerAddress: key.publicKey(), error: undefined as { message: string } | undefined };
};
