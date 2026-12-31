import { useEffect, useState } from "react";

import { getMyTendencies } from "../services/api";
import { ProfileStatsGameFilter, TendenciesResponse, TendencyTag } from "../types.profile";
import { ReviewDialog } from "./GameReview";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

const MIN_GAMES = 3;
/** Once is an accident, twice is a habit worth naming. */
const MIN_REPEATS = 2;
const MAX_HABITS = 3;
/** Below this, a situation says more about the cards dealt than about the player. */
const MIN_SITUATION_TURNS = 10;
/** Games in the "latest" half of the comparison over time, with fewer until there are enough. */
const trendGames = (count: number) => (count >= 40 ? 20 : 10);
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
    (games.reduce((sum, game) => sum + game.mistakes.length, 0) / games.length).toFixed(1);

const Findings = ({ tendencies, isPartial }: { tendencies: TendenciesResponse; isPartial: boolean }) => {
    const { games } = tendencies;
    // Held here so an open review stays open when newly checked games change the list of habits.
    const [example, setExample] = useState<{ gameId: string; sequence: number } | null>(null);
    if (games.length < MIN_GAMES) {
        return (
            <p className="text-sm text-muted-foreground">
                Finish at least {MIN_GAMES} games to see your habits. Games from before reviews were added don’t count.
            </p>
        );
    }

    const turns = games.reduce((sum, game) => sum + game.turns, 0);
    const mistakes = games.reduce((sum, game) => sum + game.mistakes.length, 0);
    const habits = findHabits(tendencies);
    const situations = tendencies.situations
        .filter((situation) => situation.turns >= MIN_SITUATION_TURNS)
        .map((situation) => ({ ...situation, sound: 1 - situation.mistakes / situation.turns }))
        .sort((a, b) => b.sound - a.sound);
    const recent = trendGames(games.length);
    const latest = games.slice(0, recent);
    const earlier = games.slice(recent);

    return (
        <div className="space-y-6">
            <div className="space-y-1">
                <p className="text-lg font-semibold">
                    {mistakes === 0
                        ? `No clear mistakes in ${turns} choices.`
                        : `${mistakes} clear ${mistakes === 1 ? "mistake" : "mistakes"} in ${turns} choices.`}
                </p>
                <p className="text-sm text-muted-foreground">
                    {earlier.length >= recent
                        ? `${mistakesPerGame(latest)} a game in your latest ${recent}, ${mistakesPerGame(earlier)} in the ${earlier.length} before.`
                        : `${mistakesPerGame(games)} a game over your last ${games.length}.`}
                </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
                <section className="space-y-3">
                    <h3 className="text-sm font-medium text-muted-foreground">What to work on</h3>
                    {habits.length === 0 ? (
                        <p className="text-sm">
                            {isPartial
                                ? "No repeated mistakes so far."
                                : "No mistake keeps coming back. Review single games to find the rest."}
                        </p>
                    ) : (
                        <ol className="divide-y divide-border/70">
                            {habits.map(({ tag, title, tip, found }) => (
                                <li
                                    key={tag}
                                    className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                                >
                                    <div className="space-y-1">
                                        <p className="font-medium">
                                            {title}{" "}
                                            <span className="font-normal text-muted-foreground">
                                                {found.length} times
                                            </span>
                                        </p>
                                        <p className="max-w-[60ch] text-sm text-muted-foreground">{tip}</p>
                                    </div>
                                    <Button variant="outline" onClick={() => setExample(found[0])}>
                                        See example
                                    </Button>
                                </li>
                            ))}
                        </ol>
                    )}
                </section>

                {situations.length > 0 && (
                    <section className="space-y-3">
                        <h3 className="text-sm font-medium text-muted-foreground">Choices without a clear mistake</h3>
                        <dl className="space-y-3">
                            {situations.map(({ situation, sound, turns: count }) => (
                                <div key={situation} className="space-y-1.5">
                                    <div className="flex items-baseline justify-between gap-3 text-sm">
                                        <dt>{SITUATIONS[situation]}</dt>
                                        <dd className="tabular-nums">
                                            {Math.round(sound * 100)}%{" "}
                                            <span className="text-muted-foreground">of {count}</span>
                                        </dd>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                                        <div
                                            className="h-full rounded-full bg-primary"
                                            style={{ width: `${sound * 100}%` }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </dl>
                    </section>
                )}
            </div>

            {example && (
                <ReviewDialog
                    open
                    onOpenChange={(open) => !open && setExample(null)}
                    findGameId={async () => example.gameId}
                    sequence={example.sequence}
                />
            )}
        </div>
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
        <Card>
            <CardHeader>
                <CardTitle>Your habits</CardTitle>
                <CardDescription>Your latest games, up to 100, compared with how the Expert bot would play.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                {isChecking && (
                    <p className="text-sm text-muted-foreground" role="status">
                        {tendencies
                            ? `Checked ${progress} so far. Still going…`
                            : "Checking your moves against the Expert. This can take a few seconds…"}
                    </p>
                )}
                {status === "failed" && (
                    <div className="flex flex-wrap items-center gap-3">
                        <p className="text-sm">
                            {tendencies ? `Only ${progress} could be checked.` : "Your habits didn’t load."}
                        </p>
                        <Button variant="outline" onClick={() => setStatus("checking")}>
                            Try again
                        </Button>
                    </div>
                )}
                {tendencies && (status === "done" || covered >= MIN_GAMES) && (
                    <Findings tendencies={tendencies} isPartial={status !== "done"} />
                )}
            </CardContent>
        </Card>
    );
};

export default Tendencies;
