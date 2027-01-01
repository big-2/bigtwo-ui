import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { GameSocket } from "../services/websocket-reconnect";
import { WebSocketMessage } from "../types.websocket";
import { readHand, sortByRank } from "../utils/bigTwoHands";
import { TableMotion } from "./useTableMotion";

export interface GameStart {
    cards: string[];
    currentTurn: string;
    playerList: string[];
    cardCounts: Record<string, number>;
    lastPlayedCards: string[];
    lastPlayedBy: string;
    /** Each player's last action in this trick. An empty list is a pass. */
    lastPlaysByPlayer: Record<string, string[]>;
}

export interface GameState {
    players: string[];
    counts: Record<string, number>;
    hand: string[];
    selected: string[];
    /** Whose turn it is. Empty while the last move is being shown. */
    turn: string;
    lastActor: string;
    /** The play to beat, or null when the table is clear. */
    table: { player: string; cards: string[] } | null;
    /** The play that `table` beat. */
    previous: string[];
    passed: string[];
    winner: string | null;
    /** Waiting for the server to answer our move. */
    isSending: boolean;
}

const HAND_SIZE = 13;

// How long a move stays on screen before the next one, so that bots stay readable.
const PLAY_PAUSE_MS = 650;
const PASS_PAUSE_MS = 280;
// The server does not reply to a move it rejects.
const MOVE_TIMEOUT_MS = 4000;

const pause = (ms: number) =>
    ms > 0 && !document.hidden ? new Promise<void>((resolve) => window.setTimeout(resolve, ms)) : undefined;

/** Who made the play to beat: the nearest player before the current turn who did not pass. */
const findLastPlayer = (players: string[], currentTurn: string, lastPlays: Record<string, string[]>) => {
    const turn = players.indexOf(currentTurn);
    // Ends on the current player, who leads again when everyone else has passed.
    const backwards = [...players.slice(0, turn).reverse(), ...players.slice(turn).reverse()];
    return backwards.find((player) => lastPlays[player]?.length > 0) ?? "";
};

/** Reads a GAME_STARTED payload. The server also sends one, mid-game, after a reconnect. */
export const parseGameStart = (payload: WebSocketMessage["payload"]): GameStart | null => {
    const data = payload as {
        cards?: string[];
        current_turn?: string;
        player_list?: string[];
        card_counts?: Record<string, number>;
        last_played_cards?: string[];
        last_played_by?: string;
        last_plays_by_player?: Record<string, string[]>;
    };
    if (!Array.isArray(data?.cards) || !Array.isArray(data.player_list) || !data.current_turn) {
        return null;
    }
    const lastPlaysByPlayer = data.last_plays_by_player ?? {};
    const lastPlayedBy =
        data.last_played_by ?? findLastPlayer(data.player_list, data.current_turn, lastPlaysByPlayer);
    return {
        cards: data.cards,
        currentTurn: data.current_turn,
        playerList: data.player_list,
        cardCounts: data.card_counts ?? {},
        lastPlayedCards: data.last_played_cards ?? lastPlaysByPlayer[lastPlayedBy] ?? [],
        lastPlayedBy,
        lastPlaysByPlayer,
    };
};

const createGame = (start: GameStart, uuid: string): GameState => {
    // Once everyone else has passed, the last player to play leads a new trick.
    const isTableClear = start.lastPlayedCards.length === 0 || start.lastPlayedBy === start.currentTurn;
    const counts = Object.fromEntries(
        start.playerList.map((player) => [player, start.cardCounts[player] ?? HAND_SIZE])
    );
    return {
        players: start.playerList,
        counts: { ...counts, [uuid]: start.cards.length },
        hand: sortByRank(start.cards),
        selected: [],
        turn: start.currentTurn,
        lastActor: start.lastPlayedBy,
        table: isTableClear ? null : { player: start.lastPlayedBy, cards: sortByRank(start.lastPlayedCards) },
        previous: [],
        passed: isTableClear
            ? []
            : Object.keys(start.lastPlaysByPlayer).filter(
                  (player) => start.lastPlaysByPlayer[player].length === 0 && player !== start.currentTurn
              ),
        winner: null,
        isSending: false,
    };
};

const isNewDeal = (start: GameStart) =>
    start.cards.length === HAND_SIZE &&
    start.lastPlayedCards.length === 0 &&
    Object.values(start.cardCounts).every((count) => count === HAND_SIZE);

interface UseGameOptions {
    socket: GameSocket | null;
    uuid: string;
    initialGame: GameStart;
    speedRate: number;
    motion: TableMotion;
}

/** Keeps the game in step with the server, playing messages back at a pace people can follow. */
export const useGame = ({ socket, uuid, initialGame, speedRate, motion }: UseGameOptions) => {
    const [game, setGame] = useState(() => createGame(initialGame, uuid));
    const [moveError, setMoveError] = useState(false);
    const gameRef = useRef(game);
    const speedRef = useRef(speedRate);
    speedRef.current = speedRate;

    const queue = useRef<WebSocketMessage[]>([]);
    // Changes when a new game replaces the queue, so that a playback in progress stops.
    const playbackId = useRef(0);
    const isPlayingBack = useRef(false);
    const moveTimeout = useRef<number>();

    const update = useCallback((change: (current: GameState) => Partial<GameState>) => {
        gameRef.current = { ...gameRef.current, ...change(gameRef.current) };
        setGame(gameRef.current);
    }, []);

    const stopWaiting = useCallback(() => window.clearTimeout(moveTimeout.current), []);

    const apply = useCallback(
        async (message: WebSocketMessage, isCurrent: () => boolean) => {
            if (message.type === "TURN_CHANGE") {
                const { player } = message.payload as { player?: string };
                if (!player) {
                    return;
                }
                if (gameRef.current.table?.player === player) {
                    await motion.sweepTable();
                    if (!isCurrent()) {
                        return;
                    }
                    update(() => ({ table: null, previous: [], passed: [] }));
                }
                update(({ passed }) => ({ turn: player, passed: passed.filter((other) => other !== player) }));
                return;
            }

            if (message.type === "MOVE_PLAYED") {
                const { player, cards, remaining_cards } = message.payload as {
                    player?: string;
                    cards?: string[];
                    remaining_cards?: number;
                };
                if (!player || !Array.isArray(cards)) {
                    return;
                }
                if (player === uuid) {
                    stopWaiting();
                }
                if (cards.length === 0) {
                    update(({ passed }) => ({
                        passed: [...passed, player],
                        turn: "",
                        lastActor: player,
                        ...(player === uuid && { isSending: false, selected: [] }),
                    }));
                    await pause(PASS_PAUSE_MS * speedRef.current);
                    return;
                }

                const played = sortByRank(cards);
                // After a reconnect the server repeats the last play. GAME_STARTED already included it,
                // and older servers send no TURN_CHANGE after it, so the turn must stay as it is.
                if (remaining_cards !== undefined && remaining_cards === gameRef.current.counts[player]) {
                    return;
                }
                motion.beforePlay(player, played);
                update(({ hand, selected, counts, table, passed }) => {
                    const left = hand.filter((card) => player !== uuid || !cards.includes(card));
                    return {
                        hand: left,
                        selected: selected.filter((card) => left.includes(card)),
                        counts: {
                            ...counts,
                            [player]: remaining_cards ?? Math.max(0, counts[player] - cards.length),
                        },
                        previous: table?.cards ?? [],
                        table: { player, cards: played },
                        passed: passed.filter((other) => other !== player),
                        turn: "",
                        lastActor: player,
                        ...(player === uuid && { isSending: false }),
                    };
                });
                await pause(PLAY_PAUSE_MS * speedRef.current);
                return;
            }

            if (message.type === "GAME_WON") {
                const { winner, winning_hand } = message.payload as { winner: string; winning_hand?: string[] };
                stopWaiting();
                // GAME_WON replaces MOVE_PLAYED on the final turn.
                const played = winning_hand?.length ? sortByRank(winning_hand) : [];
                if (played.length) {
                    motion.beforePlay(winner, played);
                }
                update(({ counts, table, hand }) => ({
                    winner,
                    hand: winner === uuid ? [] : hand,
                    counts: { ...counts, [winner]: 0 },
                    table: played.length ? { player: winner, cards: played } : table,
                    previous: [],
                    turn: "",
                    lastActor: winner,
                    selected: [],
                    isSending: false,
                }));
            }
        },
        [motion, stopWaiting, update, uuid]
    );

    const playBack = useCallback(async () => {
        if (isPlayingBack.current) {
            return;
        }
        isPlayingBack.current = true;
        const id = playbackId.current;
        const isCurrent = () => playbackId.current === id;
        while (isCurrent() && queue.current.length > 0) {
            await apply(queue.current.shift()!, isCurrent);
        }
        if (isCurrent()) {
            isPlayingBack.current = false;
        }
    }, [apply]);

    const stopPlayback = useCallback(() => {
        playbackId.current += 1;
        isPlayingBack.current = false;
        queue.current = [];
        stopWaiting();
    }, [stopWaiting]);

    // A layout effect, so that no message is missed between GAME_STARTED and the first paint.
    useLayoutEffect(() => {
        const stopListening = socket?.addMessageListener((data: string) => {
            let message: WebSocketMessage;
            try {
                message = JSON.parse(data);
            } catch {
                return; // GameRoom reports unreadable messages
            }

            if (message.type === "GAME_STARTED") {
                const start = parseGameStart(message.payload);
                if (start) {
                    stopPlayback();
                    if (isNewDeal(start)) {
                        motion.beforeDeal();
                    }
                    update(() => createGame(start, uuid));
                }
            } else if (["MOVE_PLAYED", "TURN_CHANGE", "GAME_WON"].includes(message.type)) {
                queue.current.push(message);
                void playBack();
            }
        });
        return () => {
            stopListening?.();
            stopPlayback();
        };
    }, [motion, playBack, socket, stopPlayback, update, uuid]);

    // The first deal: this component mounts because of it, so nothing announced it. Before the first
    // paint, or the whole hand would show for a moment before it is dealt.
    useLayoutEffect(() => {
        if (isNewDeal(initialGame)) {
            motion.beforeDeal();
            update(() => ({}));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const sendMove = useCallback(
        (cards: string[]) => {
            if (gameRef.current.isSending || !socket?.isConnected()) {
                return;
            }
            socket.send(JSON.stringify({ type: "MOVE", payload: { cards } }));
            setMoveError(false);
            update(() => ({ isSending: true }));
            moveTimeout.current = window.setTimeout(() => {
                setMoveError(true);
                update(() => ({ isSending: false }));
            }, MOVE_TIMEOUT_MS);
        },
        [socket, update]
    );

    const select = useCallback(
        (cards: string[]) => {
            setMoveError(false);
            update(() => ({ selected: cards }));
        },
        [update]
    );

    const setHandOrder = useCallback((hand: string[]) => update(() => ({ hand })), [update]);

    return {
        game,
        /** The server did not accept the last move. */
        moveError,
        tableHand: game.table && readHand(game.table.cards),
        /** The first play of a game has to include the 3 of diamonds. */
        isOpening: game.hand.length === HAND_SIZE && game.hand.includes("3D"),
        select,
        sendMove,
        setHandOrder,
    };
};
