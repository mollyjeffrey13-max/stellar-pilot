import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, Loader2, LogOut, Plus, RefreshCw, Send } from 'lucide-react';
import Landing from './components/Landing.tsx';
import Assistant, { type PaymentRequest } from './components/Assistant.tsx';
import History from './components/History.tsx';
import Confirm from './components/Confirm.tsx';
import { CopyButton, Logo, TestnetBadge } from './components/ui.tsx';
import { getAccount, getHistory, lookup, preparePayment, prepareTrustline, type Account, type Activity, type Prepared } from './lib/stellar.ts';
import { connectWallet, currentAddress } from './lib/wallet.ts';
import { pending } from './lib/pending.ts';
import { explorerAccount, explorerTx } from './lib/config.ts';

export default function App() {
  const [address, setAddress] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');
  const [account, setAccount] = useState<Account | null>(null);
  const [history, setHistory] = useState<Activity[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [dataError, setDataError] = useState('');
  const [notice, setNotice] = useState('');
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [preparing, setPreparing] = useState(false);
  const latest = useRef('');

  async function connect() {
    setConnecting(true); setError('');
    try { const a = await connectWallet(); latest.current = a; setAddress(a); }
    catch (e) { setError((e as Error).message); }
    finally { setConnecting(false); }
  }
  function disconnect() { latest.current = ''; setAddress(''); setAccount(null); setHistory(null); setPrepared(null); setNotice(''); }

  const refresh = useCallback(async () => {
    const id = latest.current;
    if (!id) return;
    setLoading(true); setDataError('');
    try {
      const [a, h] = await Promise.all([getAccount(id), getHistory(id)]);
      if (latest.current === id) { setAccount(a); setHistory(h); }
    } catch { setDataError('Could not reach Stellar Horizon. Check your connection and refresh.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (address) void refresh(); }, [address, refresh]);

  // Drop the session if the wallet account changes.
  useEffect(() => {
    if (!address) return;
    const timer = setInterval(async () => {
      const now = await currentAddress().catch(() => null);
      if (now && now !== latest.current) { disconnect(); setError('Your Freighter account changed. Please connect again.'); }
    }, 3000);
    return () => clearInterval(timer);
  }, [address]);

  /** Throws with a readable message; the caller decides where to show it. */
  async function ensureNothingPending() {
    const p = pending.get();
    if (!p) return;
    const found = await lookup(p.hash);
    if (found === 'missing' && Date.now() / 1000 < p.maxTime + 30)
      throw new Error(`An earlier transaction (${p.hash.slice(0, 10)}…) is still unconfirmed. Wait a few minutes before paying again.`);
    pending.clear();
  }

  async function prepare(build: () => Promise<Prepared>) {
    if (preparing || prepared) throw new Error('Finish or cancel the current payment first.');
    setPreparing(true);
    try { await ensureNothingPending(); setPrepared(await build()); }
    finally { setPreparing(false); }
  }
  const onPayment = (p: PaymentRequest) => prepare(() => preparePayment(address, p));
  const addUsdc = () => { setNotice(''); prepare(() => prepareTrustline(address)).catch((e) => setNotice(e.message)); };

  if (!address) return <Landing onConnect={connect} busy={connecting} error={error} />;

  const waiting = pending.get();
  const card = (label: string, value: string, note: string) => (
    <div className="glass p-5">
      <p className="text-sm text-slate-400">{label}</p>
      {account ? <p className="mt-2 break-all text-3xl font-semibold tabular-nums">{value}</p> : <div className="mt-2 h-9 animate-pulse rounded-lg bg-white/10" />}
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </div>
  );

  return (
    <motion.main className="mx-auto max-w-6xl px-4 pb-16" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <header className="flex flex-wrap items-center justify-between gap-3 py-5">
        <Logo />
        <div className="flex items-center gap-2"><TestnetBadge /><button className="btn-ghost !px-3 !py-1.5" onClick={disconnect}><LogOut size={14} />Disconnect</button></div>
      </header>
      <div className="glass flex items-start gap-3 p-4">
        <p className="min-w-0 flex-1 break-all font-mono text-xs sm:text-sm">{address}</p>
        <CopyButton text={address} />
        <a aria-label="View account on explorer" className="text-slate-400 hover:text-white" href={explorerAccount(address)} target="_blank" rel="noreferrer"><ExternalLink size={16} /></a>
      </div>
      {account && !account.funded && (
        <p className="mt-4 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-4 text-sm">This account does not exist on Testnet yet.{' '}
          <a className="font-semibold underline" href={`https://friendbot.stellar.org?addr=${address}`} target="_blank" rel="noreferrer">Fund it with Friendbot</a>, then refresh.</p>
      )}
      {waiting && <p className="mt-4 text-sm text-amber-200">Unconfirmed transaction: <a className="underline" href={explorerTx(waiting.hash)} target="_blank" rel="noreferrer">check its status</a>.</p>}
      {dataError && <p role="alert" className="mt-4 text-sm text-rose-300">{dataError}</p>}
      {notice && <p role="alert" className="mt-4 text-sm text-rose-300">{notice}</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {card('XLM balance', account?.xlm ?? '', account ? `${account.xlmSpendable} spendable after reserve` : '')}
        {card('USDC balance', account?.usdc ?? 'Not added', 'Circle Testnet USDC')}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button className="btn-primary" onClick={() => { const el = document.getElementById('command') as HTMLInputElement; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.focus({ preventScroll: true }); }}><Send size={16} />Send payment</button>
        <button className="btn-ghost" onClick={refresh} disabled={loading}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} />Refresh</button>
        {account?.funded && account.usdc === null && <button className="btn-ghost" onClick={addUsdc} disabled={preparing}>{preparing ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}Add USDC</button>}
        {account?.usdc != null && <a className="btn-ghost" href="https://faucet.circle.com" target="_blank" rel="noreferrer">Get test USDC<ExternalLink size={14} /></a>}
      </div>
      <div className="mt-6 grid grid-cols-1 items-start gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Assistant key={address} address={address} onPayment={onPayment} />
        <History items={history} loading={loading} error={dataError} />
      </div>
      {prepared && <Confirm prepared={prepared} onClose={() => setPrepared(null)} onSettled={() => void refresh()} />}
    </motion.main>
  );
}
