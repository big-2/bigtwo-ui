import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownUp } from "lucide-react";
import { useSettings } from "../contexts/SettingsContext";
import { GameStart, useGame } from "../hooks/useGame";
import { useKeyboardShortcuts } from "../hooks/useKeyboardShortcuts";
import { usePostGameFeedback } from "../hooks/usePostGameFeedback";
import { useTableMotion } from "../hooks/useTableMotion";
import { useViewport } from "../hooks/useViewport";
import { cn } from "../lib/utils";
import { ConnectionState, type GameSocket } from "../services/websocket-reconnect";
import { FeedbackBotDifficulty } from "../types.feedback";
import { beats, cardName, readHand, sortByRank, sortBySuit, suggestHands, withArticle } from "../utils/bigTwoHands";
import { getTableSizes, TableSizes } from "../utils/tableSizes";
import CardFace, { cardColour, rankLabel, SuitIcon } from "./CardFace";
import GameOver from "./GameOver";
import type { ReviewSource } from "./GameReview";
import Hand from "./Hand";
import PostGameFeedback from "./PostGameFeedback";
import RoomHeader from "./RoomHeader";
import Seal from "./Seal";
import { CENTERED_DIALOG, Dialog, DialogClose, DialogContent } from "./ui/dialog";

interface GameScreenProps {
    uuid: string;
    roomId: string;
    socket: GameSocket | null;
    initialGame: GameStart;
    mapping: Record<string, string>;
    avatars: Record<string, string>;
    botUuids: Set<string>;
    botDifficultyByUuid: Record<string, FeedbackBotDifficulty>;
    connectionState: ConnectionState;
    notice: string | null;
    onReturnToLobby: () => void;
    /** Deals again at once. Left out when other people have to agree first. */
    onPlayAgain?: () => void;
    onExit: () => void;
    /**
     * Set for a game against bots on this device. `onExit` then goes back to the list of games.
     */
    local?: { source: ReviewSource; gameId: string };
}

const LOW_CARD_COUNT = 4;
// Long enough to see what was played before the turn moves on, even with animations off.
const AUTO_PASS_DELAY_MS = 900;
/** How long the winning play stays on the table before the results. */
const WIN_PAUSE_MS = 1600;

const TableCards = ({ cards, sizes, isPrevious }: { cards: string[]; sizes: TableSizes["play"]; isPrevious?: boolean }) => (
    <div className="flex" style={{ gap: Math.round(sizes.width / 13) }}>
        {cards.map((card) => (
            <div
                key={card}
                {...(isPrevious ? { "data-previous-card": "" } : { "data-table-card": "", role: "img", "aria-label": cardName(card) })}
                className="relative flex-shrink-0 bg-white"
                style={{ width: sizes.width, height: sizes.height, borderRadius: sizes.radius }}
            >
                <CardFace
                    card={card}
                    rankSize={sizes.rank}
                    suitSize={Math.round(sizes.rank * 0.62)}
                    padding={sizes.padding}
                    pipSize={sizes.pip}
                />
            </div>
        ))}
    </div>
);

interface OpponentProps {
    uuid: string;
    name: string;
    avatar?: string;
    isBot: boolean;
    count: number;
    hasTurn: boolean;
    hasPassed: boolean;
    hasWon: boolean;
    size: number;
}

const Opponent = ({ uuid, name, avatar, isBot, count, hasTurn, hasPassed, hasWon, size }: OpponentProps) => (
    <div
        role="group"
        aria-label={
            hasWon
                ? `${name}, won`
                : `${name}, ${hasPassed ? "passed, " : ""}${count} ${count === 1 ? "card" : "cards"} left`
        }
        className="flex min-w-0 flex-col items-center"
    >
        <div
            data-seat={uuid}
            className={cn("relative border-[3px] p-1 transition-colors", hasTurn ? "border-low" : "border-transparent")}
            style={{ borderRadius: size * 0.26 + 3 }}
        >
            <Seal
                playerUuid={uuid}
                avatar={avatar}
                isBot={isBot}
                size={size}
                className={cn("transition-opacity", hasPassed && "opacity-40")}
            />
            <span
                className={cn(
                    "figures absolute -bottom-0.5 -right-3 min-w-[30px] rounded-[9px] px-1.5 text-center text-xl font-semibold leading-7 shadow-[0_0_0_3px_hsl(var(--background))]",
                    hasWon || count < LOW_CARD_COUNT ? "bg-low text-background" : "bg-primary text-primary-foreground"
                )}
            >
                {hasWon ? "Won" : count}
            </span>
        </div>
        <div
            className={cn(
                "mt-1 max-w-full truncate px-1 text-sm leading-[18px]",
                hasPassed ? "text-muted-foreground" : "text-foreground"
            )}
        >
            {name}
        </div>
        <div className="h-[18px] text-sm leading-[18px] text-muted-foreground">{hasPassed && "Passed"}</div>
    </div>
);

const GameScreen = ({
    uuid,
    roomId,
    socket,
    initialGame,
    mapping,
    avatars,
    botUuids,
    botDifficultyByUuid,
    connectionState,
    notice,
    onReturnToLobby,
    onPlayAgain,
    onExit,
    local,
}: GameScreenProps) => {
    const { settings, speedRate } = useSettings();
    const viewport = useViewport();
    const root = useRef<HTMLDivElement>(null);
    const motion = useTableMotion(root, speedRate);
    const { game, moveError, tableHand, isOpening, select, sendMove, setHandOrder } = useGame({
        socket,
        uuid,
        initialGame,
        speedRate,
        motion,
    });
    const { hand, selected, table, turn, winner } = game;
    const [sortsBySuit, setSortsBySuit] = useState(false);
    const [focused, setFocused] = useState<string | null>(null);
    const [isLeaving, setIsLeaving] = useState(false);
    const [isReviewing, setIsReviewing] = useState(false);
    const [showsResults, setShowsResults] = useState(false);

    const sizes = getTableSizes(viewport.width, viewport.height, settings.layout);
    const isOver = winner !== null;
    const isMyTurn = turn === uuid && !isOver;

    useEffect(() => {
        if (!isOver) {
            setShowsResults(false);
            return;
        }
        const timer = window.setTimeout(() => setShowsResults(true), WIN_PAUSE_MS);
        return () => window.clearTimeout(timer);
    }, [isOver]);
    const canAct = isMyTurn && !game.isSending && connectionState === ConnectionState.CONNECTED;

    const pickedHand = useMemo(() => readHand(selected), [selected]);
    const missesOpeningCard = isOpening && !selected.includes("3D");
    const isPlayable = beats(pickedHand, tableHand) && !missesOpeningCard;
    const canPlay = canAct && isPlayable;
    const canPass = canAct && table !== null;

    // Every hand that could be played now, needed for the hints and for auto-pass.
    const playable = useMemo(
        () => (isMyTurn ? suggestHands(hand, table && readHand(table.cards), isOpening) : []),
        [hand, isMyTurn, isOpening, table]
    );
    const suggestions = settings.suggestHands ? playable : [];
    const mustPass = isMyTurn && table !== null && playable.length === 0;
    // A pass the server did not accept is left to the player, so that it is not sent again and again.
    const isAutoPassing = settings.autoPass && mustPass && !moveError;

    useEffect(() => {
        if (!isAutoPassing || !canPass) {
            return;
        }
        const timer = window.setTimeout(() => sendMove([]), AUTO_PASS_DELAY_MS);
        return () => window.clearTimeout(timer);
    }, [isAutoPassing, canPass, sendMove]);

    // Names stay readable after someone leaves the room mid-game.
    const knownNames = useRef<Record<string, string>>({});
    Object.assign(knownNames.current, mapping);
    const nameOf = (player: string) => (player === uuid ? "You" : knownNames.current[player] ?? "Player");

    const mySeat = game.players.indexOf(uuid);
    const opponents = [...game.players.slice(mySeat + 1), ...game.players.slice(0, Math.max(0, mySeat))];

    const play = () => {
        if (canPlay) {
            setFocused(null);
            sendMove(selected);
        }
    };
    const pass = () => {
        if (canPass) {
            sendMove([]);
        }
    };
    const toggleSort = () => {
        setHandOrder(sortsBySuit ? sortByRank(hand) : sortBySuit(hand));
        setSortsBySuit(!sortsBySuit);
    };

    const setPicked = (card: string, isPicked: boolean) => {
        if (selected.includes(card) !== isPicked) {
            select(isPicked ? [...selected, card] : selected.filter((other) => other !== card));
        }
    };

    useKeyboardShortcuts({
        // Each press picks the next card of the rank. Once all are picked, it drops them.
        onRankKey: (rank) => {
            const matching = sortByRank(hand.filter((card) => card[0] === rank));
            const next = matching.find((card) => !selected.includes(card));
            if (next) {
                setFocused(next);
                setPicked(next, true);
            } else {
                select(selected.filter((card) => !matching.includes(card)));
            }
        },
        onArrowKey: (direction, heldRank) => {
            // While a rank key is held, the arrows swap which card of that rank is picked.
            const pool = heldRank ? sortByRank(hand.filter((card) => card[0] === heldRank)) : hand;
            const current = focused ? pool.indexOf(focused) : -1;
            const next =
                current === -1
                    ? pool[direction === "right" ? 0 : pool.length - 1]
                    : pool[current + (direction === "right" ? 1 : -1)];
            if (!next) {
                return;
            }
            setFocused(next);
            if (heldRank) {
                select([...selected.filter((card) => !pool.includes(card)), next]);
            }
        },
        onUpArrow: () => focused && setPicked(focused, true),
        onDownArrow: () => focused && setPicked(focused, false),
        onSpacebar: () => focused && setPicked(focused, !selected.includes(focused)),
        onEnter: play,
        onBackspace: () => select([]),
        onPass: pass,
        onEscape: () => setFocused(null),
        isCurrentTurn: canAct,
        gameWon: isOver,
        canPass,
    });

    const firstBotDifficulty = [...botUuids].map((bot) => botDifficultyByUuid[bot]).find(Boolean);
    const feedback = usePostGameFeedback({
        active: isOver && !local,
        roomId,
        won: winner === uuid,
        botDifficulty: firstBotDifficulty,
        hadBots: botUuids.size > 0,
    });

    const getStatus = () => {
        if (isOver) {
            return `${nameOf(winner)} won`;
        }
        if (!isMyTurn) {
            if (turn) {
                return `${nameOf(turn)} is thinking`;
            }
            return `${nameOf(game.lastActor)} ${game.passed.includes(game.lastActor) ? "passed" : "played"}`;
        }
        if (moveError) {
            return "That did not go through. Try again.";
        }
        if (isAutoPassing) {
            return "Nothing to play. Passing";
        }
        if (selected.length > 0 && !isPlayable) {
            if (tableHand && selected.length !== tableHand.size) {
                return `Pick ${tableHand.size} ${tableHand.size === 1 ? "card" : "cards"}`;
            }
            if (!pickedHand) {
                return "Not a hand yet";
            }
            return missesOpeningCard ? "Include the 3 of diamonds" : "Too low";
        }
        if (isOpening) {
            return "Start with the 3 of diamonds";
        }
        return tableHand ? `Beat the ${tableHand.name}` : "Your lead";
    };

    const getCaption = () => {
        if (!table || !tableHand) {
            return "";
        }
        if (isOver) {
            return winner === uuid ? "Your winning hand" : `${nameOf(winner)}’s winning hand`;
        }
        return `${nameOf(table.player)} played ${withArticle(tableHand)}`;
    };

    const status = (
        <div
            className={cn(
                "flex min-h-9 min-w-0 flex-shrink-0 items-center gap-1",
                // The suggestions next to it stay put, whatever it says
                sizes.isInline && (viewport.height < 540 ? "w-[38%]" : "w-[34%]")
            )}
        >
            <p
                aria-live="polite"
                className={cn(
                    "min-w-0 truncate font-semibold leading-[30px] tracking-[-0.01em]",
                    // eslint-disable-next-line no-restricted-syntax -- only changes with the window
                    sizes.isWide && viewport.height >= 720 ? "text-[26px]" : "text-[22px]"
                )}
            >
                {getStatus()}
            </p>
            {selected.length > 0 && !isOver && (
                <button
                    type="button"
                    onClick={() => select([])}
                    className="press -my-1 ml-auto h-11 flex-shrink-0 px-3 text-[15px] text-muted-foreground"
                >
                    Clear
                </button>
            )}
        </div>
    );

    const isPickedExactly = (cards: string[]) =>
        cards.length === selected.length && cards.every((card) => selected.includes(card));
    const hasPickedSuggestion = suggestions.some(isPickedExactly);

    const suggestionRow = settings.suggestHands && (
        <div
            className={cn(
                "no-scrollbar flex h-12 flex-shrink-0 items-center gap-1.5 overflow-x-auto",
                sizes.isInline ? "min-w-0 flex-1" : "-mx-4 px-4"
            )}
        >
            {/* Pushes a short list to the right, and still lets a long one scroll to its start */}
            {sizes.isInline && <div className="ml-auto" />}
            {!isOver && suggestions.map((cards) => {
                const isPicked = isPickedExactly(cards);
                return (
                    <button
                        key={cards.join()}
                        type="button"
                        aria-pressed={isPicked}
                        aria-label={`Pick ${cards.map(cardName).join(", ")}`}
                        onClick={() => select(isPicked ? [] : cards)}
                        className={cn(
                            "press flex h-[46px] flex-shrink-0 items-center rounded-xl border-2 px-1",
                            isPicked ? "border-foreground" : "border-transparent",
                            hasPickedSuggestion && !isPicked && "opacity-60"
                        )}
                    >
                        {cards.map((card, index) => (
                            <span
                                key={card}
                                aria-hidden="true"
                                className={cn(
                                    "figures flex h-[34px] min-w-[46px] items-center gap-0.5 rounded-lg bg-[#fffdf8] pl-1.5 pr-[13px] text-[17px] font-semibold",
                                    index > 0 && "-ml-[9px] shadow-[-5px_0_7px_-4px_rgba(0,0,0,.4)]"
                                )}
                                style={{ color: cardColour(card) }}
                            >
                                {rankLabel(card)}
                                <SuitIcon card={card} size={13} />
                            </span>
                        ))}
                    </button>
                );
            })}
            {isMyTurn && !isOver && suggestions.length === 0 && (
                <p className="whitespace-nowrap text-[15px] text-muted-foreground">
                    {isAutoPassing ? "Nothing beats this." : table ? "Nothing beats this. Pass." : "Play any card."}
                </p>
            )}
        </div>
    );

    const actionButton = "press rounded-[14px] border-[1.5px] text-[17px] font-semibold";
    const actions = (
        <div
            className={cn("flex gap-2", sizes.isInline ? "w-full flex-shrink-0" : sizes.isWide ? "min-w-[300px] flex-1" : "flex-shrink-0")}
            style={{ height: sizes.button, maxWidth: sizes.isWide && !isOver ? (viewport.height < 540 ? 300 : 440) : undefined }}
        >
            {isOver ? (
                <button
                    key="again"
                    type="button"
                    onClick={onPlayAgain ?? onReturnToLobby}
                    className={cn(actionButton, "flex-1 border-primary bg-primary text-primary-foreground")}
                >
                    {onPlayAgain ? "Play again" : "Back to room"}
                </button>
            ) : (
                <>
                    <button
                        type="button"
                        onClick={pass}
                        disabled={!canPass}
                        className={cn(
                            actionButton,
                            "w-[26%] max-w-[104px]",
                            canPass ? "border-secondary bg-secondary" : "text-muted-foreground"
                        )}
                    >
                        Pass
                    </button>
                    <button
                        type="button"
                        onClick={play}
                        disabled={!canPlay}
                        className={cn(
                            actionButton,
                            "min-w-0 flex-1 truncate px-2",
                            canPlay
                                ? "border-primary bg-primary text-primary-foreground"
                                : cn("text-muted-foreground", isMyTurn && "border-secondary bg-secondary")
                        )}
                    >
                        {canPlay && pickedHand ? `Play ${pickedHand.name}` : "Play"}
                    </button>
                    <button
                        type="button"
                        onClick={toggleSort}
                        aria-label={sortsBySuit ? "Sort by rank" : "Sort by suit"}
                        title={sortsBySuit ? "Sort by rank" : "Sort by suit"}
                        className="press grid flex-shrink-0 place-items-center rounded-[14px] bg-secondary"
                        style={{ width: sizes.button }}
                    >
                        <ArrowDownUp className="h-5 w-5" />
                    </button>
                </>
            )}
        </div>
    );

    const headerProps = {
        backLabel: isOver ? (local ? "Back to your games" : "Back to room") : "Leave game",
        onBack: isOver ? (local ? onExit : onReturnToLobby) : () => setIsLeaving(true),
        connectionState,
        notice,
    };

    if (isOver && showsResults) {
        return (
            <div
                className="flex min-h-dvh flex-col px-5"
                style={{ paddingBottom: `max(${viewport.height >= 720 ? 24 : 12}px, env(safe-area-inset-bottom))` }}
            >
                <div className="-mx-5">
                    <RoomHeader {...headerProps} />
                </div>
                <GameOver
                    standings={[uuid, ...opponents].map((player) => ({
                        uuid: player,
                        name: nameOf(player),
                        avatar: avatars[player],
                        isBot: botUuids.has(player),
                        count: player === uuid ? hand.length : game.counts[player],
                    }))}
                    winner={winner}
                    winningCards={table?.cards ?? []}
                    roomId={roomId}
                    local={local}
                    feedback={!local && <PostGameFeedback feedback={feedback} />}
                    isReviewing={isReviewing}
                    onReviewingChange={setIsReviewing}
                    action={actions}
                />
            </div>
        );
    }

    // On phones the players sit in an arc: the one opposite goes up beside the header buttons.
    const isArc = !sizes.isWide && viewport.height >= 610;
    const isSmallPlay = (table?.cards.length ?? 0) <= 3;
    const playSizes = isSmallPlay ? sizes.smallPlay : sizes.play;
    // The same space for every play, and for a clear table
    const playHeight = Math.max(sizes.smallPlay.height, sizes.play.height);

    return (
        <div
            ref={root}
            className={cn(
                "mx-auto flex min-h-dvh w-full flex-col overflow-x-clip",
                sizes.isWide ? "max-w-[1196px] px-6" : "max-w-[480px] px-4"
            )}
            style={{ paddingBottom: `max(${viewport.height >= 720 ? 24 : 12}px, env(safe-area-inset-bottom))` }}
            onClick={(event) => {
                // After a mouse click, give Enter and Space back to the game shortcuts.
                if (event.detail > 0 && event.target instanceof Element) {
                    event.target.closest<HTMLElement>("[data-hand-card], [aria-pressed]")?.blur();
                }
            }}
        >
            <h1 className="sr-only">Big Two game</h1>
            <div className={sizes.isWide ? "-mx-6" : "-mx-4"}>
                <RoomHeader {...headerProps} />
            </div>

            <div
                className={cn(
                    "grid flex-shrink-0 auto-cols-fr grid-flow-col",
                    // On wide screens the players share the top edge with the header buttons.
                    sizes.isWide && "mx-auto w-[min(640px,70%)] -mt-9",
                    isArc && "-mx-2 -mt-11"
                )}
            >
                {opponents.map((player, seat) => (
                    <div key={player} className={cn("min-w-0", isArc && seat !== 1 && "mt-12")}>
                        <Opponent
                            uuid={player}
                            name={nameOf(player)}
                            avatar={avatars[player]}
                            isBot={botUuids.has(player)}
                            count={game.counts[player]}
                            hasTurn={turn === player && !isOver}
                            hasPassed={game.passed.includes(player) && !isOver}
                            hasWon={winner === player}
                            size={sizes.seal}
                        />
                    </div>
                ))}
            </div>

            <main className="flex flex-1 flex-col items-center justify-center py-2">
                <div
                    data-moves
                    className="relative flex flex-shrink-0 items-end justify-center"
                    style={{
                        height: playHeight,
                        marginTop: viewport.height >= 740 ? Math.round(playHeight * 0.36) : 0,
                    }}
                >
                    {game.previous.length > 0 && table && (
                        <div
                            aria-hidden="true"
                            className={cn("absolute left-1/2 opacity-30", viewport.height < 740 && "hidden")}
                            style={{
                                bottom: playSizes.height * (sizes.isWide ? 0.48 : 0.64),
                                transform: "translateX(-50%) scale(.86)",
                                transformOrigin: "50% 100%",
                            }}
                        >
                            <TableCards cards={game.previous} sizes={playSizes} isPrevious />
                        </div>
                    )}
                    {table ? (
                        <div className="relative">
                            <TableCards cards={table.cards} sizes={playSizes} />
                        </div>
                    ) : (
                        <p className="self-center text-[15px] text-muted-foreground">The table is clear</p>
                    )}
                </div>
                <p className="mt-2 h-5 w-full truncate text-center text-[15px] leading-5 text-muted-foreground">{getCaption()}</p>
            </main>

            <section aria-label="Your hand" className="flex flex-shrink-0 flex-col gap-2 md:gap-3">
                {sizes.isInline ? (
                    <div className="flex items-center gap-4">
                        {status}
                        {suggestionRow || <div className="flex-1" />}
                        {actions}
                    </div>
                ) : sizes.isWide ? (
                    <>
                        {suggestionRow}
                        <div className="flex items-center justify-between gap-4">
                            {status}
                            {actions}
                        </div>
                    </>
                ) : (
                    <>
                        {status}
                        {suggestionRow}
                    </>
                )}
                <Hand
                    cards={hand}
                    selected={selected}
                    focused={focused}
                    onCardFocus={setFocused}
                    layout={settings.layout}
                    sizes={sizes.hand}
                    speedRate={speedRate}
                    onSelect={select}
                    onReorder={setHandOrder}
                    onFlick={play}
                    isCentered={!sizes.isWide}
                />
                {/* Within reach of a thumb */}
                {!sizes.isWide && <div className="mt-1.5 flex flex-col">{actions}</div>}
            </section>

            <Dialog open={isLeaving} onOpenChange={setIsLeaving}>
                <DialogContent title="Leave the game?" className={cn(CENTERED_DIALOG, "gap-4")}>
                    <p className="text-muted-foreground">
                        {local
                            ? "The game is saved on this device. You can resume it later."
                            : "Your seat is kept, and the game waits on your turn. You can rejoin from the home page."}
                    </p>
                    <div className="flex gap-2">
                        <DialogClose className="press h-12 flex-1 rounded-xl border-[1.5px] font-medium">Stay</DialogClose>
                        <button
                            type="button"
                            onClick={onExit}
                            className="press h-12 flex-1 rounded-xl bg-primary font-medium text-primary-foreground"
                        >
                            Leave
                        </button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default GameScreen;
