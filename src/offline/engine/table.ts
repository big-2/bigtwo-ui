import type { PlayerView } from "./net";
import { beats, legalMoves, type Move } from "./rules";

export const SEATS = 4;
const LOWEST_CARD = 0;

/** A game in progress, with every hand showing. Seats are in turn order. */
export interface Table {
    hands: number[][];
    /** Everything each seat has played. */
    played: number[][];
    turn: number;
    /** The play to beat, or null when the next player may lead anything. */
    last: Move | null;
    lastSeat: number | null;
    passes: number;
    /** Each seat's last action in this trick. An empty move is a pass. */
    lastPlays: (Move | undefined)[];
    winner: number | null;
}

export const startTable = (hands: readonly (readonly number[])[]): Table => ({
    hands: hands.map((hand) => [...hand].sort((a, b) => a - b)),
    played: hands.map(() => []),
    turn: hands.findIndex((hand) => hand.includes(LOWEST_CARD)),
    last: null,
    lastSeat: null,
    passes: 0,
    lastPlays: hands.map(() => undefined),
    winner: null,
});

const isOpening = ({ played }: Table) => played.every((cards) => !cards.length);

export const legalNow = (table: Table): Move[] => legalMoves(table.hands[table.turn], table.last, isOpening(table));

/** The same test as membership of `legalNow`, without listing every move. */
const isLegal = (table: Table, move: Move) => {
    const { hands, turn, last } = table;
    if (!move.length) return last !== null;
    return (
        move.every((card, i) => hands[turn].includes(card) && (i === 0 || card > move[i - 1])) &&
        (!isOpening(table) || move.includes(LOWEST_CARD)) &&
        beats(move, last)
    );
};

/** What the player to move knows. */
export const viewOf = (table: Table): PlayerView => {
    const { hands, played, turn, last, passes } = table;
    const seats = [0, 1, 2, 3].map((i) => (turn + i) % SEATS);
    return {
        hand: hands[turn],
        last,
        passes,
        counts: seats.map((seat) => hands[seat].length),
        legal: legalNow(table),
        // Sorted, so that it says nothing about who holds what.
        unseen: seats.slice(1).flatMap((seat) => hands[seat]).sort((a, b) => a - b),
        played: seats.map((seat) => played[seat]),
    };
};

/** Makes a move for the player whose turn it is. Returns false, changing nothing, if it is not legal. */
export const applyMove = (table: Table, move: Move): boolean => {
    if (table.winner !== null || !isLegal(table, move)) {
        return false;
    }
    const seat = table.turn;
    if (move.length) {
        // The first play of a new trick.
        if (!table.last) table.lastPlays.fill(undefined);
        table.hands[seat] = table.hands[seat].filter((card) => !move.includes(card));
        table.played[seat].push(...move);
        table.last = move;
        table.lastSeat = seat;
        table.passes = 0;
    } else if (++table.passes === SEATS - 1) {
        table.last = null;
        table.passes = 0;
    }
    table.lastPlays[seat] = move;
    if (!table.hands[seat].length) {
        table.winner = seat;
    } else {
        table.turn = (seat + 1) % SEATS;
    }
    return true;
};
