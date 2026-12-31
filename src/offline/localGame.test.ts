import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { beats, readHand } from "../utils/bigTwoHands";
import { fromCodes, toCodes } from "./engine/cards";
import { easyMove } from "./engine/easy";
import type { PlayerView, ValueNet } from "./engine/net";
import type { GameRecord, Level } from "./engine/record";
import { reviewGame, reviewTurn } from "./engine/review";
import { legalMoves, type Move } from "./engine/rules";
import { deal, LocalGame, PLAYER_IDS } from "./localGame";
import { loadGames, saveGame } from "./storage";
import { loadNet, memoryStorage } from "./testing";

let net: ValueNet;
beforeAll(async () => {
    net = await loadNet();
});
beforeEach(() => vi.stubGlobal("localStorage", memoryStorage()));

interface Message {
    type: string;
    payload: { player: string; cards: string[]; remaining_cards: number; winner: string; winning_hand: string[] };
}

const open = (record: GameRecord, chooseExpert = async (view: PlayerView) => net.choose(view)) => {
    const messages: Message[] = [];
    const game = new LocalGame(record, { chooseExpert, save: saveGame, botDelay: () => 0 });
    game.addMessageListener((data) => messages.push(JSON.parse(data)));
    return { game, messages };
};

/** Lets the bots play until it is the person's turn or the game ends. */
const settle = async (game: LocalGame) => {
    await vi.waitFor(
        () => expect(game.record.finishedAt !== null || game.gameStart().currentTurn === "you").toBe(true),
        { interval: 1 }
    );
};

/** The person plays like an Easy bot. */
const playTurn = async (game: LocalGame) => {
    const { cards, lastPlayedBy, lastPlayedCards } = game.gameStart();
    const last = lastPlayedCards.length && lastPlayedBy !== "you" ? fromCodes(lastPlayedCards) : null;
    const move = easyMove(legalMoves(fromCodes(cards)!, last, game.record.moves.length === 0), () => 0);
    expect(game.send(JSON.stringify({ type: "MOVE", payload: { cards: toCodes(move) } }))).toBe(true);
};

const playToEnd = async (game: LocalGame) => {
    game.start();
    await settle(game);
    while (game.record.finishedAt === null) {
        await playTurn(game);
        await settle(game);
    }
};

/** Checks the messages tell the same legal game as the record. */
const checkMessages = (record: GameRecord, messages: Message[]) => {
    const counts = PLAYER_IDS.map(() => 13);
    let turn = record.hands.findIndex((hand) => hand.includes(0));
    let table: ReturnType<typeof readHand> = null;
    let passes = 0;
    record.moves.forEach((move: Move, i) => {
        const cards = toCodes(move);
        const player = PLAYER_IDS[turn];
        const isLast = i === record.moves.length - 1;
        if (i === 0) expect(cards).toContain("3D");
        if (cards.length) {
            expect(beats(readHand(cards), table)).toBe(true);
            table = readHand(cards);
            passes = 0;
        } else {
            expect(table).not.toBeNull();
            if (++passes === 3) {
                table = null;
                passes = 0;
            }
        }
        counts[turn] -= cards.length;
        if (isLast) {
            expect(messages.shift()).toEqual({ type: "GAME_WON", payload: { winner: player, winning_hand: cards } });
            expect(counts[turn]).toBe(0);
        } else {
            expect(messages.shift()).toEqual({
                type: "MOVE_PLAYED",
                payload: { player, cards, remaining_cards: counts[turn] },
            });
            turn = (turn + 1) % 4;
            expect(messages.shift()).toEqual({ type: "TURN_CHANGE", payload: { player: PLAYER_IDS[turn] } });
        }
    });
    expect(messages).toEqual([]);
};

describe("a game on this device", () => {
    it.each<Level>(["easy", "expert"])("plays whole %s games by the rules", async (level) => {
        for (let i = 0; i < 5; i++) {
            const { game, messages } = open(deal(level));
            await playToEnd(game);
            checkMessages(game.record, messages);
            expect(loadGames().finished[0]).toEqual(game.record);
            expect(loadGames().current).toBeNull();
        }
    });

    it("ignores an illegal move", async () => {
        const { game, messages } = open(deal("easy"));
        game.start();
        await settle(game);
        const moves = game.record.moves.length;
        const seen = messages.length;
        const { cards } = game.gameStart();
        for (const payload of [{ cards: ["XX"] }, { cards: [cards[0], cards[0]] }, { cards: cards.slice(0, 4) }]) {
            expect(game.send(JSON.stringify({ type: "MOVE", payload }))).toBe(false);
        }
        expect(game.record.moves.length).toBe(moves);
        expect(messages.length).toBe(seen);
    });

    it("plays Easy moves when the Expert fails", async () => {
        const failed = vi.fn(() => Promise.reject(new Error("no model")));
        vi.spyOn(console, "error").mockImplementation(() => {});
        const { game } = open(deal("expert"), failed);
        await playToEnd(game);
        expect(failed).toHaveBeenCalled();
    });

    it("stops the bots when closed", async () => {
        const { game } = open(deal("easy"));
        game.start();
        game.stop();
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(game.record.moves).toEqual([]);
    });

    it("resumes mid-game with the same table", async () => {
        const { game } = open(deal("easy"));
        game.start();
        await settle(game);
        for (let i = 0; i < 4 && game.record.finishedAt === null; i++) {
            await playTurn(game);
            await settle(game);
            if (game.record.finishedAt !== null) break;
            const saved = loadGames().current!;
            expect(saved).toEqual(game.record);
            const resumed = open(saved).game.gameStart();
            expect(resumed).toEqual(game.gameStart());
            expect(resumed.cardCounts.you).toBe(resumed.cards.length);
        }
    });

    it("reviews a whole finished game", async () => {
        const { game } = open(deal("expert"));
        await playToEnd(game);
        const review = reviewGame(net, game.record);
        expect(review.moves.map((move) => move.cards)).toEqual(game.record.moves.map(toCodes));
        expect(review.players).toHaveLength(4);
        expect(review.turns.length).toBeGreaterThan(0);
        for (const turn of review.turns) {
            expect(review.moves[turn.sequence - 1].seat).toBe(0);
            // The line finishes the game with the real cards.
            const left = [13, 13, 13, 13];
            review.moves.slice(0, turn.sequence - 1).forEach(({ seat, cards }) => (left[seat] -= cards.length));
            turn.line.forEach((cards, i) => (left[i % 4] -= cards.length));
            expect(left.filter((count) => count === 0)).toHaveLength(1);
        }
        const { sequence } = review.turns[0];
        const result = reviewTurn(net, game.record, sequence);
        expect(["same", "close", "mistake"]).toContain(result.verdict);
        expect(reviewTurn(net, game.record, sequence)).toEqual(result);
    });
});
