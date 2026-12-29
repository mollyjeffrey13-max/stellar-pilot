import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy } from 'lucide-react';

export const Logo = () => (
  <div className="flex items-center gap-2.5">
    <img src="/logo.svg" alt="" className="h-9 w-9" />
    <span className="text-sm font-semibold tracking-[0.22em]">STELLAR PILOT</span>
  </div>
);

export const TestnetBadge = () => (
  <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-xs font-bold tracking-widest text-amber-200">TESTNET</span>
);

export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button aria-label="Copy address" className="cursor-pointer text-slate-400 hover:text-white"
      onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }, () => {})}>
      {done ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
    </button>
  );
}

export function Orbit() {
  return (
    <div aria-hidden className="relative mx-auto aspect-square w-full max-w-md">
      {[100, 74, 48].map((size, i) => (
        <motion.div key={size} className="absolute rounded-full border border-white/10"
          style={{ width: `${size}%`, height: `${size}%`, left: `${(100 - size) / 2}%`, top: `${(100 - size) / 2}%` }}
          animate={{ rotate: i % 2 ? -360 : 360 }} transition={{ duration: 22 + i * 9, ease: 'linear', repeat: Infinity }}>
          <span className="absolute -top-1.5 left-1/2 h-3 w-3 rounded-full bg-sky-400 shadow-[0_0_24px_6px_rgb(56_163_255/.5)]" />
        </motion.div>
      ))}
      <motion.img src="/logo.svg" alt="" className="absolute left-[36%] top-[36%] w-[28%] drop-shadow-[0_0_50px_rgb(124_58_237/.7)]"
        animate={{ scale: [1, 1.07, 1] }} transition={{ duration: 4, repeat: Infinity }} />
    </div>
  );
}
