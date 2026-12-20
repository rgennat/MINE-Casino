import { randomInt } from './rng.js';

const QUIPS = {
  rouletteOpen: [
    'Place your bets, high rollers. The wheel is hungry.',
    'Fresh felt, fresh spin. Chips down, please!',
    'The croupier polishes the ivory ball. Bets open.',
  ],
  rouletteClose: ['No more bets! The ball is in flight…', 'Rien ne va plus! Hands off the felt.', 'Ball away — fingers crossed, darlings.'],
  rouletteStraight: ['Straight up! The house is sweating.', 'A 35-to-1 bullseye! Somebody call security (kidding).'],
  bjOpen: ['Cards are shuffled and the dealer is smirking. Bets open.', 'Pull up a stool — blackjack is dealing.', 'Six decks, one dealer, zero mercy. Place your bets.'],
  bjAce: ['Dealer peeks nervously at an Ace…', 'An Ace on top. Insurance, anyone?', 'The dealer flashes an Ace and a poker face.'],
  bjDealerBj: ['Dealer has Blackjack! The house collects.', 'Blackjack for the house. Ouch.'],
  bjNoBj: ['Nobody home! Insurance collected, play on.', 'Dealer checks… no Blackjack. Carry on!'],
  bjBust: ['Dealer busts! Drinks are on the house (metaphorically).', 'Too many cards for the dealer — everybody standing wins!'],
  bjPlayerBj: ['Blackjack! Pure class.', 'Natural 21 — the pit boss tips their hat.'],
  crapsOpen: ['Dice are hot and the rail is buzzing. Coming out!', 'New shooter, fresh dice. Get on the line!'],
  crapsPoint: ['Winner winner! Point made — hot shooter on the felt!', 'They hit it! The rail goes wild.'],
  crapsSevenOut: ['Seven out, line away. New shooter coming up.', 'Seven out! The dice want a fresh hand.'],
  crapsDodge: ['Someone just dodged a 7-out!', 'Phew — close to a seven, but the shooter lives on.'],
  crapsYo: ['Yo-leven! Front-line winner.', 'Eleven on the come-out — yo!'],
  crapsCraps: ['Craps! The bar collects.', 'Snake eyes on the felt… the don\'t side grins.'],
  hotShooter: ['Hot shooter on the felt!', 'This shooter is on fire — mind the rail!'],
  showdown: ['FINAL SHOWDOWN — NO MAX BETS! Leave it all on the felt.'],
  podium: ['Lights up! The night is over — to the podium!'],
};

export function quip(kind) {
  const list = QUIPS[kind];
  return list[randomInt(0, list.length)];
}
