/**
 * Runs the app's own payment code against the live Testnet with throwaway keys
 * (never saved) and records the hashes. It does NOT test Freighter.
 */
import { Keypair } from '@stellar/stellar-sdk';
import { writeFileSync, mkdirSync } from 'node:fs';
import { preparePayment, prepareTrustline, submit, type Prepared } from '../src/lib/stellar.ts';
import { explorerTx } from '../src/lib/config.ts';

async function fund(k: Keypair) {
  const r = await fetch(`https://friendbot.stellar.org?addr=${k.publicKey()}`);
  if (!r.ok) throw new Error(`Friendbot failed: ${r.status}`);
}
async function run(label: string, p: Prepared, k: Keypair) {
  p.tx.sign(k);
  const out = await submit(p.tx);
  if (out.status !== 'success') throw new Error(`${label}: ${JSON.stringify(out)}`);
  console.log(`${label}: ${explorerTx(out.hash)}`);
  return `| ${label} | [\`${out.hash}\`](${explorerTx(out.hash)}) |`;
}

const a = Keypair.random(), b = Keypair.random();
await fund(a); await fund(b);
const rows = [
  await run('Send 5 XLM', await preparePayment(a.publicKey(), { recipient: b.publicKey(), amount: '5', asset: 'XLM', memo: 'Stellar Pilot' }), a),
  await run('Add USDC trustline', await prepareTrustline(a.publicKey()), a),
];
mkdirSync('docs', { recursive: true });
writeFileSync('docs/EVIDENCE.md', `# Testnet evidence (script run)\n\nGenerated ${new Date().toISOString()} by \`npm run testnet:proof\`. Signed with throwaway keys by script, not through Freighter.\n\n| Action | Transaction |\n|---|---|\n${rows.join('\n')}\n`);
console.log('Saved docs/EVIDENCE.md');
