import { useCallback, useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import { useSessionContext } from "../contexts/SessionContext";
import { cn } from "../lib/utils";
import { getMyProfileStats, getMyRecentGames } from "../services/api";
import { cachedStats, cacheStats } from "../services/statsCache";
import {
    PlayerPlayStyle,
    PlayerProfileStatsResponse,
    PlayerRecentGamesResponse,
    PlayerRecentGameSummary,
    ProfileStatsGameFilter,
} from "../types.profile";
import { ReviewDialog } from "./GameReview";
import SeoHead from "./SeoHead";
import SettingsButton from "./SettingsButton";
import Tendencies from "./Tendencies";
import { Button } from "./ui/button";

const RECENT_GAMES = 20;

const FILTERS: Array<{ value: ProfileStatsGameFilter; label: string; empty: string }> = [
    { value: "all", label: "All", empty: "Finish a game, and your progress shows up here." },
    { value: "human_only", label: "People", empty: "No finished games without bots yet." },
    { value: "with_bots", label: "Bots", empty: "No finished games with bots yet." },
];

const readFilter = (value: string | null): ProfileStatsGameFilter =>
    FILTERS.find((filter) => filter.value === value)?.value ?? "all";

const formatNumber = (value: number) => new Intl.NumberFormat().format(value);

const formatDate = (value: string) =>
    new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(
        new Date(value)
    );

const describeOpponents = ({ opponents }: PlayerRecentGameSummary) => {
    const people = opponents.filter(({ is_bot }) => !is_bot);
    if (people.length === 0) {
        return "Bots";
    }
    const names = people.map(({ display_name }) => display_name?.trim() || "Player").join(", ");
    return people.length < opponents.length ? `${names} and bots` : names;
};

const PLAY_KINDS: Array<{ key: keyof PlayerPlayStyle; label: string }> = [
    { key: "total_single_plays", label: "Singles" },
    { key: "total_pair_plays", label: "Pairs" },
    { key: "total_triple_plays", label: "Triples" },
    { key: "total_five_card_plays", label: "Five cards" },
    { key: "total_passes", label: "Passes" },
];

/** What the player does with their turns. */
const PlayMix = ({ style }: { style: PlayerPlayStyle }) => {
    const total = PLAY_KINDS.reduce((sum, { key }) => sum + style[key], 0);
    if (total === 0) {
        return null;
    }
    return (
        <section aria-labelledby="play-mix" className="px-1">
            <h2 id="play-mix" className="text-[17px] font-semibold">
                How you use your turns
            </h2>
            <dl className="mt-2 flex justify-between gap-2">
                {PLAY_KINDS.map(({ key, label }) => (
                    <div key={key} className="flex min-w-0 flex-col-reverse">
                        <dt className="text-sm text-muted-foreground">{label}</dt>
                        <dd className="figures text-2xl font-semibold">{Math.round((style[key] / total) * 100)}%</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
};

const MyStatsPage = () => {
    const { userUuid, isLoading } = useSessionContext();
    const [searchParams, setSearchParams] = useSearchParams();
    const filter = readFilter(searchParams.get("filter"));
    const [known] = useState(() => cachedStats(userUuid, filter));
    const [stats, setStats] = useState<PlayerProfileStatsResponse | null>(known?.stats ?? null);
    const [recentGames, setRecentGames] = useState<PlayerRecentGamesResponse | null>(known?.recentGames ?? null);
    const [status, setStatus] = useState<"loading" | "loaded" | "cached" | "failed">("loading");
    const [reviewing, setReviewing] = useState<string | null>(null);

    const load = useCallback(
        async (isCurrent: () => boolean) => {
            setStatus("loading");
            // What is known already, until the new numbers are here
            const cached = cachedStats(userUuid, filter);
            if (cached) {
                setStats(cached.stats);
                setRecentGames(cached.recentGames);
            }
            try {
                const [loadedStats, loadedGames] = await Promise.all([
                    getMyProfileStats(filter),
                    getMyRecentGames(RECENT_GAMES, filter),
                ]);
                cacheStats(userUuid, filter, { stats: loadedStats, recentGames: loadedGames });
                if (!isCurrent()) return;
                setStats(loadedStats);
                setRecentGames(loadedGames);
                setStatus("loaded");
            } catch (error) {
                console.error("Failed to load the stats:", error);
                if (!isCurrent()) return;
                setStats(cached?.stats ?? null);
                setRecentGames(cached?.recentGames ?? null);
                setStatus(cached ? "cached" : "failed");
            }
        },
        [filter, userUuid]
    );

    useEffect(() => {
        if (isLoading) return;
        let isCurrent = true;
        void load(() => isCurrent);
        return () => {
            isCurrent = false;
        };
    }, [isLoading, load]);

    const games = recentGames?.games ?? [];
    const summary = stats?.summary;
    const hasPlayed = (summary?.games_played ?? 0) > 0 || games.length > 0;
    const isLoaded = status === "loaded";

    return (
        <>
            <SeoHead
                title="My Big Two Stats | big2.app"
                description="See how your Big Two play is improving, what to work on, and your recent games."
                canonicalPath="/me/stats"
                robots="noindex, nofollow"
            />
            <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6 px-4 pb-6 pt-[calc(var(--safe-top)+12px)] sm:gap-8 sm:px-6 sm:py-8">
                <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <h1 className="mr-auto px-1 text-[28px] font-semibold leading-tight tracking-[-0.025em] sm:text-[34px]">
                        Progress
                    </h1>
                    <div role="group" aria-label="Games" className="flex rounded-[13px] bg-sunken p-[3px]">
                        {FILTERS.map(({ value, label }) => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={filter === value}
                                onClick={() => setSearchParams(value === "all" ? {} : { filter: value }, { replace: true })}
                                className={cn(
                                    "press h-10 rounded-[10px] px-3 text-[15px] font-semibold",
                                    filter === value ? "bg-card" : "text-muted-foreground"
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <SettingsButton className="-mr-2.5 -ml-2 sm:hidden" />
                </header>

                {status === "loading" && !stats && <p role="status" className="late px-1 text-muted-foreground">Loading your games</p>}
                {status === "failed" && (
                    <div role="alert" className="flex flex-wrap items-center gap-3 px-1">
                        <p>Your stats didn’t load.</p>
                        <Button variant="outline" className="h-11" onClick={() => void load(() => true)}>
                            Try again
                        </Button>
                    </div>
                )}

                {isLoaded && !hasPlayed && (
                    <section className="flex flex-col items-start gap-4 px-1">
                        <p className="text-lg">{FILTERS.find(({ value }) => value === filter)!.empty}</p>
                        <Link
                            to="/"
                            className="press flex h-[54px] items-center rounded-[14px] bg-primary px-6 text-[17px] font-semibold text-primary-foreground"
                        >
                            Play a game
                        </Link>
                    </section>
                )}

                {games.length > 0 && (
                    <Tendencies
                        key={isLoaded ? `${filter}:${games[0].game_id}` : "waiting"}
                        filter={filter}
                        stage={isLoaded ? "ready" : status === "cached" ? "offline" : "waiting"}
                    />
                )}

                {stats && hasPlayed && <PlayMix style={stats.play_style} />}

                {games.length > 0 && (
                    <section aria-labelledby="games" className="px-1">
                        <h2 id="games" className="text-[17px] font-semibold">
                            Your games
                        </h2>
                        {summary && (
                            <div className="text-[15px] text-muted-foreground">
                                <p className="truncate">
                                    {formatNumber(summary.games_played)} played, {formatNumber(summary.wins)} won (
                                    {Math.round(summary.win_rate * 100)}%)
                                </p>
                                <p className="truncate">
                                    Best run: {summary.best_win_streak} {summary.best_win_streak === 1 ? "win" : "wins"} in a row
                                    {summary.current_win_streak > 1 && `. Now on ${summary.current_win_streak}`}
                                </p>
                            </div>
                        )}
                        <ul className="mt-1 divide-y">
                            {games.map((game) => {
                                const hasWon = game.winner_uuid === userUuid;
                                const left = `${game.cards_remaining} ${game.cards_remaining === 1 ? "card" : "cards"} left`;
                                return (
                                    <li key={game.game_id}>
                                        <button
                                            type="button"
                                            aria-label={`Review: ${hasWon ? "won" : `lost with ${left}`}, ${formatDate(game.completed_at)}`}
                                            onClick={() => setReviewing(game.game_id)}
                                            className="press flex min-h-[60px] w-full items-center gap-3 py-2 text-left"
                                        >
                                            <span className="min-w-0 flex-1">
                                                <span className={cn("block font-semibold", hasWon && "text-low")}>
                                                    {hasWon ? "Won" : left}
                                                </span>
                                                <span className="block truncate text-[15px] leading-5 text-muted-foreground">
                                                    {describeOpponents(game)}
                                                </span>
                                            </span>
                                            <span className="flex-shrink-0 text-[15px] text-muted-foreground">
                                                {formatDate(game.completed_at)}
                                            </span>
                                            <ChevronRight
                                                aria-hidden="true"
                                                className="h-5 w-5 flex-shrink-0 text-muted-foreground"
                                            />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}
            </div>

            {reviewing && (
                <ReviewDialog
                    open
                    onOpenChange={(isOpen) => !isOpen && setReviewing(null)}
                    findGameId={async () => reviewing}
                />
            )}
        </>
    );
};

export default MyStatsPage;
