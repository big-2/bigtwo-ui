/** A game against bots on this device. It talks to the game screen as the server does. */
import { type GameStart, parseGameStart } from "../hooks/useGame";
import type { GameSocket } from "../services/websocket-reconnect";
import { fromCodes, toCodes } from "./engine/cards";
import { easyMove } from "./engine/easy";
import type { PlayerView } from "./engine/net";
import { type GameRecord, type Level, replayRecord } from "./engine/record";
import type { Move } from "./engine/rules";
import { applyMove, legalNow, SEATS, type Table, viewOf } from "./engine/table";

export const PLAYER_IDS = ["you", "bot-1", "bot-2", "bot-3"];

export const deal = (level: Level): GameRecord => {
    const deck = Array.from({ length: 52 }, (_, card) => card);
    const random = new Uint32Array(deck.length);
    crypto.getRandomValues(random);
    for (let i = deck.length - 1; i > 0; i--) {
        const j = random[i] % (i + 1);
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const hands = Array.from({ length: SEATS }, (_, seat) =>
        deck.slice(seat * 13, seat * 13 + 13).sort((a, b) => a - b)
    );
    return { id: crypto.randomUUID(), level, hands, moves: [], finishedAt: null };
};

interface Options {
    chooseExpert: (view: PlayerView) => Promise<Move>;
    /** Called after every move. */
    save: (record: GameRecord) => void;
    /** The person has moved where they had a choice. `sequence` counts from 1. */
    onChoice?: (record: GameRecord, sequence: number) => void;
    /** The Expert could not be used and a bot played an Easy move instead. */
    onExpertFailed?: () => void;
    /** How long a bot takes, as on the server. */
    botDelay?: () => number;
}

export class LocalGame implements GameSocket {
    private readonly table: Table;
    private readonly listeners = new Set<(message: string) => void>();
    /** Changes on every start and stop, so that an earlier run of the bots ends. */
    private run = 0;
    private running = false;

    constructor(
        readonly record: GameRecord,
        private readonly options: Options
    ) {
        this.table = replayRecord(record);
    }

    /** The GAME_STARTED message for the table as it is now. */
    gameStart(): GameStart {
        const { hands, turn, last, lastSeat, lastPlays } = this.table;
        const byPlayer = <T>(value: (seat: number) => T) =>
            Object.fromEntries(PLAYER_IDS.map((player, seat) => [player, value(seat)]));
        return parseGameStart({
            cards: toCodes(hands[0]),
            current_turn: PLAYER_IDS[turn],
            player_list: PLAYER_IDS,
            card_counts: byPlayer((seat) => hands[seat].length),
            last_played_cards: toCodes(last ?? []),
            last_played_by: last ? PLAYER_IDS[lastSeat!] : "",
            last_plays_by_player: Object.fromEntries(
                lastPlays.flatMap((move, seat) => (move ? [[PLAYER_IDS[seat], toCodes(move)]] : []))
            ),
        })!;
    }

    addMessageListener(listener: (message: string) => void) {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

    isConnected() {
        return true;
    }

    /** Takes the person's MOVE. An illegal one gets no reply, as on the server. */
    send(data: string) {
        const { type, payload } = JSON.parse(data);
        const move = type === "MOVE" ? fromCodes(payload.cards) : null;
        if (!move || this.table.turn !== 0 || !this.play(move)) return false;
        void this.playBots();
        return true;
    }

    /** Lets the bots move when it is their turn. */
    start() {
        this.running = true;
        this.run++;
        void this.playBots();
    }

    stop() {
        this.running = false;
        this.run++;
    }

    private async playBots() {
        const run = this.run;
        const { table } = this;
        while (this.running && table.winner === null && table.turn !== 0) {
            const delay = this.options.botDelay?.() ?? 100 + Math.random() * 400;
            await new Promise((resolve) => setTimeout(resolve, delay));
            if (run !== this.run) return;
            const move = await this.botMove();
            if (run !== this.run) return;
            if (!this.play(move)) this.play(easyMove(legalNow(table)));
        }
    }

    private async botMove() {
        if (this.record.level === "expert") {
            try {
                return await this.options.chooseExpert(viewOf(this.table));
            } catch (error) {
                console.error("The Expert failed:", error);
                this.options.onExpertFailed?.();
            }
        }
        return easyMove(legalNow(this.table));
    }

    private play(move: Move) {
        const { table, record } = this;
        const seat = table.turn;
        const hadChoice = seat === 0 && legalNow(table).length > 1;
        if (!applyMove(table, move)) return false;
        record.moves.push(move);
        if (table.winner !== null) record.finishedAt = Date.now();
        this.options.save(record);
        if (hadChoice) this.options.onChoice?.(record, record.moves.length);
        const player = PLAYER_IDS[seat];
        if (table.winner !== null) {
            this.emit("GAME_WON", { winner: player, winning_hand: toCodes(move) });
        } else {
            this.emit("MOVE_PLAYED", { player, cards: toCodes(move), remaining_cards: table.hands[seat].length });
            this.emit("TURN_CHANGE", { player: PLAYER_IDS[table.turn] });
        }
        return true;
    }

    private emit(type: string, payload: object) {
        const message = JSON.stringify({ type, payload });
        // Later, like a reply from a server: the sender has not finished with its own move yet.
        queueMicrotask(() => this.listeners.forEach((listener) => listener(message)));
    }
}
