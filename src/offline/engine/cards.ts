import type { Move } from "./rules";

// The server's spelling of a card, such as "TS": rank then suit.
const RANKS = "3456789TJQKA2";
const SUITS = "DCHS";

export const toCode = (card: number) => RANKS[card >> 2] + SUITS[card & 3];
export const toCodes = (cards: Move) => cards.map(toCode);
/** Sorted numbers for the cards, or null if any is not a card. */
export const fromCodes = (codes: readonly string[]): number[] | null => {
    const cards = codes.map((code) => {
        const rank = RANKS.indexOf(code[0]);
        const suit = SUITS.indexOf(code[1]);
        return code.length === 2 && rank >= 0 && suit >= 0 ? rank * 4 + suit : -1;
    });
    return cards.includes(-1) ? null : cards.sort((a, b) => a - b);
};
