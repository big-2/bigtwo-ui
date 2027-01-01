import { useState } from "react";
import { Link as LinkIcon } from "lucide-react";
import { cn } from "../lib/utils";
import { ConnectionState } from "../services/websocket-reconnect";
import { RoomStats } from "../types.stats";
import { type PendingBot, SEATS } from "../utils/seats";
import { LastGameReviewButton } from "./GameReview";
import type { BotDifficulty } from "./GameRoom";
import RoomHeader from "./RoomHeader";
import Seal from "./Seal";
import SealPicker from "./SealPicker";

const MIN_STREAK_SHOWN = 2;

export const BOT_LEVELS: Array<{ value: BotDifficulty; label: string }> = [
    { value: "easy", label: "Easy" },
    { value: "ai", label: "AI" },
    { value: "expert", label: "Expert" },
];

const botLabel = (level?: BotDifficulty) => `${BOT_LEVELS.find(({ value }) => value === level)?.label ?? "Easy"} bot`;

interface RoomLobbyProps {
    roomId: string;
    players: string[];
    /** Who sits in each of the four places. */
    seats: (string | null)[];
    pendingBots: PendingBot<BotDifficulty>[];
    mapping: Record<string, string>;
    avatars: Record<string, string>;
    botUuids: Set<string>;
    botDifficultyByUuid: Record<string, BotDifficulty>;
    readyPlayers: Set<string>;
    connectedPlayers: Set<string>;
    currentUserUuid?: string;
    hostUuid?: string;
    roomStats: RoomStats | null;
    canStartGame: boolean;
    connectionState: ConnectionState;
    notice: string | null;
    onAddBot: (difficulty: BotDifficulty, seat: number) => void;
    onRemoveBot: (botUuid: string) => void;
    onToggleReady: () => void;
    onStartGame: () => void;
    onLeave: () => void;
}

/** A running total for this room. */
const Score = ({ label, value }: { label: string; value?: number | "" }) => (
    <div className="flex flex-col-reverse">
        <dt className="whitespace-nowrap text-sm leading-4 text-muted-foreground">{label}</dt>
        <dd className="figures text-[26px] font-medium leading-7">{value || 0}</dd>
    </div>
);

const RoomLobby = ({
    roomId,
    players,
    seats,
    pendingBots,
    mapping,
    avatars,
    botUuids,
    botDifficultyByUuid,
    readyPlayers,
    connectedPlayers,
    currentUserUuid,
    hostUuid,
    roomStats,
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
    // Every seat the same size, whoever takes it
    const seatHeight = gamesPlayed > 0 ? "h-[250px] md:h-[360px]" : "h-[212px] md:h-[320px]";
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
                botLabel(botDifficultyByUuid[player]),
            streak >= MIN_STREAK_SHOWN && `${streak} in a row`,
        ]
            .filter(Boolean)
            .join(", ");
    };

    const seatButton = "press -my-1.5 h-11 px-4 underline underline-offset-[3px]";

    const sealClass = cn("md:h-[120px] md:w-[120px]", gamesPlayed > 0 ? "h-16 w-16" : "h-[84px] w-[84px]");
    const seatClass = cn(
        "flex min-w-0 flex-col items-center justify-center rounded-[18px] border-[1.5px] p-3 text-center",
        seatHeight
    );
    const scores = (player?: string) =>
        gamesPlayed > 0 && (
            <dl className="my-2 flex justify-center gap-4 md:gap-8">
                <Score label="Wins" value={player && roomStats?.player_stats[player]?.wins} />
                <Score label="Cards left" value={player && roomStats?.player_stats[player]?.cards_remaining} />
            </dl>
        );

    /** A bot on its way, laid out as it will be once it is here. */
    const renderPending = ({ seat, level, name }: PendingBot<BotDifficulty>) => (
        // The same key as the bot will have, so that it turns into it
        <li key={`bot-${seat}`} className={cn(seatClass, "border-card bg-card")}>
            <Seal playerUuid="" isBot size={120} className={sealClass} />
            <p className="mt-2.5 max-w-full truncate text-[17px] font-medium">{name?.replace(/ Bot$/, "") ?? "\u00a0"}</p>
            <p className="max-w-full truncate text-[15px] leading-5 text-muted-foreground">{botLabel(level)}</p>
            {scores()}
            <div className="h-8" />
        </li>
    );

    const renderPlayer = (player: string, seat: number) => {
        const isBot = botUuids.has(player);
        const isPlayerReady = isBot || readyPlayers.has(player);
        const isAway = !isBot && !connectedPlayers.has(player);
        const seal = (
            <Seal
                playerUuid={player}
                avatar={avatars[player]}
                isBot={isBot}
                size={120}
                className={cn(sealClass, isAway && "opacity-30")}
            />
        );

        return (
            <li
                key={isBot ? `bot-${seat}` : player}
                className={cn(seatClass, "transition-colors", isPlayerReady && !isAway && "border-card bg-card")}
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
                <p className="max-w-full truncate text-[15px] leading-5 text-muted-foreground">{getPlayerDetails(player) || "\u00a0"}</p>
                {scores(player)}
                <div className="flex h-8 w-full items-center justify-center text-[15px] text-muted-foreground">
                    {isBot ? (
                        isHost && (
                            <button
                                type="button"
                                aria-label={`Remove ${mapping[player]}`}
                                onClick={() => onRemoveBot(player)}
                                className={seatButton}
                            >
                                Remove
                            </button>
                        )
                    ) : player === currentUserUuid && isReady ? (
                        <button type="button" onClick={onToggleReady} className={seatButton}>
                            Not ready yet?
                        </button>
                    ) : isAway ? (
                        "Disconnected"
                    ) : isPlayerReady ? (
                        "Ready"
                    ) : (
                        "Not ready"
                    )}
                </div>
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
                        className="press flex h-12 w-[164px] flex-shrink-0 items-center justify-center gap-2 rounded-xl bg-card px-4 text-base font-medium"
                    >
                        <LinkIcon className="h-[18px] w-[18px]" />
                        <span aria-live="polite">{linkLabel}</span>
                    </button>
                </div>

                {gamesPlayed > 0 && (
                    <div className="mb-3 min-h-10 md:-mt-4">
                        {/* Keyed so that each finished game is looked up afresh */}
                        <LastGameReviewButton key={gamesPlayed} roomId={roomId} />
                    </div>
                )}

                <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-4">
                    {seats.map((player, seat) => {
                        if (player) return renderPlayer(player, seat);
                        const pending = pendingBots.find((bot) => bot.seat === seat);
                        if (pending) return renderPending(pending);
                        return (
                            <li
                                key={`open-${seat}`}
                                className={cn(
                                    "flex flex-col items-center justify-center rounded-[18px] border-[1.5px] p-3 text-[15px] text-muted-foreground",
                                    seatHeight
                                )}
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
                                                    onClick={() => onAddBot(value, seat)}
                                                    className="press h-11 rounded-[10px] bg-card text-base font-medium text-foreground"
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
                        );
                    })}
                </ul>

                <div className="sticky bottom-0 mx-auto mt-auto flex w-full gap-2 bg-background pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:mt-5 md:max-w-[480px]">
                    {!isReady ? (
                        <button
                            key="ready"
                            type="button"
                            onClick={onToggleReady}
                            className={cn(mainButton, "border-primary bg-primary text-primary-foreground")}
                        >
                            I’m ready
                        </button>
                    ) : isHost && canStartGame ? (
                        <button
                            key="deal"
                            type="button"
                            onClick={onStartGame}
                            className={cn(mainButton, "border-primary bg-primary text-primary-foreground")}
                        >
                            Deal
                        </button>
                    ) : (
                        <button key="wait" type="button" disabled className={cn(mainButton, "text-muted-foreground")}>
                            {getWaitingLabel()}
                        </button>
                    )}
                </div>
            </main>
            <SealPicker open={isPickingSeal} onOpenChange={setIsPickingSeal} />
        </div>
    );
};

export default RoomLobby;
