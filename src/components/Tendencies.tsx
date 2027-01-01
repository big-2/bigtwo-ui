import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";

import { cn } from "../lib/utils";
import { getMyTendencies } from "../services/api";
import { ProfileStatsGameFilter, TendenciesResponse, TendencyTag } from "../types.profile";
import { ReviewDialog } from "./GameReview";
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

const Trend = ({ games }: { games: TendenciesResponse["games"] }) => {
    const recent = trendGames(games.length);
    const latest = games.slice(0, recent);
    const before = games.slice(recent);
    const canCompare = before.length >= recent;
    const now = mistakesPerGame(latest);
    const shown = games.slice(0, CHART_GAMES).reverse();
    const shownBefore = Math.max(0, shown.length - latest.length);
    const highest = Math.max(1, ...shown.map((game) => game.mistakes.length));

    return (
        <section className="space-y-4">
            <h2 className="text-balance text-[22px] font-semibold leading-tight tracking-[-0.015em] sm:text-[28px]">
                {canCompare
                    ? describeTrend(now, mistakesPerGame(before))
                    : now === 0
                      ? "No clear mistakes so far"
                      : `${now.toFixed(1)} mistakes a game so far`}
            </h2>
            <div
                role="img"
                aria-label={`Mistakes in your last ${shown.length} games, oldest first: ${shown.map((game) => game.mistakes.length).join(", ")}`}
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
            <p className="!mt-2 flex flex-wrap justify-between gap-x-4 text-[15px]">
                {canCompare ? (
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
                )}
            </p>
        </section>
    );
};

const Findings = ({ tendencies, isPartial }: { tendencies: TendenciesResponse; isPartial: boolean }) => {
    const { games } = tendencies;
    // Held here so an open review stays open when newly checked games change the list of habits.
    const [example, setExample] = useState<{ gameId: string; sequence: number } | null>(null);
    if (games.length < MIN_GAMES) {
        const missing = MIN_GAMES - games.length;
        return (
            <section className="space-y-1.5">
                <h2 className="text-[22px] font-semibold leading-tight tracking-[-0.015em]">
                    {missing} more {missing === 1 ? "game" : "games"} to see your habits
                </h2>
                <p className="text-muted-foreground">
                    Every finished game is compared with how the Expert bot would play. Games from before reviews were
                    added don’t count.
                </p>
            </section>
        );
    }

    const habits = findHabits(tendencies);
    const situations = tendencies.situations
        .filter((situation) => situation.turns >= MIN_SITUATION_TURNS)
        .map((situation) => ({ ...situation, sound: 1 - situation.mistakes / situation.turns }))
        .sort((a, b) => b.sound - a.sound);

    return (
        <>
            <Trend games={games} />

            <section className="rounded-[20px] bg-card px-4 pb-1 pt-3.5 sm:px-5">
                <h2 className="text-[17px] font-semibold">What to work on</h2>
                {habits.length === 0 ? (
                    <p className="pb-3 pt-1 text-card-foreground/85">
                        {isPartial
                            ? "No repeated mistakes so far."
                            : "No mistake keeps coming back. Review single games to find the rest."}
                    </p>
                ) : (
                    <ol className="divide-y">
                        {habits.map(({ tag, title, tip, found }) => (
                            <li key={tag}>
                                <button
                                    type="button"
                                    onClick={() => setExample(found[0])}
                                    className="press flex w-full items-center gap-3 py-3 text-left"
                                >
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[17px] font-semibold">{title}</span>
                                        <span className="mt-0.5 block text-[15px] leading-snug text-card-foreground/80">
                                            {tip}
                                        </span>
                                    </span>
                                    <span className="figures text-xl font-semibold text-low">
                                        {found.length}×<span className="sr-only">, see an example</span>
                                    </span>
                                    <ChevronRight aria-hidden="true" className="h-5 w-5 flex-shrink-0 opacity-70" />
                                </button>
                            </li>
                        ))}
                    </ol>
                )}
            </section>

            {situations.length > 0 && (
                <section className="space-y-3 px-1">
                    <h2 className="text-[17px] font-semibold">Choices without a clear mistake</h2>
                    <dl className="space-y-3">
                        {situations.map(({ situation, sound, turns: count }) => (
                            <div key={situation} className="space-y-1.5">
                                <div className="flex items-baseline justify-between gap-3 text-[15px]">
                                    <dt>{SITUATIONS[situation]}</dt>
                                    <dd className="tabular-nums">
                                        {Math.round(sound * 100)}%{" "}
                                        <span className="text-muted-foreground">of {count}</span>
                                    </dd>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                                    <div className="h-full rounded-full bg-primary" style={{ width: `${sound * 100}%` }} />
                                </div>
                            </div>
                        ))}
                    </dl>
                </section>
            )}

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

/** Remount with a new key to check again. */
const Tendencies = ({ filter }: { filter: ProfileStatsGameFilter }) => {
    const [tendencies, setTendencies] = useState<TendenciesResponse | null>(null);
    const [status, setStatus] = useState<"checking" | "done" | "failed">("checking");
    const isChecking = status === "checking";

    useEffect(() => {
        if (!isChecking) {
            return;
        }
        let cancelled = false;
        const check = async () => {
            for (let request = 0; request < MAX_REQUESTS && !cancelled; request++) {
                const result = await getMyTendencies(filter);
                if (cancelled) {
                    return;
                }
                // A restarted server starts over, so never show fewer games than before.
                setTendencies((known) => (known && known.games.length > result.games.length ? known : result));
                if (result.games.length >= result.games_to_check) {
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
    }, [filter, isChecking]);

    const covered = tendencies?.games.length ?? 0;
    const progress = `${covered} of ${tendencies?.games_to_check} games`;

    return (
        <>
            {isChecking && (
                <p className="text-muted-foreground" role="status">
                    {tendencies
                        ? `Checked ${progress} so far. Still going…`
                        : "Checking your moves against the Expert. This can take a few seconds…"}
                </p>
            )}
            {status === "failed" && (
                <div className="flex flex-wrap items-center gap-3">
                    <p>{tendencies ? `Only ${progress} could be checked.` : "Your habits didn’t load."}</p>
                    <Button variant="outline" className="h-11" onClick={() => setStatus("checking")}>
                        Try again
                    </Button>
                </div>
            )}
            {tendencies && (status === "done" || covered >= MIN_GAMES) && (
                <Findings tendencies={tendencies} isPartial={status !== "done"} />
            )}
        </>
    );
};

export default Tendencies;
