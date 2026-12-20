import { shuffle } from '../rng.js';

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = ['S', 'H', 'D', 'C'];

export function buildShoe(decks = 6) {
  const shoe = [];
  for (let d = 0; d < decks; d++) for (const s of SUITS) for (const r of RANKS) shoe.push({ r, s });
  return shuffle(shoe);
}

export function cardValue(card) {
  if (card.r === 'A') return 11;
  if (card.r === 'K' || card.r === 'Q' || card.r === 'J') return 10;
  return Number(card.r);
}

/** Best total for a hand, counting aces as 1 where needed. */
export function handValue(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += cardValue(c);
    if (c.r === 'A') aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}

export function isNatural(cards) {
  return cards.length === 2 && handValue(cards).total === 21;
}

/** Pairs split on matching value, so any two 10-value cards (e.g. K + 10) qualify. */
export function canSplitCards(cards) {
  return cards.length === 2 && cardValue(cards[0]) === cardValue(cards[1]);
}

/** Dealer stands on all 17s, including soft 17. */
export function dealerShouldHit(cards) {
  return handValue(cards).total < 17;
}

/**
 * Settle one player hand against the dealer.
 * hand: { cards, bet, natural (unsplit two-card 21) }
 * Returns { outcome: 'blackjack'|'win'|'push'|'lose'|'bust', returned } where returned includes the stake.
 */
export function settleHand(hand, dealerCards) {
  const player = handValue(hand.cards).total;
  const dealer = handValue(dealerCards).total;
  const dealerNatural = isNatural(dealerCards);
  if (player > 21) return { outcome: 'bust', returned: 0 };
  if (hand.natural) {
    if (dealerNatural) return { outcome: 'push', returned: hand.bet };
    return { outcome: 'blackjack', returned: hand.bet + Math.floor(hand.bet * 1.5) };
  }
  if (dealerNatural) return { outcome: 'lose', returned: 0 };
  if (dealer > 21 || player > dealer) return { outcome: 'win', returned: hand.bet * 2 };
  if (player === dealer) return { outcome: 'push', returned: hand.bet };
  return { outcome: 'lose', returned: 0 };
}

/** Insurance pays 2:1 when the dealer has blackjack; otherwise it is lost. */
export function settleInsurance(amount, dealerHasBlackjack) {
  return dealerHasBlackjack ? amount * 3 : 0;
}

export function maxInsurance(originalBet) {
  return Math.floor(originalBet / 2);
}
