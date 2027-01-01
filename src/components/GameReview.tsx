import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { getCompletedGame, getGameReview, getMyRecentGames, getTurnReview } from "../services/api";
import { GameReviewResponse, ReviewedTurn, TurnReviewResponse } from "../types.profile";
import { cardName, sortByRank } from "../utils/bigTwoHands";
import { Board, boardAt, cardsLeft, cardsText, recentHands } from "../utils/gameReview";
import { cn } from "../lib/utils";
import { cardColour, rankLabel, SuitIcon } from "./CardFace";
import Seal from "./Seal";
import Steady from "./Steady";
import { Button } from "./ui/button";
import { Dialog, DialogContent } from "./ui/dialog";

/** Where a review comes from: the server, or a game kept on this device. */
export interface ReviewSource {
    getGameReview: (gameId: string) => Promise<GameReviewResponse | null>;
    getTurnReview: (gameId: string, sequence: number) => Promise<TurnReviewResponse>;
}

export const SERVER: ReviewSource = { getGameReview, getTurnReview };

const STEP_MS = 800;
/** As long as a reason from the server or the offline engine gets. */
const LONGEST_REASON = "You played higher than you needed to. The Expert's move saves your stronger cards.";
const BUTTON = "press h-[54px] rounded-[14px] text-[17px] font-semibold disabled:opacity-40";

const CARD_SIZES = {
    small: { className: "h-6 min-w-[30px] flex-row gap-0.5 rounded px-1 text-base", suit: 11 },
    hand: { className: "h-[46px] w-[26px] flex-col gap-1 rounded-[5px] text-[18px] md:h-[50px] md:w-[31px] md:text-[21px]", suit: 14 },
    table: { className: "h-[82px] w-[58px] flex-col gap-1.5 rounded-lg text-[32px]", suit: 24 },
};

const Cards = ({
    cards,
    size,
    raised = [],
    className,
}: {
    cards: string[];
    size: keyof typeof CARD_SIZES;
    raised?: string[];
    className?: string;
}) => (
    <span data-moves role="img" aria-label={cards.map(cardName).join(", ")} className={cn("flex", className)}>
        {sortByRank(cards).map((card) => (
            <span
                key={card}
                className={cn(
                    "figures flex flex-shrink-0 items-center justify-center bg-[#fffdf8] font-medium leading-none",
                    CARD_SIZES[size].className,
                    raised.includes(card) && "-translate-y-2.5"
                )}
                style={{ color: cardColour(card) }}
            >
                {rankLabel(card)}
                <SuitIcon card={card} size={CARD_SIZES[size].suit} />
            </span>
        ))}
    </span>
);

const moveText = (cards: string[]) => (cards.length ? cardsText(cards) : "pass");

const useSeatNames = (review: GameReviewResponse) =>
    review.players.map((player, seat) => {
        if (seat === 0) return "You";
        const name = player.display_name || `Player ${seat + 1}`;
        // The seal already marks bots.
        return player.is_bot ? name.replace(/ Bot$/, "") : name;
    });

const describeStep = ({ seat, move, isOver }: Board, name: string) => {
    const isYou = seat === 0;
    if (isOver) {
        return `${name} ${isYou ? "win" : "wins"} with ${cardsText(move)}`;
    }
    if (!move.length) {
        return `${name} ${isYou ? "pass" : "passes"}`;
    }
    return `${name} ${isYou ? "play" : "plays"} ${cardsText(move)}`;
};

interface TableProps {
    title: string;
    review: GameReviewResponse;
    board: Board;
    winChance: number | null;
    isMistake?: boolean;
    /** Phones show one table at a time. */
    isShown: boolean;
}

const Table = ({ title, review, board, winChance, isMistake, isShown }: TableProps) => {
    const names = useSeatNames(review);
    const handProps = {
        size: "hand",
        className: "flex-wrap justify-center gap-x-px gap-y-3 md:gap-x-0.5",
    } as const;
    return (
        <section
            aria-label={title}
            className={cn(
                "flex min-w-0 flex-1 flex-col gap-3 bg-sunken px-4 py-4 max-md:-mx-4 md:gap-4 md:rounded-2xl md:bg-card md:p-5",
                !isShown && "max-md:hidden"
            )}
        >
            {/* On phones the two choices above the table say this */}
            <div className="flex items-baseline justify-between gap-3 max-md:hidden">
                <h3 className="truncate text-xl font-semibold leading-tight">{title}</h3>
                <p className="whitespace-nowrap text-muted-foreground">
                    <span className={cn("figures inline-block min-w-[4ch] text-right text-[32px] font-bold leading-none", isMistake ? "text-destructive" : "text-foreground")}>
                        {winChance === null ? "\u00a0" : `${Math.round(winChance * 100)}%`}
                    </span>{" "}
                    to win
                </p>
            </div>
            <ul className="flex gap-1">
                {review.players.map(
                    (player, seat) =>
                        seat > 0 && (
                            <li
                                key={player.player_uuid}
                                className={cn(
                                    "flex min-w-0 flex-1 flex-col items-center rounded-xl px-1 py-1.5",
                                    board.seat === seat && "bg-foreground/10"
                                )}
                            >
                                <span className="flex items-center gap-2">
                                    <Seal playerUuid={player.player_uuid} isBot={player.is_bot} size={32} />
                                    <span className="figures min-w-[2ch] text-xl font-semibold">
                                        {board.counts[seat]}
                                        <span className="sr-only"> cards left</span>
                                    </span>
                                </span>
                                <span className="max-w-full truncate text-sm text-muted-foreground">{names[seat]}</span>
                            </li>
                        )
                )}
            </ul>
            <div className="flex flex-col items-center gap-2.5">
                <div className="flex min-h-[82px] items-center">
                    {board.table.length > 0 ? (
                        <Cards cards={board.table} size="table" className="gap-1" />
                    ) : (
                        <span className="text-muted-foreground">Table is clear</span>
                    )}
                </div>
                <p className="w-full truncate text-center text-muted-foreground">{describeStep(board, names[board.seat])}</p>
            </div>
            {/* Room for the whole hand, even when it is down to a few cards */}
            <Steady className="pt-2.5" others={[<Cards cards={review.starting_hand} {...handProps} />]}>
                <Cards cards={board.hand} raised={board.raised} {...handProps} />
            </Steady>
        </section>
    );
};

const RecentHands = ({ review, turn }: { review: GameReviewResponse; turn: ReviewedTurn }) => {
    const names = useSeatNames(review);
    const { hands, passes, isLeading } = recentHands(review, turn);
    if (hands.length === 0) {
        return <p className="text-muted-foreground">First move of the game.</p>;
    }
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 md:gap-x-6">
            <span className="text-muted-foreground">Just played:</span>
            {hands.map(({ seat, cards }, index) => (
                <span
                    key={cards.join()}
                    className={cn("flex items-center gap-2", index < hands.length - 1 && "max-md:hidden")}
                >
                    {names[seat]}
                    <Cards cards={cards} size="small" className="gap-[3px]" />
                </span>
            ))}
            {isLeading ? (
                <span className="text-muted-foreground">Everyone passed, so you led.</span>
            ) : (
                passes > 0 && (
                    <span className="text-muted-foreground">
                        Then {passes} {passes === 1 ? "pass" : "passes"}.
                    </span>
                )
            )}
        </div>
    );
};

/** Fetches win chances one turn at a time: the turn on screen first, then the likely mistakes. */
const useTurnResults = (
    source: ReviewSource,
    gameId: string,
    turns: ReviewedTurn[],
    selected: ReviewedTurn | undefined
) => {
    const [results, setResults] = useState<Record<number, TurnReviewResponse>>({});
    const [hasFailed, setHasFailed] = useState(false);
    const [loading, setLoading] = useState<number | null>(null);

    const isMissing = (turn: ReviewedTurn | undefined) => turn !== undefined && !results[turn.sequence];
    const next = isMissing(selected)
        ? selected
        : (turns.find((turn) => isMissing(turn) && !turn.same_as_expert) ?? turns.find(isMissing));

    // Let a running request finish before asking for another turn.
    if (loading === null && next && !hasFailed) {
        setLoading(next.sequence);
    }

    useEffect(() => {
        if (loading === null) {
            return;
        }
        let cancelled = false;
        source
            .getTurnReview(gameId, loading)
            .then((result) => !cancelled && setResults((known) => ({ ...known, [loading]: result })))
            .catch((error) => {
                console.error("Failed to review a turn:", error);
                if (!cancelled) {
                    setHasFailed(true);
                }
            })
            .finally(() => !cancelled && setLoading(null));
        return () => {
            cancelled = true;
        };
    }, [source, gameId, loading]);

    return { results, hasFailed, retry: () => setHasFailed(false) };
};

interface ReplayProps {
    source: ReviewSource;
    gameId: string;
    review: GameReviewResponse;
    sequence?: number;
}

const Replay = ({ source, gameId, review, sequence }: ReplayProps) => {
    const { turns, moves } = review;
    const [index, setIndex] = useState(() =>
        Math.max(
            turns.findIndex((turn) => (sequence ? turn.sequence === sequence : !turn.same_as_expert)),
            0
        )
    );
    const [step, setStep] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [side, setSide] = useState<"made" | "other">("made");
    const turn: ReviewedTurn | undefined = turns[index];
    const { results, hasFailed, retry } = useTurnResults(source, gameId, turns, turn);

    const actualLine = useMemo(() => (turn ? moves.slice(turn.sequence - 1).map((move) => move.cards) : []), [moves, turn]);
    const lastStep = turn ? Math.max(actualLine.length, turn.line.length) - 1 : 0;
    const isAtEnd = step >= lastStep;

    useEffect(() => {
        if (!isPlaying || isAtEnd) {
            return;
        }
        const timer = setTimeout(() => setStep((current) => current + 1), STEP_MS);
        return () => clearTimeout(timer);
    }, [isPlaying, isAtEnd, step]);

    const names = useSeatNames(review);
    const winner = moves[moves.length - 1]?.seat ?? 0;
    const left = cardsLeft(review, 0);
    const outcome =
        winner === 0 ? "You won." : `${names[winner]} won. You had ${left} ${left === 1 ? "card" : "cards"} left.`;

    if (!turn) {
        return <p>{outcome} You never had more than one legal move, so there is nothing to compare.</p>;
    }

    const show = (next: number) => {
        setIndex(next);
        setSide("made");
        setStep(0);
        setIsPlaying(false);
    };
    const checked = turns.filter(({ sequence }) => results[sequence]).length;
    const mistakes = turns.filter(({ sequence }) => results[sequence]?.verdict === "mistake").length;
    const made = moves[turn.sequence - 1].cards;
    const result: TurnReviewResponse | undefined = results[turn.sequence];
    const isMistake = result?.verdict === "mistake";
    const otherName = turn.same_as_expert ? "Next best" : "Expert";

    return (
        <div className="flex flex-1 flex-col gap-4 md:gap-5">
            <Steady others={[`${outcome} ${turns.length} mistakes in ${turns.length} choices.`]}>
                <p className="text-muted-foreground" role="status">
                    {outcome}{" "}
                    {checked < turns.length ? (
                        <span className="late">{`Checked ${checked} of ${turns.length} choices.`}</span>
                    ) : (
                        `${mistakes === 0 ? "No" : mistakes} ${mistakes === 1 ? "mistake" : "mistakes"} in ${turns.length} ${turns.length === 1 ? "choice" : "choices"}.`
                    )}
                </p>
            </Steady>

            <nav aria-label="Your choices" className="flex gap-1.5">
                {turns.map(({ sequence }, i) => {
                    const verdict = results[sequence]?.verdict;
                    const move = moves[sequence - 1].cards;
                    return (
                        <button
                            key={sequence}
                            type="button"
                            aria-current={i === index}
                            aria-label={`${move.length ? cardsText(move) : "Pass"}${verdict === "mistake" ? ", mistake" : ""}`}
                            title={move.length ? cardsText(move) : "Pass"}
                            onClick={() => show(i)}
                            className="press grid h-11 min-w-0 flex-1 items-center"
                        >
                            <span
                                className={cn(
                                    "block rounded-full transition-colors",
                                    i === index ? "h-3 shadow-[0_0_0_2px_hsl(var(--background)),0_0_0_4px_hsl(var(--foreground))]" : "h-1.5",
                                    verdict === "mistake" ? "bg-low" : verdict ? "bg-muted-foreground/70" : "bg-border"
                                )}
                            />
                        </button>
                    );
                })}
            </nav>

            <div className="space-y-1.5">
                {/* One line for every verdict. The moves themselves are below. */}
                <h2 className={cn("truncate text-2xl font-semibold leading-tight", isMistake && "text-destructive")}>
                    {turn.same_as_expert
                        ? "Same as Expert"
                        : isMistake
                          ? "Mistake"
                          : result
                            ? "About as good as Expert"
                            : hasFailed
                              ? "Different from Expert"
                              : "\u00a0"}
                </h2>
                <Steady className="md:text-lg" others={[LONGEST_REASON]}>
                    {!result && hasFailed ? (
                        <div className="flex items-center justify-between gap-3">
                            <p>The win chances didn’t load.</p>
                            <Button variant="outline" onClick={retry}>
                                Try again
                            </Button>
                        </div>
                    ) : (
                        <p key={result ? "reason" : "waiting"} className={cn("max-w-[62ch]", !result && "late")}>
                            {result?.reason ?? "Working out the win chances"}
                        </p>
                    )}
                </Steady>
            </div>

            <Steady others={turns.map((other) => <RecentHands key={other.sequence} review={review} turn={other} />)}>
                <RecentHands review={review} turn={turn} />
            </Steady>

            <div role="group" aria-label="Which move to show" className="flex gap-2 md:hidden">
                {(
                    [
                        ["made", "You", made, result?.made_win_chance],
                        ["other", otherName, turn.other, result?.other_win_chance],
                    ] as const
                ).map(([value, name, cards, chance]) => (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={side === value}
                        onClick={() => setSide(value)}
                        className={cn(
                            "press min-w-0 flex-1 rounded-[18px] px-3.5 py-3 text-left",
                            side === value ? "bg-primary text-primary-foreground" : "bg-card"
                        )}
                    >
                        <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate font-semibold">{name}</span>
                            <span className="figures text-[28px] font-semibold leading-8">
                                {chance === undefined ? "\u00a0" : `${Math.round(chance * 100)}%`}
                                <span className="sr-only"> to win</span>
                            </span>
                        </span>
                        <span className="block truncate text-[15px] leading-5">{moveText(cards)}</span>
                    </button>
                ))}
            </div>

            <div className="flex flex-col gap-4 md:flex-row">
                <Table
                    title={`You: ${moveText(made)}`}
                    review={review}
                    board={boardAt(review, turn, actualLine, step)}
                    winChance={result?.made_win_chance ?? null}
                    isMistake={isMistake}
                    isShown={side === "made"}
                />
                <Table
                    title={`${otherName}: ${moveText(turn.other)}`}
                    review={review}
                    board={boardAt(review, turn, turn.line, step)}
                    winChance={result?.other_win_chance ?? null}
                    isShown={side === "other"}
                />
            </div>

            <p className="text-center text-sm text-muted-foreground">
                Win chances use only what you could see at the time. Playing on uses the real cards.
            </p>

            <div className="sticky bottom-0 -mx-4 mt-auto flex justify-center gap-2 bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
                <button
                    type="button"
                    aria-label="Previous choice"
                    title="Previous choice"
                    className={cn(BUTTON, "grid w-14 place-items-center bg-card")}
                    disabled={index === 0}
                    onClick={() => show(index - 1)}
                >
                    <ChevronLeft className="h-6 w-6" />
                </button>
                <button
                    type="button"
                    className={cn(BUTTON, "min-w-0 flex-1 bg-low px-4 text-background md:max-w-64")}
                    onClick={() => {
                        if (isAtEnd) setStep(0);
                        setIsPlaying(!isAtEnd && !isPlaying);
                    }}
                >
                    {isAtEnd ? "Start over" : isPlaying ? "Pause" : "Watch it play out"}
                </button>
                <button
                    type="button"
                    aria-label="Next choice"
                    title="Next choice"
                    className={cn(BUTTON, "grid w-14 place-items-center bg-card")}
                    disabled={index === turns.length - 1}
                    onClick={() => show(index + 1)}
                >
                    <ChevronRight className="h-6 w-6" />
                </button>
            </div>
        </div>
    );
};

type LoadState =
    | { stage: "loading" | "failed" | "unavailable" }
    | { stage: "ready"; gameId: string; review: GameReviewResponse };

interface ReviewLoaderProps {
    source?: ReviewSource;
    findGameId: () => Promise<string>;
    /** The turn to open on. Defaults to the first one where the Expert differs. */
    sequence?: number;
}

const ReviewLoader = ({ source = SERVER, findGameId, sequence }: ReviewLoaderProps) => {
    const [state, setState] = useState<LoadState>({ stage: "loading" });
    const isLoading = state.stage === "loading";

    useEffect(() => {
        if (!isLoading) {
            return;
        }
        let cancelled = false;
        const load = async (): Promise<LoadState> => {
            const gameId = await findGameId();
            const review = await source.getGameReview(gameId);
            return review ? { stage: "ready", gameId, review } : { stage: "unavailable" };
        };
        load()
            .then((loaded) => !cancelled && setState(loaded))
            .catch(() => !cancelled && setState({ stage: "failed" }));
        return () => {
            cancelled = true;
        };
        // `findGameId` belongs to one game; the dialog remounts this for another.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isLoading]);

    switch (state.stage) {
        case "loading":
            return <p role="status" className="late">Loading the game</p>;
        case "unavailable":
            return <p>This game can’t be reviewed. Only games finished since reviews were added have the cards saved.</p>;
        case "failed":
            return (
                <div className="flex flex-wrap items-center gap-3">
                    <p>The review didn’t load.</p>
                    <Button variant="outline" onClick={() => setState({ stage: "loading" })}>
                        Try again
                    </Button>
                </div>
            );
        case "ready":
            return <Replay source={source} gameId={state.gameId} review={state.review} sequence={sequence} />;
    }
};

interface ReviewDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

/** Covers the page rather than replacing it, so reviewing right after a game keeps the player's seat. */
export const ReviewDialog = ({ open, onOpenChange, ...game }: ReviewDialogProps & ReviewLoaderProps) => (
    <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
            title="Game review"
            // Focus the dialog itself: a ring around the close button on opening looks like a mistake.
            onOpenAutoFocus={(event) => {
                event.preventDefault();
                (event.currentTarget as HTMLElement).focus();
            }}
            className="inset-0 rounded-none bg-background pb-0 pt-[calc(var(--safe-top)+1rem)] text-foreground shadow-none outline-none sm:px-8 sm:pb-0"
        >
            <div className="no-scrollbar -mx-4 flex flex-1 flex-col overflow-y-auto px-4 sm:-mx-8 sm:px-8">
                <div className="mx-auto flex w-full max-w-[1000px] flex-shrink-0 flex-grow flex-col">
                    <ReviewLoader {...game} />
                </div>
            </div>
        </DialogContent>
    </Dialog>
);

interface GameReviewButtonProps {
    gameId: string;
    label?: string;
    sequence?: number;
}

export const GameReviewButton = ({ gameId, label = "Review my moves", sequence }: GameReviewButtonProps) => {
    const [isOpen, setIsOpen] = useState(false);
    return (
        <>
            <Button variant="outline" onClick={() => setIsOpen(true)}>
                {label}
            </Button>
            <ReviewDialog open={isOpen} onOpenChange={setIsOpen} findGameId={async () => gameId} sequence={sequence} />
        </>
    );
};

/** Keeps the last game's review within reach from the lobby, after players leave the final table. */
export const LastGameReviewButton = ({ roomId }: { roomId: string }) => {
    const [gameId, setGameId] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const findGame = async () => {
            const [latest] = (await getMyRecentGames(1)).games;
            const game = latest && (await getCompletedGame(latest.game_id));
            if (!cancelled && game?.room_id === roomId) {
                setGameId(game.game_id);
            }
        };
        // Without a saved game there is nothing to offer, so a failure shows nothing.
        findGame().catch((error) => console.error("Failed to find the last game:", error));
        return () => {
            cancelled = true;
        };
    }, [roomId]);

    return gameId && <GameReviewButton gameId={gameId} label="Review last game" />;
};

/** The game that just ended in a room. The win message has no game id, so look the game up. */
export const findFinishedGame = async (roomId: string, winner: string) => {
    const [latest] = (await getMyRecentGames(1)).games;
    const game = latest && (await getCompletedGame(latest.game_id));
    if (!game || game.room_id !== roomId || game.winner_uuid !== winner) {
        throw new Error("The finished game is not saved yet");
    }
    return game.game_id;
};
