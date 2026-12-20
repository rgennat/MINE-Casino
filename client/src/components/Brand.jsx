import { Spade } from 'lucide-react';

const SIZES = {
  sm: { gap: 'gap-1.5', box: 'h-7 w-7 rounded-md', icon: 15, text: 'text-[15px]' },
  md: { gap: 'gap-2.5', box: 'h-8 w-8 rounded-lg', icon: 18, text: 'text-lg sm:text-xl' },
  lg: { gap: 'gap-2.5', box: 'h-12 w-12 rounded-lg', icon: 26, text: 'text-4xl sm:text-5xl' },
};

export default function Brand({ size = 'md' }) {
  const s = SIZES[size] || SIZES.md;
  return (
    <span className={`inline-flex shrink-0 items-center ${s.gap}`}>
      <span className={`inline-flex items-center justify-center bg-gold text-[#17130a] ${s.box}`} aria-hidden="true">
        <Spade size={s.icon} strokeWidth={2.25} fill="currentColor" />
      </span>
      <span className={`heading whitespace-nowrap leading-none ${s.text}`}>
        MINE <span className="text-gold">Casino</span>
      </span>
    </span>
  );
}
