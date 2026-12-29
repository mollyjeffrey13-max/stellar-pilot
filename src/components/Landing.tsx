import { motion } from 'framer-motion';
import { KeyRound, Loader2, MessageSquareText, ScanSearch, ShieldCheck, Wallet, History } from 'lucide-react';
import { Logo, Orbit, TestnetBadge } from './ui.tsx';

const features = [
  [MessageSquareText, 'Say it plainly', 'Type "Send 10 XLM to G…" and get a ready-to-review payment.'],
  [ScanSearch, 'Checked before you sign', 'Address checksum, balance, reserve, trustline and memo rules are verified against Horizon.'],
  [History, 'Real ledger data', 'Balances and history come straight from Stellar Testnet, with explorer links.'],
] as const;
const steps = [
  ['Connect', 'Link the Freighter wallet, set to Test Net.'],
  ['Ask', 'Describe the payment in ordinary words.'],
  ['Review', 'Check recipient, amount, asset and fee.'],
  ['Approve', 'Sign inside Freighter. Then it is submitted.'],
];

export default function Landing({ onConnect, busy, error }: { onConnect: () => void; busy: boolean; error: string }) {
  const connect = (
    <button className="btn-primary !px-7 !py-3.5 !text-base" onClick={onConnect} disabled={busy}>
      {busy ? <Loader2 size={18} className="animate-spin" /> : <Wallet size={18} />} Connect Wallet
    </button>
  );
  return (
    <div className="mx-auto max-w-6xl px-5 pb-20">
      <header className="flex items-center justify-between py-6"><Logo /><TestnetBadge /></header>
      <section className="grid items-center gap-10 py-10 lg:grid-cols-2 lg:py-20">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6 }}>
          <h1 className="text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            Payments, powered by <span className="bg-gradient-to-r from-sky-400 to-violet-400 bg-clip-text text-transparent">intelligence.</span>
          </h1>
          <p className="mt-6 max-w-md text-lg text-slate-300">A payment assistant for Stellar. Describe what you want to send, review every detail, and approve it in your own wallet.</p>
          <div className="mt-8 flex flex-wrap items-center gap-4">{connect}
            <a className="text-sm text-slate-400 underline-offset-4 hover:underline" href="https://freighter.app" target="_blank" rel="noreferrer">Get Freighter</a>
          </div>
          {error && <p role="alert" className="mt-4 text-sm text-rose-300">{error}</p>}
        </motion.div>
        <Orbit />
      </section>
      <section className="grid gap-4 md:grid-cols-3">
        {features.map(([Icon, title, body]) => (
          <motion.article key={title} className="glass p-6" whileHover={{ y: -4 }}>
            <Icon className="text-sky-400" /><h2 className="mt-4 font-semibold">{title}</h2><p className="mt-2 text-sm text-slate-400">{body}</p>
          </motion.article>
        ))}
      </section>
      <section className="mt-20">
        <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(([title, body], i) => (
            <li key={title} className="glass p-5"><span className="text-sm text-violet-300">0{i + 1}</span><h3 className="mt-2 font-semibold">{title}</h3><p className="mt-1 text-sm text-slate-400">{body}</p></li>
          ))}
        </ol>
      </section>
      <section className="glass mt-20 p-7 sm:p-10">
        <ShieldCheck className="text-emerald-400" />
        <h2 className="mt-3 text-3xl font-semibold tracking-tight">You hold the keys</h2>
        <ul className="mt-5 space-y-3 text-slate-300">
          {['Stellar Pilot never asks for or stores a secret key.', 'The assistant can only prepare a payment. It cannot sign or submit one.', 'Every transaction needs your approval here and in Freighter.'].map((t) => (
            <li key={t} className="flex gap-3"><KeyRound size={18} className="mt-1 shrink-0 text-emerald-400" />{t}</li>
          ))}
        </ul>
        <div className="mt-8">{connect}</div>
      </section>
    </div>
  );
}
