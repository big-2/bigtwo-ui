import type { PlayerView, ValueNet } from "./net";
import { fiveCardOptions, fiveKey, type Move, rankOf } from "./rules";

/** How one playout ended. Seats are relative to the reviewed player (0). */
export interface Outcome {
    winner: number;
    cardsLeft: number;
    /** Who made the next play after the reviewed move, if anyone did. */
    nextPlaySeat: number | null;
    /** Plays the winner made after the reviewed move. */
    winnerTurns: number;
}

/** Moves considered during playouts: every single, pair and triple rank, and representative five-card hands. */
export const playoutMoves = (hand: readonly number[], last: Move | null): Move[] => {
    const size = last?.length ?? 0;
    const moves: Move[] = last ? [[]] : [];
    if (size === 0 || size === 1) {
        for (const card of hand) if (!last || card > last[0]) moves.push([card]);
    }
    if (size === 0 || size === 2 || size === 3) {
        const groups: number[][] = [];
        for (const card of hand) {
            const group = groups.at(-1);
            if (group && rankOf(group[0]) === rankOf(card)) group.push(card);
            else groups.push([card]);
        }
        if (size !== 3) {
            for (const group of groups) {
                if (group.length < 2) continue;
                const top = group.at(-1)!;
                if (group.length > 2 && (!last || group[1] > last[1])) moves.push([group[0], group[1]]);
                if (!last || top > last[1]) moves.push([group[0], top]);
            }
        }
        if (size !== 2) {
            for (const group of groups) {
                if (group.length >= 3 && (!last || rankOf(group[0]) > rankOf(last[0]))) moves.push(group.slice(0, 3));
            }
        }
    }
    if (size === 0 || size === 5) {
        const beat = last ? fiveKey(last) : -1;
        moves.push(...fiveCardOptions(hand).filter((move) => fiveKey(move) > beat));
    }
    return moves;
};

/** Plays `move`, then the Expert in every seat until someone is out. Returns every move made and how it ended. */
export const playOut = (net: ValueNet, view: PlayerView, move: Move, table: readonly (readonly number[])[]) => {
    const hands = table.map((hand) => [...hand]);
    const played = view.played.map((cards) => [...cards]);
    const plays = [0, 0, 0, 0];
    const line: Move[] = [];
    let { last, passes } = view;
    let player = 0;
    let nextPlaySeat: number | null = null;
    for (;;) {
        line.push(move);
        if (move.length) {
            const used = move;
            hands[player] = hands[player].filter((card) => !used.includes(card));
            played[player].push(...move);
            last = move;
            passes = 0;
            if (line.length > 1) {
                nextPlaySeat ??= player;
                plays[player]++;
            }
            if (!hands[player].length) break;
        } else if (++passes === 3) {
            last = null;
            passes = 0;
        }
        player = (player + 1) & 3;
        const seats = [0, 1, 2, 3].map((i) => (player + i) & 3);
        const hand = hands[player];
        move = net.choose({
            hand,
            last,
            passes,
            counts: seats.map((seat) => hands[seat].length),
            legal: playoutMoves(hand, last),
            unseen: seats.slice(1).flatMap((seat) => hands[seat]),
            played: seats.map((seat) => played[seat]),
        });
    }
    const outcome: Outcome = { winner: player, cardsLeft: hands[0].length, nextPlaySeat, winnerTurns: plays[player] };
    return { line, outcome };
};
