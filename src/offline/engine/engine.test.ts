import { beforeAll, describe, expect, it } from "vitest";
import { beats, readHand } from "../../utils/bigTwoHands";
import { fixture, loadNet } from "../testing";
import { toCodes } from "./cards";
import type { PlayerView, ValueNet } from "./net";
import { type Outcome, playOut, playoutMoves } from "./playout";
import { compare, otherMove } from "./review";
import { legalMoves, type Move, moveKey, beats as moveBeats } from "./rules";

interface PlayFixtures {
    positions: { view: PlayerView; best: Move; scores: number[] }[];
    plays: {
        view: PlayerView;
        moves: Move[];
        tables: number[][][];
        outcomes: [number, number, number | null, number][][];
        line: Move[];
    }[];
}

interface ReviewCase {
    view: PlayerView;
    made: Move;
    sameAsExpert: boolean;
    other: Move;
    tables: number[][][];
    answer: object;
}

const { positions, plays } = fixture<PlayFixtures>("play.json");
const reviews = fixture<ReviewCase[]>("review.json");
const asRow = (o: Outcome) => [o.winner, o.cardsLeft, o.nextPlaySeat, o.winnerTurns];

let net: ValueNet;
beforeAll(async () => {
    net = await loadNet();
});

describe("Expert, against the Python service", () => {
    it("considers the same moves, scores them the same and picks the same one", () => {
        for (const { view, best, scores } of positions) {
            expect(playoutMoves(view.hand, view.last)).toEqual(view.legal);
            net.scores(view).forEach((score, i) => expect(score).toBeCloseTo(scores[i], 4));
            expect(net.choose(view)).toEqual(best);
        }
    });

    it("plays games out the same way", () => {
        for (const { view, moves, tables, outcomes, line } of plays) {
            moves.forEach((move, i) =>
                expect(tables.map((table) => asRow(playOut(net, view, move, table).outcome))).toEqual(outcomes[i])
            );
            expect(playOut(net, view, moves[0], tables[0]).line).toEqual(line);
        }
    });

    it("reviews a turn with the same answer and wording", () => {
        for (const { view, made, sameAsExpert, other, tables, answer } of reviews) {
            expect(otherMove(net, view, made)).toEqual({ sameAsExpert, other });
            expect(compare(net, view, made, tables)).toEqual(answer);
        }
    });
});

describe("the engine and the screen's hand rules", () => {
    let seed = 1;
    const random = (below: number) => (seed = (seed * 48271) % 2147483647) % below;
    const draw = (count: number) => {
        const deck = Array.from({ length: 52 }, (_, card) => card);
        return Array.from({ length: count }, () => deck.splice(random(deck.length), 1)[0]).sort((a, b) => a - b);
    };

    it.each([1, 2, 3, 5])("agree on which %i cards make a hand and which wins", (size) => {
        // Random sets are rarely hands, so half come from the legal moves of random hands.
        const sets: Move[] = Array.from({ length: 3000 }, () => draw(size));
        while (sets.length < 6000) {
            const moves = legalMoves(draw(13), null, false).filter((move) => move.length === size);
            if (moves.length) sets.push(moves[random(moves.length)]);
        }
        for (const set of sets) expect(readHand(toCodes(set)) !== null).toBe(moveKey(set) >= 0);
        const hands = sets.filter((set) => moveKey(set) >= 0);
        for (let i = 0; i < 6000; i++) {
            const a = hands[random(hands.length)];
            const b = hands[random(hands.length)];
            expect(beats(readHand(toCodes(a)), readHand(toCodes(b)))).toBe(moveBeats(a, b));
        }
    });
});
