/**
 * Big Two hand rules, used for hints and to enable the Play button.
 *
 * These mirror `Hand` in the server (src/game/cards/hands.rs). The server stays
 * the authority on every move, so change both together.
 */

const RANKS = "3456789TJQKA2";
const SUITS = "DCHS";
const LOWEST_CARD = "3D";

const rankOf = (card: string) => RANKS.indexOf(card[0]);
const suitOf = (card: string) => SUITS.indexOf(card[1]);
const cardValue = (card: string) => rankOf(card) * 4 + suitOf(card);

const RANK_NAMES: Record<string, string> = { T: "10", J: "Jack", Q: "Queen", K: "King", A: "Ace" };
const SUIT_NAMES: Record<string, string> = { D: "diamonds", C: "clubs", H: "hearts", S: "spades" };

const rankName = (card: string) => RANK_NAMES[card[0]] ?? card[0];
export const cardName = (card: string) => `${rankName(card)} of ${SUIT_NAMES[card[1]]}`;

/** Straights in Big Two rank order, paired with the rank that decides their strength. */
const STRAIGHTS: Array<{ ranks: string; high: string }> = [
    { ranks: "345A2", high: "5" },
    { ranks: "34562", high: "6" },
    ...Array.from({ length: 8 }, (_, start) => ({
        ranks: RANKS.slice(start, start + 5),
        high: RANKS[start + 4],
    })),
];

export interface HandReading {
    size: number;
    /** Five-card category, from straight (0) to straight flush (4). 0 for other sizes. */
    category: number;
    /** Strength within the category. */
    strength: number;
    name: string;
}

export const sortByRank = (cards: string[]) => [...cards].sort((a, b) => cardValue(a) - cardValue(b));

export const sortBySuit = (cards: string[]) =>
    [...cards].sort((a, b) => suitOf(a) - suitOf(b) || rankOf(a) - rankOf(b));

const groupByRank = (cards: string[]): string[][] => {
    const groups = new Map<string, string[]>();
    for (const card of sortByRank(cards)) {
        groups.set(card[0], [...(groups.get(card[0]) ?? []), card]);
    }
    return [...groups.values()];
};

/** Works out which hand the cards make, or null if they do not make one. */
export const readHand = (cards: string[]): HandReading | null => {
    const sorted = sortByRank(cards);
    const size = sorted.length;
    const top = sorted[size - 1];
    const groups = groupByRank(sorted);

    if (size >= 1 && size <= 3 && groups.length === 1) {
        const name = [rankName(top), `pair of ${rankName(top)}s`, `three ${rankName(top)}s`][size - 1];
        return { size, category: 0, strength: cardValue(top), name };
    }
    if (size !== 5) {
        return null;
    }

    const isFlush = sorted.every((card) => card[1] === top[1]);
    const ranks = sorted.map((card) => card[0]).join("");
    const straight = STRAIGHTS.find((candidate) => candidate.ranks === ranks);
    const straightTop = straight && sorted.find((card) => card[0] === straight.high);
    const largest = groups.reduce((best, group) => (group.length > best.length ? group : best));

    if (straightTop && isFlush) {
        const strength = suitOf(straightTop) * 100 + cardValue(straightTop);
        return { size, category: 4, strength, name: "straight flush" };
    }
    if (largest.length === 4) {
        return { size, category: 3, strength: rankOf(largest[0]), name: "four of a kind" };
    }
    if (largest.length === 3 && groups.length === 2) {
        return { size, category: 2, strength: rankOf(largest[0]), name: "full house" };
    }
    if (isFlush) {
        return { size, category: 1, strength: suitOf(top) * 100 + cardValue(top), name: "flush" };
    }
    if (straightTop) {
        const name = `straight to ${rankName(straightTop)}`;
        return { size, category: 0, strength: cardValue(straightTop), name };
    }
    return null;
};

/** Whether `hand` may be played on `table`. A clear table (null) accepts any hand. */
export const beats = (hand: HandReading | null, table: HandReading | null): boolean => {
    if (!hand) {
        return false;
    }
    if (!table) {
        return true;
    }
    if (hand.size !== table.size) {
        return false;
    }
    return hand.category === table.category
        ? hand.strength > table.strength
        : hand.category > table.category;
};

/** "a pair of 9s", "three 4s", "a straight to 9", "an Ace" */
export const withArticle = (hand: HandReading): string => {
    if (/^(three|four) /.test(hand.name)) {
        return hand.name;
    }
    return `${/^(Ace|8)/.test(hand.name) ? "an" : "a"} ${hand.name}`;
};

const fiveCardCandidates = (cards: string[]): string[][] => {
    const groups = groupByRank(cards);
    const candidates: string[][] = [];

    // Low cards first, and every choice for the card that decides the comparison,
    // so that a hand that only wins on suit is still found.
    const addStraights = (pool: string[][]) => {
        for (const { ranks, high } of STRAIGHTS) {
            const parts = [...ranks].map((rank) => pool.find((group) => group[0][0] === rank));
            if (parts.some((part) => !part)) {
                continue;
            }
            const highCards = parts[ranks.indexOf(high)]!;
            for (const highCard of highCards) {
                candidates.push(parts.map((part) => (part![0][0] === high ? highCard : part![0])));
            }
        }
    };
    addStraights(groups);

    for (const suit of SUITS) {
        const suited = sortByRank(cards.filter((card) => card[1] === suit));
        for (let top = 4; top < suited.length; top++) {
            candidates.push([...suited.slice(0, 4), suited[top]]);
        }
        addStraights(groupByRank(suited));
    }

    for (const group of groups) {
        const others = groups.filter((other) => other !== group);
        const pair = others.find((other) => other.length === 2) ?? others.find((other) => other.length > 2);
        if (group.length >= 3 && pair) {
            candidates.push([...group.slice(0, 3), ...pair.slice(0, 2)]);
        }
        const kicker = others.find((other) => other.length === 1) ?? others[0];
        if (group.length === 4 && kicker) {
            candidates.push([...group, kicker[0]]);
        }
    }

    return candidates;
};

/**
 * Hands worth offering as one-tap picks, weakest first.
 *
 * On a clear table this offers pairs, threes and five-card hands. Singles are
 * left out there because tapping the card is just as quick.
 */
export const suggestHands = (cards: string[], table: HandReading | null, isOpening = false): string[][] => {
    const sizes = table ? [table.size] : [2, 3, 5];
    const groups = groupByRank(cards);
    const candidates: string[][] = [];

    if (sizes.includes(1)) {
        candidates.push(...sortByRank(cards).map((card) => [card]));
    }
    if (isOpening && cards.includes(LOWEST_CARD)) {
        candidates.push([LOWEST_CARD]);
    }
    for (const size of [2, 3]) {
        if (!sizes.includes(size)) {
            continue;
        }
        for (const group of groups) {
            for (let top = size - 1; top < group.length; top++) {
                candidates.push([...group.slice(0, size - 1), group[top]]);
            }
        }
    }
    if (sizes.includes(5)) {
        candidates.push(...fiveCardCandidates(cards));
    }

    // Keep the cheapest version of each hand: one per rank, and one per
    // five-card category and deciding rank.
    const best = new Map<string, { cards: string[]; hand: HandReading }>();
    for (const candidate of candidates) {
        const hand = readHand(candidate);
        if (!hand || !beats(hand, table) || (isOpening && !candidate.includes(LOWEST_CARD))) {
            continue;
        }
        const key = `${hand.size}:${hand.category}:${hand.name}`;
        const current = best.get(key);
        if (!current || hand.strength < current.hand.strength) {
            best.set(key, { cards: sortByRank(candidate), hand });
        }
    }

    return [...best.values()]
        .sort(
            (a, b) =>
                a.hand.size - b.hand.size ||
                a.hand.category - b.hand.category ||
                a.hand.strength - b.hand.strength
        )
        .map((option) => option.cards);
};
