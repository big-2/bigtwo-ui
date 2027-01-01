import { type Move, STRAIGHTS, sameMove } from "./rules";

/** What the player to move knows. Seats are relative: 0 is that player, 1 the next, and so on. */
export interface PlayerView {
    hand: readonly number[];
    /** The play to beat, or null when leading. */
    last: Move | null;
    counts: readonly number[];
    legal: readonly Move[];
    unseen: readonly number[];
    passes: number;
    played: readonly (readonly number[])[];
}

interface Kernel {
    memory: WebAssembly.Memory;
    weights(): number;
    indices(): number;
    start(count: number): void;
    score(count: number): number;
}

const hasFiveCardHand = (byRank: number[], bySuit: number[], size: number) =>
    bySuit.some((count) => count >= 5) ||
    STRAIGHTS.some(({ ranks }) => ranks.every((rank) => byRank[rank] > 0)) ||
    (byRank.some((count) => count >= 3) && byRank.filter((count) => count >= 2).length >= 2) ||
    (size >= 5 && byRank.includes(4));

/** The Expert: a network that rates the position after each move. Features match `value_net.py` in bigtwo-bot-svc. */
export class ValueNet {
    private readonly kernel: Kernel;
    private readonly indices: Uint32Array;

    private constructor(kernel: Kernel, model: Float32Array) {
        this.kernel = kernel;
        new Float32Array(kernel.memory.buffer, kernel.weights(), model.length).set(model);
        this.indices = new Uint32Array(kernel.memory.buffer, kernel.indices(), 256);
    }

    static async load(wasm: BufferSource, model: ArrayBuffer) {
        const { instance } = await WebAssembly.instantiate(wasm);
        return new ValueNet(instance.exports as unknown as Kernel, new Float32Array(model));
    }

    /** One score per legal move. */
    scores(view: PlayerView): number[] {
        const at = this.indices;
        let n = 0;
        for (const card of view.unseen) at[n++] = 104 + card;
        for (let seat = 0; seat < 3; seat++) {
            const played = view.played[seat + 1];
            for (const card of played) at[n++] = 156 + 52 * seat + card;
            at[n++] = 312 + 14 * seat + 13 - played.length;
        }
        this.kernel.start(n);
        return view.legal.map((move) => this.scoreMove(view, move));
    }

    private scoreMove({ hand, last, passes }: PlayerView, move: Move) {
        const at = this.indices;
        const byRank = new Array<number>(13).fill(0);
        const bySuit = [0, 0, 0, 0];
        let n = 0;
        for (const card of hand) {
            if (move.includes(card)) continue;
            at[n++] = card;
            at[n++] = 372 + (card >> 2) * 4 + byRank[card >> 2]++;
            bySuit[card & 3]++;
        }
        const table = move.length ? move : (last ?? []);
        for (const card of table) at[n++] = 52 + card;
        const size = hand.length - move.length;
        at[n++] = 354 + (move.length ? 0 : passes + 1);
        at[n++] = 358 + size;
        at[n++] = 424 + Math.min(table.length, 4);
        if (!move.length) at[n++] = 429;
        for (let suit = 0; suit < 4; suit++) at[n++] = 430 + 14 * suit + bySuit[suit];
        if (hasFiveCardHand(byRank, bySuit, size)) at[n++] = 486;
        return this.kernel.score(n);
    }

    choose(view: PlayerView): Move {
        const { legal, hand } = view;
        const finishing = legal.find((move) => move.length === hand.length);
        if (finishing || legal.length === 1) return finishing ?? legal[0];
        const scores = this.scores(view);
        return legal[scores.indexOf(Math.max(...scores))];
    }

    /** Legal moves other than `made`, best first. */
    rankOthers(view: PlayerView, made: Move): Move[] {
        const scores = this.scores(view);
        return view.legal
            .map((move, i) => ({ move, score: scores[i] }))
            .filter(({ move }) => !sameMove(move, made))
            .sort((a, b) => b.score - a.score)
            .map(({ move }) => move);
    }
}
