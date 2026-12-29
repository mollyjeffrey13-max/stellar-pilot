import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock, ExternalLink, Loader2, XCircle } from 'lucide-react';
import { lookup, submit, type Outcome, type Prepared } from '../lib/stellar.ts';
import { signWithWallet } from '../lib/wallet.ts';
import { explorerTx } from '../lib/config.ts';
import { pending } from '../lib/pending.ts';
import { TestnetBadge } from './ui.tsx';

type Stage = { name: 'review' | 'signing' | 'submitting' } | { name: 'error'; message: string } | { name: 'done'; outcome: Outcome };

export default function Confirm({ prepared: p, onClose, onSettled }: { prepared: Prepared; onClose: () => void; onSettled: (o: Outcome) => void }) {
  const [stage, setStage] = useState<Stage>({ name: 'review' });
  const lock = useRef(false); // blocks double clicks before React re-renders
  const dialog = useRef<HTMLDivElement>(null);
  const busy = stage.name === 'signing' || stage.name === 'submitting';
  useEffect(() => { dialog.current?.focus(); }, []);

  async function approve() {
    if (lock.current) return;
    lock.current = true;
    try {
      setStage({ name: 'signing' });
      const signed = await signWithWallet(p.tx, p.source);
      setStage({ name: 'submitting' });
      const hash = Array.from(signed.hash(), (x) => x.toString(16).padStart(2, '0')).join('');
      pending.save(hash, Number(p.tx.timeBounds?.maxTime ?? 0));
      const outcome = await submit(signed);
      if (outcome.status !== 'unknown') pending.clear();
      setStage({ name: 'done', outcome });
      onSettled(outcome);
    } catch (e) {
      lock.current = false; // nothing was submitted
      setStage({ name: 'error', message: (e as Error).message });
    }
  }

  async function recheck(hash: string) {
    try {
      const found = await lookup(hash);
      if (found === 'missing') return;
      pending.clear();
      const outcome: Outcome = found === 'success' ? { status: 'success', hash } : { status: 'failed', hash, reason: 'The transaction failed on the ledger.' };
      setStage({ name: 'done', outcome });
      onSettled(outcome);
    } catch { /* stay in the unknown state */ }
  }

  const rows: [string, string][] = [
    ...(p.kind === 'payment'
      ? ([['Recipient', p.recipient!], ['Amount', p.amount!], ['Asset', p.asset === 'USDC' ? 'USDC (Circle Testnet)' : 'XLM']] as [string, string][])
      : ([['Action', 'Add USDC trustline'], ['Asset', 'USDC (Circle Testnet)']] as [string, string][])),
    ...(p.memo ? ([['Memo', p.memo]] as [string, string][]) : []),
    ['Network', 'Stellar Testnet'],
    ['Maximum fee', `${p.feeXlm} XLM`],
    ['Total', p.totalText],
  ];

  return (
    <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <motion.div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Confirm transaction"
        className="glass max-h-[92vh] w-full max-w-md overflow-y-auto !bg-[#0b1028]/95 p-6" initial={{ y: 30 }} animate={{ y: 0 }}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{p.kind === 'payment' ? 'Confirm payment' : 'Confirm trustline'}</h2><TestnetBadge />
        </div>
        {stage.name === 'done' ? (
          <div className="py-6 text-center" role="status">
            {stage.outcome.status === 'success' && <><CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" /><p className="mt-3 font-semibold">Confirmed on the ledger</p></>}
            {stage.outcome.status === 'failed' && <><XCircle className="mx-auto h-14 w-14 text-rose-400" /><p className="mt-3 font-semibold">Transaction failed</p><p className="text-sm text-slate-300">{stage.outcome.reason}</p></>}
            {stage.outcome.status === 'unknown' && <><Clock className="mx-auto h-14 w-14 text-amber-300" /><p className="mt-3 font-semibold">Not confirmed yet</p><p className="text-sm text-slate-300">It may still go through. Do not pay again until this is resolved.</p>
              <button className="btn-ghost mt-3" onClick={() => recheck(stage.outcome.hash)}>Check again</button></>}
            <p className="mt-3 break-all text-xs text-slate-400">{stage.outcome.hash}</p>
            <a className="mt-2 inline-flex items-center gap-1 text-sm text-sky-400 hover:underline" href={explorerTx(stage.outcome.hash)} target="_blank" rel="noreferrer">View on explorer <ExternalLink size={14} /></a>
            <button className="btn-primary mt-5 w-full" onClick={onClose}>Close</button>
          </div>
        ) : (
          <>
            <dl className="mt-4 divide-y divide-white/10 text-sm">
              {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="shrink-0 text-slate-400">{k}</dt><dd className="break-all text-right font-medium">{v}</dd></div>)}
            </dl>
            {p.createsAccount && <p className="mt-2 text-xs text-amber-200">This address has no account yet. The payment will create it.</p>}
            {stage.name === 'error' && <p role="alert" className="mt-3 text-sm text-rose-300">{stage.message} Nothing was submitted.</p>}
            {busy && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-sky-300"><Loader2 size={16} className="animate-spin" />{stage.name === 'signing' ? 'Waiting for approval in Freighter…' : 'Submitting and confirming…'}</p>}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button className="btn-ghost" onClick={onClose} disabled={busy}>CANCEL PAYMENT</button>
              <button className="btn-primary" onClick={approve} disabled={busy}>APPROVE &amp; SIGN</button>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
