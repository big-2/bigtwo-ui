import { beforeAll, describe, expect, it, vi } from "vitest";
import type { ValueNet } from "./engine/net";
import { replayRecord, type GameRecord } from "./engine/record";
import { reviewGame, reviewTurn as review } from "./engine/review";
import { toCode as code } from "./engine/cards";
import { reviewTurn } from "./engineClient";
import { deal, LocalGame } from "./localGame";
import { loadNet } from "./testing";
import type { Request } from "./worker";

const workers: FakeWorker[] = [];

class FakeWorker {
    requests: Request[] = [];
    isStopped = false;
    onmessage: (event: { data: unknown }) => void = () => {};

    constructor() {
        workers.push(this);
    }

    postMessage(request: Request) {
        this.requests.push(structuredClone(request));
    }

    terminate() {
        this.isStopped = true;
    }

    answer(index: number, reply: object) {
        this.onmessage({ data: { id: this.requests[index].id, ...reply } });
    }
}

vi.stubGlobal("Worker", FakeWorker);

let net: ValueNet;
beforeAll(async () => {
    net = await loadNet();
});

describe("turn reviews", () => {
    it("asks once per turn, again after a failure, and only for the current game", async () => {
        const record = deal("easy");
        const first = reviewTurn(record, 1);
        expect(reviewTurn(record, 1)).toBe(first);
        const worker = workers[0];
        expect(worker.requests).toHaveLength(1);

        worker.answer(0, { error: "no model" });
        await expect(first).rejects.toThrow("no model");
        const second = reviewTurn(record, 1);
        expect(worker.requests).toHaveLength(2);
        worker.answer(1, { result: "chances" });
        await expect(second).resolves.toBe("chances");

        const unfinished = reviewTurn(record, 5);
        void reviewTurn(deal("easy"), 1);
        await expect(unfinished).rejects.toThrow();
        expect(worker.isStopped).toBe(true);
    });

    it("gives during the game what the finished record gives", async () => {
        const asked: { record: GameRecord; sequence: number }[] = [];
        const game = new LocalGame(deal("easy"), {
            chooseExpert: async () => [],
            save: () => {},
            onChoice: (record, sequence) => asked.push({ record: structuredClone(record), sequence }),
            botDelay: () => 0,
        });
        const table = () => replayRecord(game.record);
        game.start();
        while (table().winner === null) {
            await new Promise((resolve) => setTimeout(resolve, 0));
            const { turn, winner, last, hands, played } = table();
            if (turn !== 0 || winner !== null) continue;
            // Pass when possible, else play the lowest card.
            const cards = last ? [] : [played.some((seat) => seat.length) ? hands[0][0] : 0];
            game.send(JSON.stringify({ type: "MOVE", payload: { cards: cards.map(code) } }));
        }

        const reviewed = reviewGame(net, game.record).turns.map((turn) => turn.sequence);
        expect(asked.map((choice) => choice.sequence)).toEqual(reviewed);
        // The first, a middle and the last turn: each one is slow.
        for (const choice of [asked[0], asked[asked.length >> 1], asked.at(-1)!]) {
            expect(review(net, choice.record, choice.sequence)).toEqual(review(net, game.record, choice.sequence));
        }
    });
});
