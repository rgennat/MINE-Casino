import { Spade } from 'lucide-react';

export default function Brand({ size = 'md' }) {
  const big = size === 'lg';
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className={`inline-flex items-center justify-center rounded-lg bg-gold text-[#17130a] ${big ? 'h-12 w-12' : 'h-8 w-8'}`} aria-hidden="true">
        <Spade size={big ? 26 : 18} strokeWidth={2.25} fill="currentColor" />
      </span>
      <span className={`heading leading-none ${big ? 'text-4xl sm:text-5xl' : 'text-lg sm:text-xl'}`}>
        MINE <span className="text-gold">Casino</span>
      </span>
    </span>
  );
}
