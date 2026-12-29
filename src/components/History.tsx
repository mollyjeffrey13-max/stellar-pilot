import { ArrowDownLeft, ArrowUpRight, ExternalLink, Inbox } from 'lucide-react';
import type { Activity } from '../lib/stellar.ts';
import { explorerTx } from '../lib/config.ts';

export default function History({ items, loading, error }: { items: Activity[] | null; loading: boolean; error: string }) {
  return (
    <section id="history" className="glass p-5 sm:p-6">
      <h2 className="font-semibold">Recent transactions</h2>
      {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
      {!items && loading && <div className="mt-4 space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-2xl bg-white/5" />)}</div>}
      {items?.length === 0 && (
        <div className="py-10 text-center text-slate-400"><Inbox className="mx-auto mb-3" />No payments yet. Your first one will appear here.</div>
      )}
      <ul className="mt-2 divide-y divide-white/5">
        {items?.map((a) => (
          <li key={a.id} className="flex gap-3 py-3.5">
            {a.direction === 'sent' ? <ArrowUpRight className="shrink-0 text-violet-300" /> : <ArrowDownLeft className="shrink-0 text-emerald-400" />}
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex flex-wrap justify-between gap-x-3">
                <span className="font-semibold capitalize">{a.direction} {a.amount} {a.asset}</span>
                <span className={a.successful ? 'text-emerald-400' : 'text-rose-400'}>{a.successful ? 'Successful' : 'Failed'}</span>
              </div>
              <p className="break-all text-xs text-slate-400">To {a.recipient}</p>
              <p className="text-xs text-slate-500">{new Date(a.date).toLocaleString()}</p>
              <a className="inline-flex max-w-full items-center gap-1 text-xs text-sky-400 hover:underline" href={explorerTx(a.hash)} target="_blank" rel="noreferrer">
                <span className="truncate">{a.hash.slice(0, 10)}…{a.hash.slice(-8)}</span><ExternalLink size={12} />
              </a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
