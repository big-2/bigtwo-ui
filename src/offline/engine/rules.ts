/** Big Two hands as numbers: a card is rank * 4 + suit, and a move is a sorted list of cards. No cards is a pass. */
export type Move = readonly number[];

export const ACE = 11;
export const TWO = 12;
const STRAIGHT = 3, FLUSH = 4, FULL_HOUSE = 5, FOUR_KIND = 6, STRAIGHT_FLUSH = 7;

/** Ranks of every straight, sorted, with the rank that decides its strength. */
export const STRAIGHTS: { ranks: number[]; high: number }[] = [
    ...Array.from({ length: 8 }, (_, low) => ({ ranks: [0, 1, 2, 3, 4].map((i) => low + i), high: low + 4 })),
    { ranks: [0, 1, 2, ACE, TWO], high: 2 },
    { ranks: [0, 1, 2, 3, TWO], high: 3 },
];

export const rankOf = (card: number) => card >> 2;
export const compareMoves = (a: Move, b: Move) => {
    for (let i = 0; i < a.length && i < b.length; i++) {
        if (a[i] !== b[i]) return a[i] - b[i];
    }
    return a.length - b.length;
};
export const sameMove = (a: Move, b: Move) => a.length === b.length && a.every((card, i) => card === b[i]);

/** Strength of a five-card hand, higher beats lower. -1 if the sorted cards do not make one. */
export const fiveKey = (move: Move): number => {
    const suit = move[0] & 3;
    const flush = move.every((card) => (card & 3) === suit);
    const [a, b, c, d, e] = move.map(rankOf);
    if (a === b && d === e && (b === c || c === d)) {
        return FULL_HOUSE * 1000 + c;
    }
    if (b === c && c === d && (a === b || d === e)) {
        return FOUR_KIND * 1000 + c;
    }
    let top = -1;
    if (a < b && b < c && c < d && d < e) {
        if (e - a === 4 && e < TWO) top = e;
        else if (a === 0 && b === 1 && c === 2 && e === TWO) top = d === ACE ? 2 : d === 3 ? 3 : -1;
    }
    if (top >= 0) {
        return flush ? STRAIGHT_FLUSH * 1000 + suit * 13 + top : STRAIGHT * 1000 + move.find((card) => rankOf(card) === top)!;
    }
    return flush ? FLUSH * 1000 + suit * 13 + e : -1;
};

/** Strength among moves of one size. -1 if the sorted cards are not a hand. */
export const moveKey = (move: Move): number => {
    if (move.length === 5) return fiveKey(move);
    if (move.length < 1 || move.length > 3 || rankOf(move[0]) !== rankOf(move[move.length - 1])) return -1;
    return move[move.length - 1];
};

export const beats = (move: Move, last: Move | null) =>
    moveKey(move) >= 0 && (!last || (move.length === last.length && moveKey(move) > moveKey(last)));

/** Every legal move, passing first. `opening` is the first move of a game, which must use the lowest card. */
export const legalMoves = (hand: readonly number[], last: Move | null, opening: boolean): Move[] => {
    const moves: Move[] = last ? [[]] : [];
    for (const size of last ? [last.length] : [1, 2, 3, 5]) {
        const pick = (start: number, picked: number[]) => {
            if (picked.length === size) {
                if ((!opening || picked.includes(0)) && beats(picked, last)) moves.push([...picked]);
                return;
            }
            for (let i = start; i <= hand.length - (size - picked.length); i++) {
                picked.push(hand[i]);
                pick(i + 1, picked);
                picked.pop();
            }
        };
        pick(0, []);
    }
    return moves;
};

/** A small representative set of five-card hands, weakest first (not every suit variant). */
export const fiveCardOptions = (hand: readonly number[]): Move[] => {
    if (hand.length < 5) return [];
    const byRank: number[][] = Array.from({ length: 13 }, () => []);
    const bySuit: number[][] = [[], [], [], []];
    for (const card of hand) {
        byRank[card >> 2].push(card);
        bySuit[card & 3].push(card);
    }
    const out: number[][] = [];
    for (const { ranks, high } of STRAIGHTS) {
        if (ranks.some((rank) => !byRank[rank].length)) continue;
        const lowest = ranks.map((rank) => byRank[rank][0]);
        out.push(lowest);
        // The top card's suit breaks ties, so offer the strongest too.
        if (high >= 4 && byRank[high].length > 1) out.push([...lowest.slice(0, 4), byRank[high].at(-1)!]);
    }
    for (const suited of bySuit) {
        if (suited.length >= 5) out.push(suited.slice(0, 5));
        if (suited.length > 5) out.push(suited.slice(-5));
    }
    byRank.forEach((cards, rank) => {
        if (cards.length < 3) return;
        const pair = byRank.find((other, r) => r !== rank && other.length >= 2);
        if (pair) out.push([...cards.slice(0, 3), ...pair.slice(0, 2)]);
        const kicker = hand.find((card) => card >> 2 !== rank);
        if (cards.length === 4 && kicker !== undefined) out.push([...cards, kicker]);
    });
    const sorted = out
        .map((move) => move.sort((a, b) => a - b))
        .map((move) => ({ move, key: fiveKey(move) }))
        .sort((a, b) => a.key - b.key || compareMoves(a.move, b.move));
    return sorted.filter((option, i) => i === 0 || !sameMove(option.move, sorted[i - 1].move)).map(({ move }) => move);
};
