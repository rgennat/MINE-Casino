export const POINT_NUMBERS = [4, 5, 6, 8, 9, 10];
export const HARDWAY_NUMBERS = [4, 6, 8, 10];

const PLACE_ODDS = { 4: [9, 5], 10: [9, 5], 5: [7, 5], 9: [7, 5], 6: [7, 6], 8: [7, 6] };
const HARD_ODDS = { 4: 7, 10: 7, 6: 9, 8: 9 };

export function placeWinnings(number, amount) {
  const [num, den] = PLACE_ODDS[number];
  return Math.floor((amount * num) / den);
}

export function hardWinnings(number, amount) {
  return amount * HARD_ODDS[number];
}

export function betLabel(bet) {
  switch (bet.type) {
    case 'pass':
      return 'Pass Line';
    case 'dontPass':
      return "Don't Pass";
    case 'come':
      return bet.number ? `Come ${bet.number}` : 'Come';
    case 'dontCome':
      return bet.number ? `Don't Come ${bet.number}` : "Don't Come";
    case 'place':
      return `Place ${bet.number}`;
    case 'field':
      return 'Field';
    case 'any7':
      return 'Any 7';
    case 'hard':
      return `Hard ${bet.number}`;
    default:
      return bet.type;
  }
}

/**
 * Whether a new bet may be placed given the puck. Returns an error string or null.
 */
export function validateNewBet(type, number, point) {
  switch (type) {
    case 'pass':
    case 'dontPass':
      return point === null ? null : 'Line bets go down on the come-out roll only.';
    case 'come':
    case 'dontCome':
      return point !== null ? null : 'Come bets open once a point is set. Use the Pass Line now.';
    case 'place':
      return POINT_NUMBERS.includes(number) ? null : 'Pick a place number.';
    case 'hard':
      return HARDWAY_NUMBERS.includes(number) ? null : 'Pick a hardway.';
    case 'field':
    case 'any7':
      return null;
    default:
      return 'Unknown bet.';
  }
}

/** Bets a player may take back down. Contract bets (line/come once moved) stay. */
export function isRemovable(bet, point) {
  if (bet.type === 'place' || bet.type === 'field' || bet.type === 'any7' || bet.type === 'hard') return true;
  if ((bet.type === 'pass' || bet.type === 'dontPass') && point === null) return true;
  return false;
}

/**
 * Resolve a roll. Pure: does not mutate inputs.
 * Returns { point, bets, results, pointMade, sevenOut, newPoint }.
 * results[].returned is what goes back to the player's wallet this roll
 * (stake + winnings for bets that come down; winnings only for bets that stay up).
 */
export function resolveRoll(point, bets, dice) {
  const [d1, d2] = dice;
  const sum = d1 + d2;
  const isHard = d1 === d2;
  const comeOut = point === null;
  const results = [];
  const remaining = [];

  const settle = (bet, outcome, returned, stays = false, label = betLabel(bet)) => {
    results.push({ betId: bet.id, playerId: bet.playerId, type: bet.type, number: bet.number ?? null, amount: bet.amount, outcome, returned, label });
    if (stays) remaining.push({ ...bet });
  };

  for (const bet of bets) {
    switch (bet.type) {
      case 'pass':
        if (comeOut) {
          if (sum === 7 || sum === 11) settle(bet, 'win', bet.amount * 2);
          else if (sum === 2 || sum === 3 || sum === 12) settle(bet, 'lose', 0);
          else remaining.push({ ...bet });
        } else if (sum === point) settle(bet, 'win', bet.amount * 2);
        else if (sum === 7) settle(bet, 'lose', 0);
        else remaining.push({ ...bet });
        break;
      case 'dontPass':
        if (comeOut) {
          if (sum === 2 || sum === 3) settle(bet, 'win', bet.amount * 2);
          else if (sum === 12) settle(bet, 'push', bet.amount);
          else if (sum === 7 || sum === 11) settle(bet, 'lose', 0);
          else remaining.push({ ...bet });
        } else if (sum === 7) settle(bet, 'win', bet.amount * 2);
        else if (sum === point) settle(bet, 'lose', 0);
        else remaining.push({ ...bet });
        break;
      case 'come':
        if (!bet.number) {
          if (sum === 7 || sum === 11) settle(bet, 'win', bet.amount * 2);
          else if (sum === 2 || sum === 3 || sum === 12) settle(bet, 'lose', 0);
          else {
            const moved = { ...bet, number: sum };
            results.push({ betId: bet.id, playerId: bet.playerId, type: bet.type, number: sum, amount: bet.amount, outcome: 'move', returned: 0, label: betLabel(moved) });
            remaining.push(moved);
          }
        } else if (sum === bet.number) settle(bet, 'win', bet.amount * 2);
        else if (sum === 7) settle(bet, 'lose', 0);
        else remaining.push({ ...bet });
        break;
      case 'dontCome':
        if (!bet.number) {
          if (sum === 2 || sum === 3) settle(bet, 'win', bet.amount * 2);
          else if (sum === 12) settle(bet, 'push', bet.amount);
          else if (sum === 7 || sum === 11) settle(bet, 'lose', 0);
          else {
            const moved = { ...bet, number: sum };
            results.push({ betId: bet.id, playerId: bet.playerId, type: bet.type, number: sum, amount: bet.amount, outcome: 'move', returned: 0, label: betLabel(moved) });
            remaining.push(moved);
          }
        } else if (sum === 7) settle(bet, 'win', bet.amount * 2);
        else if (sum === bet.number) settle(bet, 'lose', 0);
        else remaining.push({ ...bet });
        break;
      case 'place':
        if (comeOut) remaining.push({ ...bet });
        else if (sum === bet.number) settle(bet, 'win', placeWinnings(bet.number, bet.amount), true);
        else if (sum === 7) settle(bet, 'lose', 0);
        else remaining.push({ ...bet });
        break;
      case 'field':
        if (sum === 2) settle(bet, 'win', bet.amount * 3);
        else if (sum === 12) settle(bet, 'win', bet.amount * 4);
        else if ([3, 4, 9, 10, 11].includes(sum)) settle(bet, 'win', bet.amount * 2);
        else settle(bet, 'lose', 0);
        break;
      case 'any7':
        if (sum === 7) settle(bet, 'win', bet.amount * 5);
        else settle(bet, 'lose', 0);
        break;
      case 'hard':
        if (comeOut) remaining.push({ ...bet });
        else if (sum === bet.number && isHard) settle(bet, 'win', hardWinnings(bet.number, bet.amount), true);
        else if (sum === 7 || sum === bet.number) settle(bet, 'lose', 0);
        else remaining.push({ ...bet });
        break;
      default:
        remaining.push({ ...bet });
    }
  }

  let newPoint = point;
  let pointMade = false;
  let sevenOut = false;
  if (comeOut) {
    if (POINT_NUMBERS.includes(sum)) newPoint = sum;
  } else if (sum === point) {
    pointMade = true;
    newPoint = null;
  } else if (sum === 7) {
    sevenOut = true;
    newPoint = null;
  }

  return { point: newPoint, bets: remaining, results, pointMade, sevenOut, sum, isHard };
}
