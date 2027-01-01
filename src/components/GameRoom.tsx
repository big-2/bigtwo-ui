import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useSessionContext } from "../contexts/SessionContext";
import { getStoredSession } from "../services/session";
import { RoomResponse, addBotToRoom, removeBotFromRoom, getRoomStats } from "../services/api";
import GameScreen from "./GameScreen";
import RoomLobby from "./RoomLobby";
import { GameStart, parseGameStart } from "../hooks/useGame";
import { WebSocketMessage } from "../types.websocket";
import { RoomStats } from "../types.stats";
import { ReconnectingWebSocket, ConnectionState } from "../services/websocket-reconnect";
import { extractSessionIdFromJWT } from "../utils/jwt";
import { Dialog, DialogContent, CENTERED_DIALOG } from "./ui/dialog";
import { cn } from "../lib/utils";

interface GameRoomProps {
    roomId: string;
    username: string;
    roomDetails: RoomResponse | null;
}

type MessageHandler = (message: WebSocketMessage) => void;
export type BotDifficulty = "easy" | "ai" | "expert";

/** Router state set by "Play bots" on the home page. */
export interface RoomLocationState {
    fillWithBots?: BotDifficulty;
}

const NOTICE_MS = 5000;

const normalizeBotDifficulty = (difficulty?: string): BotDifficulty => {
    const normalized = difficulty?.toLowerCase();
    if (normalized === "ai" || normalized === "expert") {
        return normalized;
    }

    return "easy";
};

const GameRoom: React.FC<GameRoomProps> = ({ roomId, username, roomDetails }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { avatar } = useSessionContext();
    const socketRef = useRef<ReconnectingWebSocket | null>(null);
    const lastConnectionStateRef = useRef<ConnectionState | null>(null);
    const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.DISCONNECTED);
    const [uuidToName, setUuidToName] = useState<Record<string, string>>({});
    const [playerUuidsOrdered, setPlayerUuidsOrdered] = useState<string[]>([]);
    const [hostName, setHostName] = useState<string>(roomDetails?.host_name || "");
    const [hostUuid, setHostUuid] = useState<string | undefined>(undefined);
    const [game, setGame] = useState<GameStart | null>(null);
    const [selfUuid, setSelfUuid] = useState<string>("");
    const [botUuids, setBotUuids] = useState<Set<string>>(new Set());
    const [readyPlayers, setReadyPlayers] = useState<Set<string>>(new Set());
    const [avatars, setAvatars] = useState<Record<string, string>>({});
    const [botDifficultyByUuid, setBotDifficultyByUuid] = useState<Record<string, BotDifficulty>>({});
    const [addingBot, setAddingBot] = useState(false);
    const [roomStats, setRoomStats] = useState<RoomStats | null>(null);
    const [connectedPlayers, setConnectedPlayers] = useState<Set<string>>(new Set());
    const [notice, setNotice] = useState<string | null>(null);
    // Set by "Play bots": deal as soon as the bots are seated.
    const [isAutoDealing, setIsAutoDealing] = useState(false);
    const [connectedElsewhere, setConnectedElsewhere] = useState(false);

    useEffect(() => {
        const stored = getStoredSession();
        if (stored?.session_id) {
            // Extract session_id from JWT payload (this is the player identifier)
            const sessionId = extractSessionIdFromJWT(stored.session_id);
            if (sessionId) {
                setSelfUuid(sessionId);
            }
        }
    }, []);

    useEffect(() => {
        if (!notice) return;
        const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
        return () => window.clearTimeout(timer);
    }, [notice]);

    // Fetch initial stats when room loads
    useEffect(() => {
        const loadInitialStats = async () => {
            try {
                const stats = await getRoomStats(roomId);
                setRoomStats(stats);
            } catch (error) {
                console.error('Failed to load room stats:', error);
                // Set default empty stats state on error (non-404 errors)
                // 404 is expected for rooms with no games played yet
                setRoomStats({
                    room_id: roomId,
                    games_played: 0,
                    player_stats: {}
                });
            }
        };

        void loadInitialStats();
    }, [roomId]);

    // WebSocket message handlers
    // Update handlers when dependencies change
    useEffect(() => {
        messageHandlers.current = {
            PLAYERS_LIST: (message) => {
                const payload = message.payload as {
                    players?: string[];
                    mapping?: Record<string, string>;
                    avatars?: Record<string, string>;
                    bot_uuids?: string[];
                    bot_difficulties?: Record<string, BotDifficulty | string>;
                    ready_players?: string[];
                    host_uuid?: string | null;
                    connected_players?: string[];
                };
                const playersFromServer = payload?.players;
                const mapping = payload?.mapping;
                const botUuidsFromServer = payload?.bot_uuids;
                const botDifficultiesFromServer = payload?.bot_difficulties;
                const readyPlayersFromServer = payload?.ready_players;
                const hostUuidFromServer = payload?.host_uuid;
                const connectedFromServer = payload?.connected_players;

                // Update ordered players list from server (maintains join order)
                if (Array.isArray(playersFromServer)) {
                    setPlayerUuidsOrdered(playersFromServer);
                }

                setAvatars(payload?.avatars ?? {});

                if (mapping) {
                    setUuidToName(mapping);
                    const foundSelf = Object.keys(mapping).find((uuid) => mapping[uuid] === username);
                    if (foundSelf) setSelfUuid(foundSelf);

                    // Update host UUID from server if provided
                    if (hostUuidFromServer) {
                        setHostUuid(hostUuidFromServer);
                        setHostName(mapping[hostUuidFromServer] || hostUuidFromServer);
                    } else {
                        // Fallback to deriving from host name (for backwards compatibility)
                        setHostUuid((currentHostUuid) => {
                            if (currentHostUuid && mapping[currentHostUuid]) {
                                return currentHostUuid;
                            }

                            const derivedHost = Object.entries(mapping).find(([, name]) => name === hostName)?.[0];
                            return derivedHost ?? currentHostUuid;
                        });
                    }

                    // Use bot UUIDs from server if available
                    if (Array.isArray(botUuidsFromServer)) {
                        setBotUuids(new Set(botUuidsFromServer));
                        setBotDifficultyByUuid(() => {
                            const next: Record<string, BotDifficulty> = {};

                            for (const botUuid of botUuidsFromServer) {
                                next[botUuid] = normalizeBotDifficulty(botDifficultiesFromServer?.[botUuid]);
                            }

                            return next;
                        });
                    }

                    // Update ready players from server
                    if (Array.isArray(readyPlayersFromServer)) {
                        setReadyPlayers(new Set(readyPlayersFromServer));
                    }

                    // Update connected players with type validation
                    if (Array.isArray(connectedFromServer)) {
                        // Filter to ensure all values are strings (UUIDs)
                        const validUuids = connectedFromServer.filter(
                            (uuid): uuid is string => typeof uuid === 'string'
                        );
                        setConnectedPlayers(new Set(validUuids));
                    }
                }
            },

            LEAVE: (message) => {
                const payload = message.payload as { player?: string };
                const leftPlayerUuid = payload?.player;
                if (!leftPlayerUuid) {
                    return;
                }

                console.log(`Player left: ${leftPlayerUuid}`);

                setUuidToName(currentMapping => {
                    const newMapping = { ...currentMapping };
                    delete newMapping[leftPlayerUuid];
                    return newMapping;
                });

                // Remove from ordered players list to maintain consistency
                setPlayerUuidsOrdered(prev => prev.filter(uuid => uuid !== leftPlayerUuid));

                // Clean up bot UUID if the leaving player is a bot
                setBotUuids(prev => {
                    const newSet = new Set(prev);
                    newSet.delete(leftPlayerUuid);
                    return newSet;
                });

                // Clean up connected players state
                setConnectedPlayers(prev => {
                    const newSet = new Set(prev);
                    newSet.delete(leftPlayerUuid);
                    return newSet;
                });

                // Remove bot difficulty metadata if this player was a bot
                setBotDifficultyByUuid((prev) => {
                    if (!(leftPlayerUuid in prev)) {
                        return prev;
                    }

                    const next = { ...prev };
                    delete next[leftPlayerUuid];
                    return next;
                });
            },

            HOST_CHANGE: (message) => {
                const payload = message.payload as { host?: string; host_uuid?: string };
                const newHostName = payload?.host;
                const newHostUuid = payload?.host_uuid;

                if (!newHostUuid) {
                    console.warn("HOST_CHANGE message missing host_uuid");
                    return;
                }

                console.log(`New host: ${newHostName} (${newHostUuid})`);

                // Update host state with UUID from server
                setHostUuid(newHostUuid);
                if (newHostName) {
                    setHostName(newHostName);
                }

                if (newHostUuid === selfUuid) {
                    setNotice("You are now the host.");
                }
            },
            READY: (message) => {
                const payload = message.payload as {
                    player_uuid?: string;
                    is_ready?: boolean;
                };

                if (!payload?.player_uuid || typeof payload?.is_ready !== "boolean") {
                    console.warn("READY message missing required fields");
                    return;
                }

                // Update ready state based on server confirmation
                setReadyPlayers(prev => {
                    const newSet = new Set(prev);
                    if (payload.is_ready) {
                        newSet.add(payload.player_uuid!);
                    } else {
                        newSet.delete(payload.player_uuid!);
                    }
                    return newSet;
                });
            },

            GAME_STARTED: (message) => {
                const start = parseGameStart(message.payload);
                if (!start) {
                    return;
                }

                setGame(start);

                // Clear ready states to mirror backend behavior (backend clears ready states when game starts)
                // This ensures when players return to lobby, they see correct (empty) ready state
                setReadyPlayers(new Set());
            },

            // GameScreen follows these itself
            MOVE_PLAYED: () => undefined,
            TURN_CHANGE: () => undefined,
            // Afterwards the server has no game for the room, so a refresh shows the lobby
            GAME_WON: () => undefined,

            // The server still relays chat from older clients
            CHAT: () => undefined,

            ERROR: (message) => {
                const payload = message.payload as { message?: string; error_type?: string };
                console.error("Error from server:", payload?.message);

                if (payload?.error_type === "connected_elsewhere") {
                    setConnectedElsewhere(true);
                    return;
                }

                // If this is a ready-related error, revert optimistic update
                if (payload?.error_type === "ready" || payload?.message?.toLowerCase().includes("ready")) {
                    // Request fresh player list to sync ready state
                    console.log("Ready error detected, state will be synced via PLAYERS_LIST");
                }

                if (payload?.message) {
                    setNotice(payload.message);
                }
            },

            // Bot message handlers
            BOT_ADDED: (message) => {
                const payload = message.payload as {
                    bot_uuid?: string;
                    bot_name?: string;
                    bot_difficulty?: string;
                };
                const botUuid = payload?.bot_uuid;
                const botName = payload?.bot_name ?? "Bot";
                const resolvedDifficulty = normalizeBotDifficulty(payload?.bot_difficulty);

                if (!botUuid) {
                    return;
                }

                console.log(`Bot added: ${botName} (${botUuid})`);

                setBotUuids(prev => new Set([...prev, botUuid]));
                setBotDifficultyByUuid((prev) => ({
                    ...prev,
                    [botUuid]: resolvedDifficulty,
                }));
            },

            BOT_REMOVED: (message) => {
                const payload = message.payload as { bot_uuid?: string };
                const botUuid = payload?.bot_uuid;

                if (!botUuid) {
                    return;
                }

                console.log(`Bot removed: ${botUuid}`);

                setBotUuids(prev => {
                    const newSet = new Set(prev);
                    newSet.delete(botUuid);
                    return newSet;
                });
                setBotDifficultyByUuid((prev) => {
                    if (!(botUuid in prev)) {
                        return prev;
                    }

                    const next = { ...prev };
                    delete next[botUuid];
                    return next;
                });
            },

            STATS_UPDATED: (message) => {
                const payload = message.payload as { room_stats?: RoomStats };
                const stats = payload?.room_stats;

                // Validate the payload before updating state
                if (!stats?.room_id || stats.room_id !== roomId) {
                    console.warn("STATS_UPDATED message has invalid or mismatched room_id");
                    return;
                }

                setRoomStats(stats);
            },
        };
    }, [uuidToName, selfUuid, username, roomId, hostName]);

    const messageHandlers = useRef<Record<string, MessageHandler>>({});

    const processMessage = (msg: string) => {
        try {
            const message = JSON.parse(msg) as WebSocketMessage;
            const handler = messageHandlers.current[message.type];

            if (handler) {
                handler(message);
            } else {
                console.log(`Unhandled message type: ${message.type}`);
            }
        } catch (error) {
            console.error("Error processing WebSocket message:", error);
        }
    };

    // Establish WebSocket connection with automatic reconnection
    useEffect(() => {
        console.log(`Establishing WebSocket connection to room ${roomId}...`);

        const stored = getStoredSession();
        // Extract session_id from JWT (this is the player identifier)
        let identity = username;
        if (stored?.session_id) {
            const sessionId = extractSessionIdFromJWT(stored.session_id);
            identity = sessionId || username;
        }

        const socket = new ReconnectingWebSocket({
            roomId,
            playerName: identity,
            onMessage: processMessage,
            onStateChange: (state) => {
                setConnectionState(state);
                if (state === ConnectionState.CONNECTED_ELSEWHERE) {
                    setConnectedElsewhere(true);
                }

                // Track state transitions for logging
                if (lastConnectionStateRef.current === state) {
                    return;
                }
                lastConnectionStateRef.current = state;

                // Log connection state changes (connection status now shown in banner)
                if (state === ConnectionState.CONNECTED) {
                    console.log("Connected to game server");
                } else if (state === ConnectionState.RECONNECTING) {
                    console.log("Connection lost. Reconnecting...");
                } else if (state === ConnectionState.FAILED) {
                    console.log("Failed to reconnect. Please refresh the page.");
                } else if (state === ConnectionState.CONNECTED_ELSEWHERE) {
                    console.log("Room opened in another tab. This tab is inactive.");
                }
            },
            onConnectedElsewhere: () => setConnectedElsewhere(true),
            maxReconnectAttempts: 10,
            baseDelay: 1000,
            maxDelay: 30000,
        });

        socket.connect();
        socketRef.current = socket;

        return () => {
            console.log(`Closing WebSocket connection to room ${roomId}`);
            socket.close();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [roomId]);
    // Note: username is intentionally omitted - it's only used as a fallback if session_id
    // cannot be extracted. WebSocket authentication uses session_id (from localStorage JWT).
    // Including username would cause unnecessary reconnections when it changes.

    // Update host name from room details
    useEffect(() => {
        if (roomDetails?.host_name) {
            setHostName(roomDetails.host_name);
        }
    }, [roomDetails]);

    const handleToggleReady = () => {
        if (!currentUserUuid) {
            console.warn("Cannot toggle ready: user UUID not available");
            return;
        }

        const currentlyReady = readyPlayers.has(currentUserUuid);
        const newReadyState = !currentlyReady;

        // Optimistic update
        setReadyPlayers(prev => {
            const newSet = new Set(prev);
            if (newReadyState) {
                newSet.add(currentUserUuid);
            } else {
                newSet.delete(currentUserUuid);
            }
            return newSet;
        });

        if (socketRef.current?.isConnected()) {
            socketRef.current.send(JSON.stringify({
                type: "READY",
                payload: {
                    is_ready: newReadyState
                }
            }));
        }
    };

    const handleStartGame = () => {
        console.log("Start game button clicked");

        if (!socketRef.current?.isConnected()) {
            console.warn("Cannot start game: not connected");
            return;
        }

        socketRef.current.send(JSON.stringify({
            type: "START_GAME",
            payload: {}
        }));
    };

    const handleAddBot = useCallback(async (difficulty: BotDifficulty): Promise<boolean> => {
        setAddingBot(true);
        const bot = await addBotToRoom(roomId, difficulty);
        setAddingBot(false);

        if (!bot) {
            setNotice("Could not add the bot. Please try again.");
            return false;
        }
        setBotDifficultyByUuid((prev) => ({
            ...prev,
            [bot.uuid]: normalizeBotDifficulty(bot.difficulty),
        }));
        return true;
    }, [roomId]);

    const handleRemoveBot = useCallback(async (botUuid: string) => {
        try {
            const success = await removeBotFromRoom(roomId, botUuid);
            if (!success) {
                console.error("Failed to remove bot");
                setNotice("Could not remove the bot. Please try again.");
            }
        } catch (error) {
            console.error("Error removing bot:", error);
        }
    }, [roomId]);

    // Check if current user is the host using UUID mapping
    // Find the UUID that maps to the current username and see if that UUID maps to the host
    // Use the ordered players array from server to maintain join order
    const playerUuids = useMemo(() => {
        // If we have the ordered array from server, use it (filter to only include players in mapping)
        if (playerUuidsOrdered.length > 0) {
            return playerUuidsOrdered.filter(uuid => uuidToName[uuid] !== undefined);
        }
        // Fallback to Object.keys if server hasn't sent ordered array yet
        return Object.keys(uuidToName);
    }, [playerUuidsOrdered, uuidToName]);
    const currentUserUuid = selfUuid || playerUuids.find(uuid => uuidToName[uuid] === username);
    const derivedHostUuid = useMemo(() => {
        if (hostUuid) {
            return hostUuid;
        }

        return playerUuids.find(uuid => uuidToName[uuid] === hostName);
    }, [hostUuid, playerUuids, uuidToName, hostName]);
    const isHost = Boolean(currentUserUuid && derivedHostUuid && currentUserUuid === derivedHostUuid);

    // Calculate if all human (non-bot) players are ready
    const humanPlayers = playerUuids.filter(uuid => !botUuids.has(uuid));
    const readyHumanPlayers = humanPlayers.filter(uuid => readyPlayers.has(uuid));
    const allHumansReady = humanPlayers.length > 0 && humanPlayers.length === readyHumanPlayers.length;

    const canStartGame = playerUuids.length === 4 && allHumansReady;

    // "Play bots" on the home page lands here with a difficulty: fill the table, then deal.
    const isConnected = connectionState === ConnectionState.CONNECTED;
    const fillWithBots = (location.state as RoomLocationState | null)?.fillWithBots;
    useEffect(() => {
        if (!fillWithBots || !isConnected) return;

        // Forget the request first, so that going back or refreshing does not repeat it
        navigate(location.pathname, { replace: true, state: null });

        const fillTable = async () => {
            for (let seat = 0; seat < 3; seat++) {
                if (!(await handleAddBot(fillWithBots))) return;
            }
            socketRef.current?.send(JSON.stringify({ type: "READY", payload: { is_ready: true } }));
            setIsAutoDealing(true);
        };
        void fillTable();
    }, [fillWithBots, handleAddBot, isConnected, location.pathname, navigate]);

    useEffect(() => {
        if (isAutoDealing && canStartGame && isHost) {
            setIsAutoDealing(false);
            handleStartGame();
        }
    }, [canStartGame, isAutoDealing, isHost]);

    const handleReturnToLobby = () => {
        console.log("Returning to lobby view");

        // Simply update local UI state - no backend coordination needed
        // The player is still in the room, just viewing the lobby instead of game
        setGame(null);
        void getRoomStats(roomId)
            .then((stats) => {
                setRoomStats(stats);
            })
            .catch((error) => {
                console.error("Failed to refresh room stats after returning to lobby:", error);
            });
    };

    // Against bots there is nobody else to wait for.
    const handlePlayAgain = () => {
        handleReturnToLobby();
        socketRef.current?.send(JSON.stringify({ type: "READY", payload: { is_ready: true } }));
        setIsAutoDealing(true);
    };
    const canPlayAgain = isHost && humanPlayers.length === 1 && playerUuids.length === 4;

    const handleLeaveRoom = () => {
        console.log("Leave room button clicked");

        // Send LEAVE message if connected (fire-and-forget pattern)
        // Backend will handle cleanup on either LEAVE message or WebSocket close
        if (socketRef.current?.isConnected()) {
            socketRef.current.send(JSON.stringify({
                type: "LEAVE",
                payload: {}
            }));

            // Small delay to ensure message is flushed before WebSocket closes
            // This prevents race condition where navigation → component unmount → socket close
            // happens before the LEAVE message is transmitted
            setTimeout(() => navigate("/"), 50);
        } else {
            // If not connected, navigate immediately
            navigate("/");
        }
    };

    // The seal already marks bots, so drop the " Bot" that the server adds to their names
    const seatNames = useMemo(
        () =>
            Object.fromEntries(
                Object.entries(uuidToName).map(([uuid, name]) => [
                    uuid,
                    botUuids.has(uuid) ? name.replace(/ Bot$/, "") : name,
                ])
            ),
        [botUuids, uuidToName]
    );

    // Our own choice shows at once, and still shows if the server does not store avatars yet
    const seatAvatars = currentUserUuid && avatar ? { ...avatars, [currentUserUuid]: avatar } : avatars;

    const headerProps = { connectionState, notice };

    return (
        <>
            {/* Wait for our own uuid, because the game is laid out around it */}
            {game && currentUserUuid ? (
                <GameScreen
                    {...headerProps}
                    uuid={currentUserUuid}
                    roomId={roomId}
                    socket={socketRef.current}
                    initialGame={game}
                    mapping={seatNames}
                    avatars={seatAvatars}
                    botUuids={botUuids}
                    botDifficultyByUuid={botDifficultyByUuid}
                    onReturnToLobby={handleReturnToLobby}
                    onPlayAgain={canPlayAgain ? handlePlayAgain : undefined}
                    onExit={() => navigate("/")}
                />
            ) : (
                <RoomLobby
                    {...headerProps}
                    roomId={roomId}
                    players={playerUuids}
                    mapping={seatNames}
                    avatars={seatAvatars}
                    botUuids={botUuids}
                    botDifficultyByUuid={botDifficultyByUuid}
                    readyPlayers={readyPlayers}
                    connectedPlayers={connectedPlayers}
                    currentUserUuid={currentUserUuid}
                    hostUuid={derivedHostUuid}
                    roomStats={roomStats}
                    isAddingBot={addingBot}
                    canStartGame={canStartGame}
                    onAddBot={handleAddBot}
                    onRemoveBot={handleRemoveBot}
                    onToggleReady={handleToggleReady}
                    onStartGame={handleStartGame}
                    onLeave={handleLeaveRoom}
                />
            )}

            {/* No onOpenChange: this tab has lost its seat, so one of the buttons has to be used */}
            <Dialog open={connectedElsewhere}>
                <DialogContent title="Room open in another tab" hideCloseButton className={cn(CENTERED_DIALOG, "gap-4")}>
                    <p className="text-muted-foreground">This tab is no longer active.</p>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => navigate("/")}
                            className="press h-12 flex-1 rounded-xl border-[1.5px] font-medium"
                        >
                            Home
                        </button>
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
                            className="press h-12 flex-1 rounded-xl bg-primary font-medium text-primary-foreground"
                        >
                            Use this tab
                        </button>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
};

export default GameRoom;
