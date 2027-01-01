/** A made-up game room for check-steady.mjs: one person, bots, and games that end on the first move. */
import { createHash, randomUUID } from "node:crypto";

const RANKS = "3456789TJQKA2";
const DECK = [...RANKS].flatMap((rank) => [..."DCHS"].map((suit) => rank + suit));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** One text message, as a WebSocket frame from a server. */
const frame = (text) => {
    const body = Buffer.from(text);
    const head = body.length < 126 ? Buffer.from([0x81, body.length]) : Buffer.from([0x81, 126, body.length >> 8, body.length & 255]);
    return Buffer.concat([head, body]);
};

/** The messages in what a browser sent. Each one is short and arrives whole. */
const unframe = (data) => {
    const messages = [];
    for (let at = 0; at + 6 <= data.length; ) {
        const code = data[at] & 15;
        let size = data[at + 1] & 127;
        at += 2;
        if (size === 126) {
            size = data.readUInt16BE(at);
            at += 2;
        }
        const mask = data.subarray(at, at + 4);
        at += 4;
        if (code === 1) messages.push(Buffer.from(data.subarray(at, at + size).map((byte, i) => byte ^ mask[i % 4])).toString());
        at += size;
    }
    return messages;
};

export class FakeRoom {
    id = "quietfox";
    players = ["me"];
    bots = {};
    isReady = false;
    hasGame = false;
    socket = null;

    /** `delay` is how long anything takes to reach the other side. */
    constructor(delay) {
        this.delay = delay;
    }

    async send(type, payload) {
        await sleep(this.delay);
        this.socket?.write(frame(JSON.stringify({ type, payload })));
    }

    sendPlayers() {
        return this.send("PLAYERS_LIST", {
            players: this.players,
            mapping: { me: "test-otter", ...Object.fromEntries(Object.entries(this.bots).map(([id, { name }]) => [id, name])) },
            bot_uuids: Object.keys(this.bots),
            bot_difficulties: Object.fromEntries(Object.entries(this.bots).map(([id, { difficulty }]) => [id, difficulty])),
            ready_players: [...Object.keys(this.bots), ...(this.isReady ? ["me"] : [])],
            host_uuid: "me",
            connected_players: this.players,
        });
    }

    sendGame() {
        return this.send("GAME_STARTED", {
            cards: DECK.filter((_, i) => i % 4 === 0),
            current_turn: "me",
            player_list: this.players,
            card_counts: Object.fromEntries(this.players.map((player) => [player, 13])),
        });
    }

    async addBot(difficulty) {
        await sleep(this.delay);
        const uuid = randomUUID();
        const name = `bot-${this.players.length} Bot`;
        this.players.push(uuid);
        this.bots[uuid] = { name, difficulty };
        // The room hears of it before whoever asked does
        void this.send("BOT_ADDED", { bot_uuid: uuid, bot_name: name, bot_difficulty: difficulty });
        void this.sendPlayers();
        await sleep(this.delay);
        return { uuid, name, difficulty };
    }

    removeBot(uuid) {
        this.players = this.players.filter((player) => player !== uuid);
        delete this.bots[uuid];
        void this.send("BOT_REMOVED", { bot_uuid: uuid });
        void this.sendPlayers();
    }

    connect(request, socket) {
        const key = createHash("sha1")
            .update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
            .digest("base64");
        socket.write(
            `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\nSec-WebSocket-Protocol: ${request.headers["sec-websocket-protocol"]}\r\n\r\n`
        );
        this.socket = socket;
        socket.on("error", () => {});
        socket.on("close", () => this.socket === socket && (this.socket = null));
        socket.on("data", (data) => unframe(data).forEach((message) => this.receive(JSON.parse(message))));
        void this.sendPlayers().then(() => this.hasGame && this.sendGame());
    }

    receive({ type, payload }) {
        if (type === "READY") {
            this.isReady = payload.is_ready;
            void this.send("READY", { player_uuid: "me", is_ready: this.isReady });
            void this.sendPlayers();
        } else if (type === "START_GAME" && this.isReady && this.players.length === 4) {
            this.isReady = false;
            this.hasGame = true;
            void this.sendGame();
        } else if (type === "MOVE") {
            this.hasGame = false;
            void this.send("GAME_WON", { winner: "me", winning_hand: payload.cards });
        } else if (type === "LEAVE") {
            this.players = ["me"];
            this.bots = {};
            this.hasGame = this.isReady = false;
        }
    }
}
