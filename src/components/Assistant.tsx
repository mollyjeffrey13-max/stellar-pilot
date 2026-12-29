import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Loader2, SendHorizontal, Sparkles } from 'lucide-react';
import { fromAi, parseCommand, type Draft, type Result } from '../lib/parser.ts';
import { getAccount, getHistory } from '../lib/stellar.ts';

interface Msg { from: 'you' | 'pilot'; text: string }
export type PaymentRequest = { recipient: string; amount: string; asset: 'XLM' | 'USDC'; memo?: string };

const aiEnabled = import.meta.env.VITE_AI_ENABLED === 'true';

export default function Assistant({ address, onPayment }: { address: string; onPayment: (p: PaymentRequest) => Promise<void> }) {
  const [messages, setMessages] = useState<Msg[]>([{ from: 'pilot', text: 'Tell me what to pay, or ask for your balance or recent transactions. I prepare payments; only you can approve them.' }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const draft = useRef<Draft | null>(null);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' }); }, [messages]);
  const say = (from: Msg['from'], text: string) => setMessages((m) => [...m, { from, text }]);

  async function interpret(text: string): Promise<Result> {
    const local = parseCommand(text, draft.current);
    if (local.kind !== 'unknown' || !aiEnabled) return local;
    try {
      const r = await fetch('/api/parse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
      return r.ok ? fromAi(await r.json(), text) : local;
    } catch { return local; }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput(''); setBusy(true);
    say('you', /\bS[A-Z2-7]{55}\b/i.test(text) ? '[secret key hidden]' : text);
    try {
      const r = await interpret(text);
      draft.current = r.kind === 'clarify' ? r.draft : null;
      if (r.kind === 'clarify') say('pilot', r.message);
      else if (r.kind === 'cancel') say('pilot', 'Cancelled. Nothing was sent.');
      else if (r.kind === 'payment') {
        await onPayment(r.payment);
        say('pilot', `Prepared ${r.payment.amount} ${r.payment.asset}. Review the details and approve only if they are right.`);
      } else if (r.kind === 'balance') {
        const a = await getAccount(address);
        const xlm = `${a.xlm} XLM (${a.xlmSpendable} spendable)`;
        const usdc = a.usdc === null ? 'no USDC trustline' : `${a.usdc} USDC`;
        say('pilot', !a.funded ? 'This account is not funded on Testnet yet.' : `You have ${r.asset === 'XLM' ? xlm : r.asset === 'USDC' ? usdc : `${xlm} and ${usdc}`}.`);
      } else if (r.kind === 'history') {
        const h = (await getHistory(address)).slice(0, 5);
        say('pilot', h.length ? h.map((x) => `${x.successful ? '' : 'FAILED: '}${x.direction} ${x.amount} ${x.asset} · ${new Date(x.date).toLocaleDateString()}`).join('\n') : 'No payments on this account yet.');
      } else say('pilot', 'I did not understand. Try "Send 5 XLM to G…", "What is my balance?" or "Show recent transactions".');
    } catch (err) {
      say('pilot', (err as Error).message || 'Something went wrong. Please try again.');
    } finally { setBusy(false); }
  }

  return (
    <section id="assistant" className="glass flex h-[34rem] flex-col p-5">
      <h2 className="flex items-center gap-2 font-semibold"><Sparkles size={18} className="text-violet-300" />Payment assistant
        <span className="ml-auto text-xs font-normal text-slate-500">{aiEnabled ? 'Parser + AI fallback' : 'Built-in command parser'}</span></h2>
      <div ref={log} className="mt-4 flex-1 space-y-3 overflow-y-auto" role="log" aria-live="polite">
        {messages.map((m, i) => (
          <motion.p key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className={`w-fit max-w-[88%] whitespace-pre-line break-words rounded-2xl px-4 py-2.5 text-sm ${m.from === 'you' ? 'ml-auto bg-sky-600/80' : 'bg-white/[0.07]'}`}>{m.text}</motion.p>
        ))}
        {busy && <Loader2 className="animate-spin text-slate-400" size={18} />}
      </div>
      <form onSubmit={send} className="mt-3 flex gap-2">
        <input id="command" value={input} onChange={(e) => setInput(e.target.value)} maxLength={500} autoComplete="off" spellCheck={false}
          aria-label="Message the payment assistant" placeholder="Send 10 XLM to G…"
          className="min-w-0 flex-1 rounded-full border border-white/10 bg-black/30 px-4 text-base outline-none focus:border-sky-500" />
        <button className="btn-primary !px-3.5" aria-label="Send message" disabled={busy || !input.trim()}><SendHorizontal size={18} /></button>
      </form>
    </section>
  );
}
