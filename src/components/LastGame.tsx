import { useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { useSessionContext } from "../contexts/SessionContext";
import { knownMistakes } from "../hooks/useMistakes";
import { cardsLeft, reviewSource } from "../offline/reviewSource";
import { loadGames } from "../offline/storage";
import { getMyRecentGames } from "../services/api";
import { cachedLastGame, cacheLastGame } from "../services/statsCache";
import type { PlayerRecentGameSummary } from "../types.profile";
import { ReviewDialog } from "./GameReview";

/** A way back into the review of the game the player finished last, here or on the server. */
const LastGame = ({ isCutOff }: { isCutOff: boolean }) => {
    const { userUuid } = useSessionContext();
    const [isOpen, setIsOpen] = useState(false);
    const [local] = useState(() => loadGames().finished[0]);
    const [online, setOnline] = useState<PlayerRecentGameSummary | undefined>(
        () => cachedLastGame(userUuid)
    );

    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        if (isCutOff || !userUuid) return;
        let isCancelled = false;
        getMyRecentGames(1)
            .then(({ games }) => {
                cacheLastGame(userUuid, games[0]);
                if (!isCancelled) setOnline(games[0]);
            })
            .catch(() => {}) // Already logged. The row is a shortcut, so nothing is lost without it.
            .finally(() => !isCancelled && setIsLoading(false));
        return () => {
            isCancelled = true;
        };
    }, [isCutOff, userUuid]);

    // The server's copy of an offline game can be a moment newer, but this device's works without a connection.
    const isLocal =
        local !== undefined &&
        (isCutOff || !online || online.game_id === local.id || local.finishedAt! >= Date.parse(online.completed_at));
    const source = useMemo(() => (isLocal ? reviewSource(local) : undefined), [isLocal, local]);
    const gameId = isLocal ? local.id : isCutOff ? undefined : online?.game_id;
    const mistakes = gameId === undefined ? undefined : knownMistakes(gameId);

    const describe = () => {
        if (!gameId) {
            return !isCutOff && isLoading ? "\u00a0" : "Finish a game to see how you played";
        }
        const left = isLocal ? cardsLeft(local) : online!.cards_remaining;
        return left === 0 ? "You won" : `You had ${left} ${left === 1 ? "card" : "cards"} left`;
    };

    // Always here, even without a game to review, so that finding one moves nothing.
    return (
        <section aria-labelledby="last-game">
            <h2 id="last-game" className="mb-2 text-[17px] font-semibold">
                From your last game
            </h2>
            <button
                type="button"
                disabled={!gameId}
                onClick={() => setIsOpen(true)}
                className="press flex min-h-[72px] w-full items-center gap-3.5 rounded-[18px] bg-card px-5 py-3 text-left"
            >
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-[17px] font-semibold">
                        {mistakes?.length
                            ? `${mistakes.length} ${mistakes.length === 1 ? "move" : "moves"} to look at`
                            : "Review your moves"}
                    </span>
                    <span className="mt-0.5 block truncate text-[15px] text-card-foreground/80">{describe()}</span>
                </span>
                {gameId && <ChevronRight aria-hidden="true" className="h-[22px] w-[22px] flex-shrink-0" />}
            </button>
            {gameId && (
                <ReviewDialog
                    open={isOpen}
                    onOpenChange={setIsOpen}
                    source={source}
                    findGameId={async () => gameId}
                    sequence={mistakes?.[0]?.turn.sequence}
                />
            )}
        </section>
    );
};

export default LastGame;
