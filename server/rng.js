import { randomInt } from 'node:crypto';

export function rollDie() {
  return randomInt(1, 7);
}

export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pick(str) {
  return str[randomInt(0, str.length)];
}

export { randomInt };
