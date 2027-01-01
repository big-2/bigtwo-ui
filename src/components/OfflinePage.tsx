import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { BOT_SEAL_ID } from "../data/seals";
import type { GameRecord, Level } from "../offline/engine/record";
import { chooseExpert, reviewTurn } from "../offline/engineClient";
import { deal, LocalGame, PLAYER_IDS } from "../offline/localGame";
import { keepModel } from "../offline/model";
import { cardsLeft, reviewSource } from "../offline/reviewSource";
import { loadGames, saveGame } from "../offline/storage";
import { subscribeToSync, syncCount, syncGames } from "../offline/sync";
import { ConnectionState } from "../services/websocket-reconnect";
import { ReviewDialog } from "./GameReview";
import GameScreen from "./GameScreen";
import RoomHeader from "./RoomHeader";
import { BOT_LEVELS } from "./RoomLobby";
import SeoHead from "./SeoHead";
import { Button } from "./ui/button";

const [HUMAN, ...BOTS] = PLAYER_IDS;
const NAMES = Object.fromEntries(BOTS.map((bot, i) => [bot, `Bot ${i + 1}`]));
// The "AI" level needs the server.
const LEVELS = BOT_LEVELS.filter((level): level is { value: Level; label: string } => level.value !== "ai");

const levelName = (level: Level) => LEVELS.find(({ value }) => value === level)!.label;
const cardCount = (count: number) => `${count} ${count === 1 ? "card" : "cards"}`;

export interface OfflineRequest {
    level?: Level;
    resume?: boolean;
}

interface PlayingProps {
    game: LocalGame;
    notice: string | null;
    onPlayAgain: () => void;
    onExit: () => void;
}

const Playing = ({ game, notice, onPlayAgain, onExit }: PlayingProps) => {
    const [initialGame] = useState(() => game.gameStart());
    const local = useMemo(() => ({ gameId: game.record.id, source: reviewSource(game.record) }), [game]);

    // After the screen's own effects, so that it is listening when the first bot moves.
    useEffect(() => {
        game.start();
        return () => game.stop();
    }, [game]);

    return (
        <GameScreen
            uuid={HUMAN}
            roomId=""
            socket={game}
            initialGame={initialGame}
            mapping={NAMES}
            avatars={{}}
            botUuids={new Set(BOTS)}
            botDifficultyByUuid={Object.fromEntries(BOTS.map((bot) => [bot, game.record.level]))}
            connectionState={ConnectionState.CONNECTED}
            notice={notice}
            onReturnToLobby={onExit}
            onPlayAgain={onPlayAgain}
            onExit={onExit}
            local={local}
        />
    );
};

const OfflinePage = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [notice, setNotice] = useState<string | null>(null);

    const start = (record: GameRecord) => {
        saveGame(record);
        return new LocalGame(record, {
            chooseExpert,
            save: (played) => {
                saveGame(played);
                if (played.finishedAt !== null) void syncGames();
            },
            // Ahead of the review, which asks for the same turns.
            onChoice: (played, sequence) => void reviewTurn(played, sequence).catch(() => {}),
            onExpertFailed: () => setNotice("Expert didn’t load. The bots are playing Easy."),
        });
    };

    // The home page sends a level to deal, or asks to go on with the unfinished game. That game is the
    // first thing to show, without this page's own list before it.
    const [game, setGame] = useState<LocalGame | null>(() => {
        const request = location.state as OfflineRequest | null;
        const { current } = loadGames();
        if (request?.resume && current) return start(current);
        // With a game to resume, the page explains that a new one replaces it.
        return request?.level && !current ? start(deal(request.level)) : null;
    });
    const [reviewing, setReviewing] = useState<GameRecord | null>(null);
    const reviewingSource = useMemo(() => reviewing && reviewSource(reviewing), [reviewing]);
    // A sync can add and mark games, so the list is read again after one.
    useSyncExternalStore(subscribeToSync, syncCount);
    const saved = game ? null : loadGames();
    const waiting = saved?.finished.filter((record) => !record.sync).length ?? 0;

    useEffect(() => {
        keepModel().catch((error) => console.warn("Could not keep the Expert for later:", error));
    }, []);

    const open = (record: GameRecord) => {
        setNotice(null);
        setGame(start(record));
    };

    // Forget the request, so that going back or refreshing does not repeat it
    useEffect(() => {
        if (location.state) navigate(location.pathname, { replace: true, state: null });
    }, [location.pathname, location.state, navigate]);

    return (
        <>
            <SeoHead
                title="Play Big Two Offline | big2.app"
                description="Play Big Two against bots and review your moves without a connection."
                canonicalPath="/offline"
                robots="noindex, nofollow"
            />
            {!saved ? (
                <Playing
                    key={game!.record.id}
                    game={game!}
                    notice={notice}
                    onPlayAgain={() => open(deal(game!.record.level))}
                    onExit={() => setGame(null)}
                />
            ) : (
                <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6 px-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
                    <div className="-mx-4">
                        <RoomHeader
                            backLabel="Back to home"
                            onBack={() => navigate("/")}
                            connectionState={ConnectionState.CONNECTED}
                            notice={null}
                        />
                    </div>
                    <main className="flex flex-col gap-6">
                        <div className="flex items-center gap-4">
                            <img src={`/seals/${BOT_SEAL_ID}.svg`} alt="" className="h-16 w-16" />
                            <div className="min-w-0">
                                <h1 className="text-[26px] font-medium leading-tight tracking-[-0.02em]">
                                    Play offline
                                </h1>
                                <p className="text-muted-foreground">
                                    Bots and game review work without a connection.
                                </p>
                                {waiting > 0 && (
                                    <p role="status" className="text-[15px] text-muted-foreground">
                                        {waiting} {waiting === 1 ? "game" : "games"} waiting to be sent.
                                    </p>
                                )}
                            </div>
                        </div>

                        {saved.current && (
                            <button
                                type="button"
                                onClick={() => open(saved.current!)}
                                className="press min-h-14 rounded-xl bg-primary px-4 py-2 text-[17px] font-medium text-primary-foreground"
                            >
                                Resume game
                                <span className="block text-[15px] font-normal">
                                    {levelName(saved.current.level)} bots, you have{" "}
                                    {cardCount(cardsLeft(saved.current))}
                                </span>
                            </button>
                        )}

                        <section aria-labelledby="new-game" className="flex flex-col gap-2.5 border-t pt-5">
                            <h2 id="new-game" className="text-xl font-medium">
                                New game
                            </h2>
                            <div className="flex gap-2.5">
                                {LEVELS.map(({ value, label }) => (
                                    <button
                                        key={value}
                                        type="button"
                                        onClick={() => open(deal(value))}
                                        className="press h-14 flex-1 rounded-xl bg-card text-[17px] font-medium"
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            {saved.current && (
                                <p className="text-[15px] text-muted-foreground">
                                    A new game replaces the one you can resume.
                                </p>
                            )}
                        </section>

                        <section aria-labelledby="finished" className="border-t pt-5">
                            <h2 id="finished" className="text-xl font-medium">
                                Finished games
                            </h2>
                            {saved.finished.length === 0 && (
                                <p className="mt-1 text-muted-foreground">
                                    None yet. Finish a game to review your moves.
                                </p>
                            )}
                            <ul>
                                {saved.finished.map((record) => {
                                    const left = cardsLeft(record);
                                    const date = new Date(record.finishedAt!).toLocaleString(undefined, {
                                        dateStyle: "medium",
                                        timeStyle: "short",
                                    });
                                    return (
                                        <li key={record.id} className="flex min-h-[68px] items-center gap-4 border-b py-2">
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[17px] font-medium">
                                                    {left ? `${cardCount(left)} left` : "You won"}
                                                </p>
                                                <p className="text-[15px] leading-5 text-muted-foreground">
                                                    {levelName(record.level)} bots, {date}
                                                </p>
                                            </div>
                                            <Button
                                                variant="outline"
                                                className="h-11 rounded-[10px] text-base"
                                                aria-label={`Review the game of ${date}`}
                                                onClick={() => setReviewing(record)}
                                            >
                                                Review
                                            </Button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    </main>
                </div>
            )}
            {reviewing && !game && (
                <ReviewDialog
                    open
                    onOpenChange={(isOpen) => !isOpen && setReviewing(null)}
                    source={reviewingSource!}
                    findGameId={async () => reviewing.id}
                />
            )}
        </>
    );
};

export default OfflinePage;
