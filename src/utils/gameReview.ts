import { GameReviewResponse, ReviewedTurn } from "../types.profile";
import { sortByRank } from "./bigTwoHands";

const STARTING_CARDS = 13;
const RECENT_HANDS = 3;

const SUIT_SYMBOLS: Record<string, string> = { D: "♦", C: "♣", H: "♥", S: "♠" };

/** Cards for use in a sentence, such as "10♠ J♦". */
export const cardsText = (cards: string[]) =>
    // U+FE0E keeps phones from drawing the suits as emoji.
    sortByRank(cards)
        .map((card) => `${card[0] === "T" ? "10" : card[0]}${SUIT_SYMBOLS[card[1]]}\uFE0E`)
        .join(" ");

const without = (hand: string[], cards: string[]) => hand.filter((card) => !cards.includes(card));

export interface Board {
    /** Empty when the next player may lead anything. */
    table: string[];
    hand: string[];
    /** Cards of `hand` being played right now. */
    raised: string[];
    /** Cards left per seat. */
    counts: number[];
    /** Whose move is shown. */
    seat: number;
    move: string[];
    isOver: boolean;
}

/** The game right before a turn. */
const positionBefore = (review: GameReviewResponse, turn: ReviewedTurn) => {
    let hand = review.starting_hand;
    let table: string[] = [];
    let passes = 0;
    const counts = review.players.map(() => STARTING_CARDS);
    for (const { seat, cards } of review.moves.slice(0, turn.sequence - 1)) {
        counts[seat] -= cards.length;
        if (seat === 0) {
            hand = without(hand, cards);
        }
        passes = cards.length ? 0 : passes + 1;
        if (cards.length) {
            table = cards;
        } else if (passes === counts.length - 1) {
            table = [];
        }
    }
    return { hand, table, counts, passes };
};

/** The table `step` moves into `line`, which starts with the reviewed player's own move. */
export const boardAt = (review: GameReviewResponse, turn: ReviewedTurn, line: string[][], step: number): Board => {
    const before = positionBefore(review, turn);
    const { counts } = before;
    let { hand, table, passes } = before;
    const last = Math.min(step, line.length - 1);
    // The reviewed move stays in the hand, raised, until the line moves on.
    const isDeciding = step === 0;
    for (let i = 0; i <= last; i++) {
        const seat = i % counts.length;
        const cards = line[i];
        if (cards.length) {
            table = cards;
            passes = 0;
            if (!isDeciding) {
                counts[seat] -= cards.length;
                if (seat === 0) {
                    hand = without(hand, cards);
                }
            }
        } else {
            passes += 1;
            if (passes === counts.length - 1) {
                table = [];
            }
        }
    }
    return {
        table,
        hand: sortByRank(hand),
        raised: isDeciding ? line[0] : [],
        counts,
        seat: last % counts.length,
        move: line[last],
        isOver: !isDeciding && last === line.length - 1,
    };
};

/** The last few hands played before a turn, oldest first, and how many passes followed. */
export const recentHands = (review: GameReviewResponse, turn: ReviewedTurn) => {
    const before = review.moves.slice(0, turn.sequence - 1);
    const lastPlay = before.reduce((found, move, i) => (move.cards.length ? i : found), -1);
    return {
        hands: before.filter((move) => move.cards.length).slice(-RECENT_HANDS),
        passes: before.length - 1 - lastPlay,
        isLeading: positionBefore(review, turn).table.length === 0,
    };
};

export const cardsLeft = (review: GameReviewResponse, seat: number) =>
    STARTING_CARDS -
    review.moves.filter((move) => move.seat === seat).reduce((played, move) => played + move.cards.length, 0);
