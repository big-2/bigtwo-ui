import { type ReactNode, useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";

import { useSessionContext } from "../contexts/SessionContext";
import { cn } from "../lib/utils";
import { getMyTendencies } from "../services/api";
import { ProfileStatsGameFilter, TendenciesResponse, TendencyTag } from "../types.profile";
import { ReviewDialog } from "./GameReview";
import Steady from "./Steady";
import { Button } from "./ui/button";

const MIN_GAMES = 3;
/** Once is an accident, twice is a habit worth naming. */
const MIN_REPEATS = 2;
const MAX_HABITS = 3;
/** Below this, a situation says more about the cards dealt than about the player. */
const MIN_SITUATION_TURNS = 10;
/** Games in the "latest" half of the comparison over time, with fewer until there are enough. */
const trendGames = (count: number) => (count >= 40 ? 20 : 10);
/** Bars in the chart. */
const CHART_GAMES = 20;
/** Enough for a slow server to cover every game, without asking forever if it keeps forgetting. */
const MAX_REQUESTS = 8;

const HABITS: Record<Exclude<TendencyTag, "unclear">, { title: string; tip: string }> = {
    missed_win: {
        title: "Missing a winning play",
        tip: "Before each move, check whether one play empties your hand.",
    },
    opponent_went_out: {
        title: "Letting an opponent go out",
        tip: "Watch who is down to a few cards, and lead sizes they can’t answer.",
    },
    broke_five_card: {
        title: "Breaking up five-card hands",
        tip: "Find your five-card hands first, then play around them with the cards left over.",
    },
    split_set: {
        title: "Splitting pairs and triples",
        tip: "Play your loose cards before you break a set.",
    },
    spent_two: {
        title: "Spending 2s too early",
        tip: "Keep a 2 for when winning the lead lets you finish.",
    },
    held_two: {
        title: "Holding 2s too long",
        tip: "Use a 2 while taking the lead still helps. An unplayed 2 is just a card left in hand.",
    },
    missed_lead: {
        title: "Giving up the lead",
        tip: "When a stronger play probably won’t be beaten, take the lead with it.",
    },
    fewer_cards: {
        title: "Playing too few cards",
        tip: "When you lead, look for pairs and five-card hands before singles.",
    },
    too_high: {
        title: "Playing higher than you need",
        tip: "Beat the table with your lowest card that does the job.",
    },
    too_low: {
        title: "Playing too low",
        tip: "A low card that is sure to be beaten can waste your turn. Sometimes a stronger one is worth it.",
    },
    passed: {
        title: "Passing when you should play",
        tip: "If you can beat the table without breaking up your hand, usually do.",
    },
    should_pass: {
        title: "Playing when you should pass",
        tip: "You don’t have to beat every play. Let one go when it costs a card you need later.",
    },
};

const SITUATIONS: Record<TendenciesResponse["situations"][number]["situation"], string> = {
    lead: "Leading",
    single: "Answering singles",
    pair: "Answering pairs",
    triple: "Answering triples",
    five_card: "Answering five-card hands",
};

/** The kinds of mistake made more than once, the most costly first. */
const findHabits = ({ games }: TendenciesResponse) => {
    const mistakes = games.flatMap((game) =>
        game.mistakes.map((mistake) => ({ ...mistake, gameId: game.game_id }))
    );
    return (Object.keys(HABITS) as (keyof typeof HABITS)[])
        .map((tag) => {
            const found = mistakes.filter((mistake) => mistake.tag === tag).sort((a, b) => b.cost - a.cost);
            return { ...HABITS[tag], tag, found, cost: found.reduce((sum, { cost }) => sum + cost, 0) };
        })
        .filter(({ found }) => found.length >= MIN_REPEATS)
        .sort((a, b) => b.cost - a.cost)
        .slice(0, MAX_HABITS);
};

type Habit = ReturnType<typeof findHabits>[number];

const HabitList = ({ habits, onPick }: { habits: Habit[]; onPick?: (habit: Habit) => void }) => (
    <ol className="divide-y">
        {habits.map((habit) => (
            <li key={habit.tag}>
                <button
                    type="button"
                    onClick={() => onPick?.(habit)}
                    className="press flex w-full items-center gap-3 py-3 text-left"
                >
                    <span className="min-w-0 flex-1">
                        <span className="block text-[17px] font-semibold">{habit.title}</span>
                        <span className="mt-0.5 block text-[15px] leading-snug text-card-foreground/80">{habit.tip}</span>
                    </span>
                    <span className="figures w-10 text-right text-xl font-semibold text-low">
                        {habit.found.length}×<span className="sr-only">, see an example</span>
                    </span>
                    <ChevronRight aria-hidden="true" className="h-5 w-5 flex-shrink-0 opacity-70" />
                </button>
            </li>
        ))}
    </ol>
);

const ALL_HABITS: Habit[] = (Object.keys(HABITS) as (keyof typeof HABITS)[]).map((tag) => ({
    ...HABITS[tag],
    tag,
    found: [],
    cost: 0,
}));

/** The most space the list can need: in every row, whichever habit is the tallest. */
const TALLEST_LIST = (
    <div className="divide-y">
        {Array.from({ length: MAX_HABITS }, (_, row) => (
            <Steady key={row} others={ALL_HABITS.map((habit) => <HabitList key={habit.tag} habits={[habit]} />)}>
                {null}
            </Steady>
        ))}
    </div>
);

const mistakesPerGame = (games: TendenciesResponse["games"]) =>
    games.reduce((sum, game) => sum + game.mistakes.length, 0) / games.length;

/** How the latest games compare with the ones before them. */
const describeTrend = (now: number, before: number) => {
    if (now === 0) return "No clear mistakes lately";
    if (now <= before * 0.55) return "You make about half as many mistakes as you used to";
    if (now <= before * 0.9) return "You’re making fewer mistakes";
    if (now >= before * 1.1) return "You’ve been making more mistakes lately";
    return "About as many mistakes as before";
};

const LONGEST_HEADLINE = "You make about half as many mistakes as you used to";

interface ReportProps {
    /** Null until the first answer. */
    tendencies: TendenciesResponse | null;
    isChecking: boolean;
    /** What to say in place of the numbers under the chart. */
    note: ReactNode;
}

/** Laid out the same before, during and after the check, so that results arriving move nothing. */
const Report = ({ tendencies, isChecking, note }: ReportProps) => {
    const games = tendencies?.games ?? [];
    const hasEnough = games.length >= MIN_GAMES;
    const missing = MIN_GAMES - games.length;
    // Held here so an open review stays open when newly checked games change the list of habits.
    const [example, setExample] = useState<{ gameId: string; sequence: number } | null>(null);

    const recent = trendGames(games.length);
    const latest = games.slice(0, recent);
    const before = games.slice(recent);
    const canCompare = before.length >= recent;
    const now = hasEnough ? mistakesPerGame(latest) : 0;
    const shown = hasEnough ? games.slice(0, CHART_GAMES).reverse() : [];
    const shownBefore = Math.max(0, shown.length - latest.length);
    const highest = Math.max(1, ...shown.map((game) => game.mistakes.length));
    const habits = tendencies && hasEnough ? findHabits(tendencies) : [];

    const isWaiting = isChecking && !hasEnough;

    const getHeadline = () => {
        if (!hasEnough) {
            if (isChecking) return "Checking your moves against the Expert";
            return tendencies
                ? `${missing} more ${missing === 1 ? "game" : "games"} to see your habits`
                : "Your habits didn’t load";
        }
        if (canCompare) return describeTrend(now, mistakesPerGame(before));
        return now === 0 ? "No clear mistakes so far" : `${now.toFixed(1)} mistakes a game so far`;
    };

    const getHabitsText = () => {
        if (isChecking) return hasEnough ? "No repeated mistakes so far." : "This can take a few seconds.";
        if (!tendencies) return "They show here once your games are checked.";
        return hasEnough
            ? "No mistake keeps coming back. Review single games to find the rest."
            : "Every finished game is compared with how the Expert bot would play. Games from before reviews were added don’t count.";
    };

    return (
        <>
            <section className="space-y-4" aria-busy={isChecking}>
                <Steady
                    className="text-[22px] font-semibold leading-tight tracking-[-0.015em] sm:text-[28px]"
                    others={[LONGEST_HEADLINE]}
                >
                    <h2 key={isWaiting ? "waiting" : "known"} className={cn(isWaiting && "late")}>
                        {getHeadline()}
                    </h2>
                </Steady>
                <div
                    role="img"
                    aria-label={
                        shown.length
                            ? `Mistakes in your last ${shown.length} games, oldest first: ${shown.map((game) => game.mistakes.length).join(", ")}`
                            : "No mistakes to show yet"
                    }
                    className="flex h-24 items-end gap-1 border-b sm:h-36 sm:gap-2"
                >
                    {shown.map((game, index) => (
                        <span
                            key={game.game_id}
                            className={cn(
                                "max-w-10 flex-1 rounded-t",
                                canCompare && index < shownBefore ? "bg-muted-foreground/60" : "bg-low"
                            )}
                            style={{ height: `max(3px, ${(game.mistakes.length / highest) * 100}%)` }}
                        />
                    ))}
                </div>
                <div className="!mt-1 flex h-11 items-center justify-between gap-3 text-[15px] leading-5">
                    {note ??
                        (!hasEnough ? null : canCompare ? (
                            <>
                                <span className="text-muted-foreground">
                                    {mistakesPerGame(before).toFixed(1)} a game before
                                </span>
                                <span className="font-semibold text-low">
                                    {now.toFixed(1)} in your last {recent}
                                </span>
                            </>
                        ) : (
                            <span className="text-muted-foreground">
                                Clear mistakes in each of your last {shown.length} games, newest on the right.
                            </span>
                        ))}
                </div>
            </section>

            <section className="rounded-[20px] bg-card px-4 pb-1 pt-3.5 sm:px-5">
                <h2 className="text-[17px] font-semibold">What to work on</h2>
                <Steady others={[TALLEST_LIST]}>
                    {habits.length > 0 ? (
                        <HabitList habits={habits} onPick={({ found }) => setExample(found[0])} />
                    ) : (
                        <p
                            key={isChecking ? "waiting" : "known"}
                            className={cn("pb-3 pt-1 text-card-foreground/85", isChecking && "late")}
                        >
                            {getHabitsText()}
                        </p>
                    )}
                </Steady>
            </section>

            <section className="space-y-3 px-1">
                <h2 className="text-[17px] font-semibold">Choices without a clear mistake</h2>
                <dl className="space-y-3">
                    {(Object.keys(SITUATIONS) as (keyof typeof SITUATIONS)[]).map((situation) => {
                        const { turns = 0, mistakes = 0 } =
                            tendencies?.situations.find((found) => found.situation === situation) ?? {};
                        const sound = hasEnough && turns >= MIN_SITUATION_TURNS ? 1 - mistakes / turns : null;
                        return (
                            <div key={situation} className="space-y-1.5">
                                <div className="flex items-baseline justify-between gap-3 text-[15px]">
                                    <dt>{SITUATIONS[situation]}</dt>
                                    <dd className="tabular-nums">
                                        {sound !== null && `${Math.round(sound * 100)}% `}
                                        <span className="text-muted-foreground">
                                            {sound !== null ? `of ${turns}` : isChecking ? "\u00a0" : "Too few yet"}
                                        </span>
                                    </dd>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                                    <div className="h-full rounded-full bg-primary" style={{ width: `${(sound ?? 0) * 100}%` }} />
                                </div>
                            </div>
                        );
                    })}
                </dl>
            </section>

            {example && (
                <ReviewDialog
                    open
                    onOpenChange={(open) => !open && setExample(null)}
                    findGameId={async () => example.gameId}
                    sequence={example.sequence}
                />
            )}
        </>
    );
};

interface TendenciesProps {
    filter: ProfileStatsGameFilter;
    /** The games are still loading, are ready to check, or came from this device. */
    stage: "waiting" | "ready" | "offline";
}

/** Checked since the app opened, so that coming back to the page starts from there. Never saved. */
const known = new Map<string, TendenciesResponse>();
const keyOf = (player: string, filter: ProfileStatsGameFilter) => `${player}:${filter}`;

/** Remount with a new key to check again. */
const Tendencies = ({ filter, stage }: TendenciesProps) => {
    const { userUuid } = useSessionContext();
    const [tendencies, setTendencies] = useState<TendenciesResponse | null>(
        () => known.get(keyOf(userUuid, filter)) ?? null
    );
    /** What is checked so far. Shown only if the check stops there, as its numbers keep changing. */
    const [partial, setPartial] = useState<TendenciesResponse | null>(null);
    const [status, setStatus] = useState<"checking" | "done" | "failed">("checking");
    const isChecking = status === "checking";

    useEffect(() => {
        if (!isChecking || stage !== "ready") {
            return;
        }
        let cancelled = false;
        const check = async () => {
            for (let request = 0; request < MAX_REQUESTS && !cancelled; request++) {
                const result = await getMyTendencies(filter);
                if (cancelled) {
                    return;
                }
                // A restarted server starts over, so never go back to fewer games than before.
                setPartial((shown) => (shown && shown.games.length > result.games.length ? shown : result));
                if (result.games.length >= result.games_to_check) {
                    known.set(keyOf(userUuid, filter), result);
                    setTendencies(result);
                    return setStatus("done");
                }
            }
            throw new Error("The server did not get through all games");
        };
        check().catch((error) => {
            console.error("Failed to load tendencies:", error);
            if (!cancelled) {
                setStatus("failed");
            }
        });
        return () => {
            cancelled = true;
        };
    }, [filter, isChecking, stage, userUuid]);

    const covered = partial?.games.length ?? 0;
    const progress = `${covered} of ${partial?.games_to_check} games`;

    const getNote = () => {
        if (stage === "offline") {
            return <span className="text-muted-foreground">No connection. Your games are from last time.</span>;
        }
        if (status === "failed") {
            return (
                <>
                    <span>{partial ? `Only ${progress} could be checked.` : "The check didn’t finish."}</span>
                    <Button variant="outline" className="h-11" onClick={() => setStatus("checking")}>
                        Try again
                    </Button>
                </>
            );
        }
        if (isChecking && !tendencies && partial && covered < partial.games_to_check) {
            return <span className="late text-muted-foreground">Checked {progress} so far</span>;
        }
        return null;
    };

    return <Report tendencies={tendencies ?? (status === "failed" ? partial : null)} isChecking={isChecking && stage !== "offline"} note={getNote()} />;
};

export default Tendencies;
