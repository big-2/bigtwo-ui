import { useState } from "react";
import { Link as LinkIcon } from "lucide-react";
import { cn } from "../lib/utils";
import { ConnectionState } from "../services/websocket-reconnect";
import { RoomStats } from "../types.stats";
import { LastGameReviewButton } from "./GameReview";
import type { BotDifficulty } from "./GameRoom";
import RoomHeader from "./RoomHeader";
import Seal from "./Seal";
import SealPicker from "./SealPicker";

const SEATS = 4;
const MIN_STREAK_SHOWN = 2;

export const BOT_LEVELS: Array<{ value: BotDifficulty; label: string }> = [
    { value: "easy", label: "Easy" },
    { value: "ai", label: "AI" },
    { value: "expert", label: "Expert" },
];

interface RoomLobbyProps {
    roomId: string;
    players: string[];
    mapping: Record<string, string>;
    avatars: Record<string, string>;
    botUuids: Set<string>;
    botDifficultyByUuid: Record<string, BotDifficulty>;
    readyPlayers: Set<string>;
    connectedPlayers: Set<string>;
    currentUserUuid?: string;
    hostUuid?: string;
    roomStats: RoomStats | null;
    isAddingBot: boolean;
    canStartGame: boolean;
    connectionState: ConnectionState;
    notice: string | null;
    onAddBot: (difficulty: BotDifficulty) => void;
    onRemoveBot: (botUuid: string) => void;
    onToggleReady: () => void;
    onStartGame: () => void;
    onLeave: () => void;
}

/** A running total for this room. */
const Score = ({ label, value = 0 }: { label: string; value?: number }) => (
    <div className="flex flex-col-reverse">
        <dt className="whitespace-nowrap text-sm leading-4 text-muted-foreground">{label}</dt>
        <dd className="figures text-[26px] font-medium leading-7">{value}</dd>
    </div>
);

const RoomLobby = ({
    roomId,
    players,
    mapping,
    avatars,
    botUuids,
    botDifficultyByUuid,
    readyPlayers,
    connectedPlayers,
    currentUserUuid,
    hostUuid,
    roomStats,
    isAddingBot,
    canStartGame,
    connectionState,
    notice,
    onAddBot,
    onRemoveBot,
    onToggleReady,
    onStartGame,
    onLeave,
}: RoomLobbyProps) => {
    const [linkLabel, setLinkLabel] = useState("Copy link");
    const [isPickingSeal, setIsPickingSeal] = useState(false);

    const isHost = Boolean(currentUserUuid) && currentUserUuid === hostUuid;
    const isReady = Boolean(currentUserUuid && readyPlayers.has(currentUserUuid));
    const gamesPlayed = roomStats?.games_played ?? 0;
    const openSeats = Math.max(0, SEATS - players.length);
    const unready = players.filter((player) => !botUuids.has(player) && !readyPlayers.has(player));

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(`${window.location.origin}/room/${roomId}`);
            setLinkLabel("Link copied");
        } catch {
            setLinkLabel("Could not copy");
        }
        window.setTimeout(() => setLinkLabel("Copy link"), 2000);
    };

    const getWaitingLabel = () => {
        if (openSeats > 0) {
            return `Waiting for ${openSeats} more`;
        }
        if (unready.length > 0) {
            return unready.length === 1 ? `Waiting for ${mapping[unready[0]]}` : `Waiting for ${unready.length} players`;
        }
        return `Waiting for ${hostUuid && mapping[hostUuid] ? mapping[hostUuid] : "the host"} to deal`;
    };

    const getPlayerDetails = (player: string) => {
        const streak = roomStats?.player_stats[player]?.current_win_streak ?? 0;
        return [
            player === currentUserUuid && "You",
            player === hostUuid && "Host",
            botUuids.has(player) &&
                `${BOT_LEVELS.find(({ value }) => value === botDifficultyByUuid[player])?.label ?? "Easy"} bot`,
            streak >= MIN_STREAK_SHOWN && `${streak} in a row`,
        ]
            .filter(Boolean)
            .join(", ");
    };

    const renderPlayer = (player: string) => {
        const isBot = botUuids.has(player);
        const isPlayerReady = isBot || readyPlayers.has(player);
        const isAway = !isBot && !connectedPlayers.has(player);
        const seal = (
            <Seal
                playerUuid={player}
                avatar={avatars[player]}
                isBot={isBot}
                size={120}
                className={cn(
                    "md:h-[120px] md:w-[120px]",
                    gamesPlayed > 0 ? "h-16 w-16" : "h-[84px] w-[84px]",
                    isAway && "opacity-30"
                )}
            />
        );

        return (
            <li
                key={player}
                className={cn(
                    "flex min-h-[190px] min-w-0 flex-col items-center justify-center rounded-[18px] border-[1.5px] p-3 text-center transition-colors md:min-h-[320px]",
                    isPlayerReady && !isAway && "border-card bg-card"
                )}
            >
                {player === currentUserUuid ? (
                    <button
                        type="button"
                        aria-label="Change your seal"
                        title="Change your seal"
                        onClick={() => setIsPickingSeal(true)}
                        className="press rounded-[26%]"
                    >
                        {seal}
                    </button>
                ) : (
                    seal
                )}
                <p className="mt-2.5 max-w-full truncate text-[17px] font-medium">{mapping[player]}</p>
                <p className="max-w-full text-[15px] leading-5 text-muted-foreground">{getPlayerDetails(player) || "\u00a0"}</p>
                {gamesPlayed > 0 && (
                    <dl className="my-2 flex justify-center gap-4 md:gap-8">
                        <Score label="Wins" value={roomStats?.player_stats[player]?.wins} />
                        <Score label="Cards left" value={roomStats?.player_stats[player]?.cards_remaining} />
                    </dl>
                )}
                {isBot ? (
                    isHost && (
                        <button
                            type="button"
                            aria-label={`Remove ${mapping[player]}`}
                            onClick={() => onRemoveBot(player)}
                            className="press -mb-3 h-11 px-4 text-[15px] text-muted-foreground underline underline-offset-[3px]"
                        >
                            Remove
                        </button>
                    )
                ) : (
                    <p className="text-[15px] leading-5 text-muted-foreground">
                        {isAway ? "Disconnected" : isPlayerReady ? "Ready" : "Not ready"}
                    </p>
                )}
            </li>
        );
    };

    const mainButton = "press h-14 min-w-0 flex-1 truncate rounded-xl border-[1.5px] px-3 text-[17px] font-medium";

    return (
        <div className="flex min-h-dvh w-full flex-col">
            <RoomHeader
                backLabel="Leave room"
                onBack={onLeave}
                connectionState={connectionState}
                notice={notice}
            />
            <main className="mx-auto flex w-full max-w-[1196px] flex-1 flex-col px-4 pt-3 md:px-6">
                <div className="mb-4 flex items-center justify-between gap-3 md:mb-8">
                    <div className="min-w-0">
                        <h1 className="break-words text-[27px] leading-tight tracking-[-0.03em] md:text-[52px]">
                            {roomId}
                        </h1>
                        {gamesPlayed > 0 && (
                            <p className="text-[15px] leading-5 text-muted-foreground">
                                {gamesPlayed} {gamesPlayed === 1 ? "game" : "games"} played
                            </p>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={handleCopyLink}
                        className="press flex h-12 flex-shrink-0 items-center gap-2 rounded-xl bg-card px-4 text-base font-medium"
                    >
                        <LinkIcon className="h-[18px] w-[18px]" />
                        <span aria-live="polite">{linkLabel}</span>
                    </button>
                </div>

                {gamesPlayed > 0 && (
                    <div className="mb-3 empty:hidden md:-mt-4">
                        {/* Keyed so that each finished game is looked up afresh */}
                        <LastGameReviewButton key={gamesPlayed} roomId={roomId} />
                    </div>
                )}

                <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-4">
                    {players.map(renderPlayer)}
                    {Array.from({ length: openSeats }, (_, index) => (
                        <li
                            key={`open-${index}`}
                            className="flex min-h-[190px] flex-col items-center justify-center rounded-[18px] border-[1.5px] p-3 text-[15px] text-muted-foreground md:min-h-[320px]"
                        >
                            {isHost ? (
                                <>
                                    <p className="mb-2.5">Add a bot</p>
                                    <div className="flex w-full max-w-[200px] flex-col gap-1.5">
                                        {BOT_LEVELS.map(({ value, label }) => (
                                            <button
                                                key={value}
                                                type="button"
                                                aria-label={`Add ${label} bot`}
                                                disabled={isAddingBot}
                                                onClick={() => onAddBot(value)}
                                                className="press h-11 rounded-[10px] bg-card text-base font-medium text-foreground disabled:opacity-60"
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                </>
                            ) : (
                                <p>Open seat</p>
                            )}
                        </li>
                    ))}
                </ul>

                <div className="sticky bottom-0 mx-auto mt-auto flex w-full gap-2 bg-background pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:mt-5 md:max-w-[480px]">
                    {isReady ? (
                        <>
                            <button
                                type="button"
                                onClick={onToggleReady}
                                className="press h-14 flex-shrink-0 rounded-xl bg-card px-4 text-[17px] font-medium"
                            >
                                Not ready
                            </button>
                            {isHost && canStartGame ? (
                                <button
                                    type="button"
                                    onClick={onStartGame}
                                    className={cn(mainButton, "border-primary bg-primary text-primary-foreground")}
                                >
                                    Deal
                                </button>
                            ) : (
                                <button type="button" disabled className={cn(mainButton, "text-muted-foreground")}>
                                    {getWaitingLabel()}
                                </button>
                            )}
                        </>
                    ) : (
                        <button
                            type="button"
                            onClick={onToggleReady}
                            className={cn(mainButton, "border-primary bg-primary text-primary-foreground")}
                        >
                            I’m ready
                        </button>
                    )}
                </div>
            </main>
            <SealPicker open={isPickingSeal} onOpenChange={setIsPickingSeal} />
        </div>
    );
};

export default RoomLobby;
