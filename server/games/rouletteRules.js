export const WHEEL_SEQUENCE = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18,
  29, 7, 28, 12, 35, 3, 26,
];

export const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export function numberColor(n) {
  if (n === 0) return 'green';
  return RED_NUMBERS.has(n) ? 'red' : 'black';
}

export const BET_TYPES = {
  straight: { odds: 35, label: (v) => `${v}` },
  red: { odds: 1, label: () => 'Red' },
  black: { odds: 1, label: () => 'Black' },
  even: { odds: 1, label: () => 'Even' },
  odd: { odds: 1, label: () => 'Odd' },
  low: { odds: 1, label: () => '1–18' },
  high: { odds: 1, label: () => '19–36' },
  dozen: { odds: 2, label: (v) => ['1st 12', '2nd 12', '3rd 12'][v - 1] },
  column: { odds: 2, label: (v) => `Col ${v}` },
};

export function isValidBet(type, value) {
  if (!BET_TYPES[type]) return false;
  if (type === 'straight') return Number.isInteger(value) && value >= 0 && value <= 36;
  if (type === 'dozen' || type === 'column') return [1, 2, 3].includes(value);
  return value === undefined || value === null;
}

export function betKey(type, value) {
  return value === undefined || value === null ? type : `${type}:${value}`;
}

export function betLabel(type, value) {
  return BET_TYPES[type].label(value);
}

export function betWins(type, value, n) {
  if (type === 'straight') return n === value;
  if (n === 0) return false;
  switch (type) {
    case 'red':
      return RED_NUMBERS.has(n);
    case 'black':
      return !RED_NUMBERS.has(n);
    case 'even':
      return n % 2 === 0;
    case 'odd':
      return n % 2 === 1;
    case 'low':
      return n >= 1 && n <= 18;
    case 'high':
      return n >= 19 && n <= 36;
    case 'dozen':
      return Math.ceil(n / 12) === value;
    case 'column':
      return ((n - 1) % 3) + 1 === value;
    default:
      return false;
  }
}

/** Total returned to the player for a bet (stake + winnings), 0 on a loss. */
export function betReturn(type, value, amount, n) {
  return betWins(type, value, n) ? amount * (BET_TYPES[type].odds + 1) : 0;
}

/** Settle a list of bets against a result. Returns per-player { wagered, returned, net, hits35 }. */
export function settleRoulette(bets, n) {
  const byPlayer = {};
  for (const b of bets) {
    const p = (byPlayer[b.playerId] ||= { wagered: 0, returned: 0, net: 0, straightHit: false, labels: [] });
    const ret = betReturn(b.type, b.value, b.amount, n);
    p.wagered += b.amount;
    p.returned += ret;
    p.labels.push(`${betLabel(b.type, b.value)} ${b.amount}`);
    if (ret > 0 && b.type === 'straight') p.straightHit = true;
  }
  for (const p of Object.values(byPlayer)) p.net = p.returned - p.wagered;
  return byPlayer;
}
