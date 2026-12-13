const TONES = {
  gray: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  blue: 'bg-[#EAF6EB] text-[#1A6E1A] dark:bg-[#1B2A1C]/70 dark:text-[#78C67E]',
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  red: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  purple: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
};

export function Badge({ tone = 'gray', className = '', children }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone] ?? TONES.gray} ${className}`}
    >
      {children}
    </span>
  );
}
