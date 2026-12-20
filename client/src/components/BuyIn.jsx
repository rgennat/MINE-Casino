import { useState } from 'react';
import { Clock, Coins } from 'lucide-react';
import { fmt } from './ui.jsx';

/** Shown to a player under the minimum bet. Buy-ins are automatic but only land between rounds, and never while bets are live. */
export default function BuyInBar({ state, me, send }) {
  const [busy, setBusy] = useState(false);
  if (!me.canRebuy && !me.rebuyRequested) return null;
  const chips = fmt(state.rebuyChips);
  const left = state.settings.maxRebuys - (me.buyIns - 1);

  let note;
  if (me.rebuyRequested) note = `Buy-in approved — your ${chips} chips land as soon as this round ends.`;
  else if (me.activeBet > 0) note = `You have ${fmt(me.activeBet)} chips riding. You can buy in once those bets settle.`;
  else if (state.roundInProgress) note = `You're under ${state.minBet} chips. Buy in now and the chips land when this round ends.`;
  else note = `You're under ${state.minBet} chips. Buy-ins are approved instantly.`;

  async function buyIn() {
    setBusy(true);
    await send('rebuy:request');
    setBusy(false);
  }

  return (
    <div className="anim-in mx-auto mt-3 flex w-full max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-gold bg-gold-soft px-3 py-2" role="status" data-testid="buyin-bar">
      {me.rebuyRequested ? <Clock size={18} className="shrink-0 text-gold" aria-hidden="true" /> : <Coins size={18} className="shrink-0 text-gold" aria-hidden="true" />}
      <p className="min-w-0 flex-1 text-sm text-ink">
        {note} <span className="text-ink-muted">({left} buy-in{left === 1 ? '' : 's'} left)</span>
      </p>
      {me.rebuyRequested ? (
        <span className="badge shrink-0 py-1 text-gold">Pending</span>
      ) : (
        <button type="button" className="btn btn-primary shrink-0 px-4" disabled={busy || me.activeBet > 0} onClick={buyIn}>
          Buy in +{chips}
        </button>
      )}
    </div>
  );
}
