/**
 * Plays games with the offline engine and writes them with their results, to check that the server
 * agrees. `fixtures/offline_games.json` in bigtwo-svc is 30 of them:
 *
 *     npx vite-node scripts/offline-games.ts 30 ../bigtwo-svc/tests/fixtures/offline_games.json
 */
import { writeFileSync } from "node:fs";
import { easyMove } from "../src/offline/engine/easy";
import { replayRecord, type GameRecord } from "../src/offline/engine/record";
import { applyMove, legalNow, startTable } from "../src/offline/engine/table";
import { deal } from "../src/offline/localGame";
import { toWire } from "../src/offline/wire";

const [count, out] = process.argv.slice(2);

const play = (): GameRecord => {
    const record = deal(Math.random() < 0.5 ? "easy" : "expert");
    const table = startTable(record.hands);
    // Each seat plays at random or as the Easy bot, for both odd and ordinary positions.
    const isRandom = record.hands.map(() => Math.random() < 0.5);
    const moves = [];
    while (table.winner === null) {
        const legal = legalNow(table);
        const move = isRandom[table.turn] ? legal[Math.floor(Math.random() * legal.length)] : easyMove(legal);
        applyMove(table, move);
        moves.push(move);
    }
    return { ...record, moves, finishedAt: Date.now() };
};

const games = Array.from({ length: Number(count) }, () => {
    const record = play();
    const { winner, hands } = replayRecord(record);
    return { upload: toWire(record), winner, cards_left: hands.map((hand) => hand.length) };
});
writeFileSync(out, `[\n${games.map((game) => JSON.stringify(game)).join(",\n")}\n]\n`);
