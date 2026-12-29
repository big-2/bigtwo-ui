import { useEffect, useState } from "react";

import { getCompletedGame, getGameReview, getMyRecentGames } from "../services/api";
import { GameReviewResponse, ReviewedMove, ReviewMistake } from "../types.profile";
import { cardName, sortByRank } from "../utils/bigTwoHands";
import { cn } from "../lib/utils";
import { cardColour, rankLabel, SuitIcon } from "./CardFace";
import { Button } from "./ui/button";

type ReviewState =
    | { stage: "idle" | "loading" | "failed" | "unavailable" }
    | { stage: "ready"; review: GameReviewResponse };

const Cards = ({ cards, marked = [] }: { cards: string[]; marked?: string[] }) =>
    cards.length === 0 ? (
        <span className="font-medium">Pass</span>
    ) : (
        <span role="img" aria-label={cards.map(cardName).join(", ")} className="flex flex-wrap gap-1">
            {sortByRank(cards).map((card) => (
                <span
                    key={card}
                    className={cn(
                        "figures flex h-7 min-w-9 items-center justify-center gap-0.5 rounded-md bg-[#fffdf8] px-1.5 text-[15px] font-semibold",
                        marked.length > 0 && !marked.includes(card) && "opacity-60"
                    )}
                    style={{ color: cardColour(card) }}
                >
                    {rankLabel(card)}
                    <SuitIcon card={card} size={11} />
                </span>
            ))}
        </span>
    );

const MoveRow = ({ label, move }: { label: string; move: ReviewedMove }) => (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="w-24 text-sm text-muted-foreground">{label}</span>
        <Cards cards={move.cards} />
        <span className="ml-auto whitespace-nowrap text-sm">
            <span className="font-semibold">{Math.round(move.win_chance * 100)}% win</span>
            <span className="text-muted-foreground">, {move.cards_left.toFixed(1)} cards left</span>
        </span>
    </div>
);

const Mistake = ({ mistake }: { mistake: ReviewMistake }) => (
    <li className="space-y-3 rounded-xl border border-border/70 p-3">
        <div className="space-y-2">
            {mistake.table_cards.length > 0 ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="w-24 text-sm text-muted-foreground">To beat</span>
                    <Cards cards={mistake.table_cards} />
                </div>
            ) : (
                <p className="text-sm font-medium">You had the lead</p>
            )}
            <div className="flex items-start gap-x-3">
                <span className="w-24 flex-shrink-0 pt-1 text-sm text-muted-foreground">Your hand</span>
                <Cards cards={mistake.hand_cards} marked={mistake.better.cards} />
            </div>
            <p className="text-sm text-muted-foreground">
                Opponents held {mistake.opponent_card_counts.join(", ")} cards, in turn order.
            </p>
        </div>
        <div className="space-y-2 border-t border-border/70 pt-3">
            <MoveRow label={mistake.played.cards.length ? "You played" : "You chose"} move={mistake.played} />
            <MoveRow label="Better" move={mistake.better} />
        </div>
        <ul className="space-y-1 text-sm">
            {mistake.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
            ))}
        </ul>
    </li>
);

const ReviewResult = ({ review }: { review: GameReviewResponse }) => (
    <div className="space-y-3">
        <p className="text-sm">
            You had {review.choices} real {review.choices === 1 ? "choice" : "choices"}. {review.matched} matched the
            Expert bot, {review.close} {review.close === 1 ? "was" : "were"} about as good, and {review.mistake_count}{" "}
            cost you.
        </p>
        {review.mistakes.length > 0 ? (
            <ol className="space-y-3">
                {review.mistakes.map((mistake) => (
                    <Mistake key={mistake.sequence} mistake={mistake} />
                ))}
            </ol>
        ) : (
            <p className="text-sm font-medium">No costly mistakes in this game.</p>
        )}
        <p className="text-xs text-muted-foreground">
            Judged only on what you could see at the time. Each move was played out {review.playouts} times with the
            Expert bot in every seat, so real games will differ.
        </p>
    </div>
);

/** Shows what one game's review says, once `load` is asked for it. */
const ReviewPanel = ({ load, startsOpen }: { load: () => Promise<GameReviewResponse | null>; startsOpen?: boolean }) => {
    const [state, setState] = useState<ReviewState>({ stage: startsOpen ? "loading" : "idle" });
    const isLoading = state.stage === "loading";

    useEffect(() => {
        if (!isLoading) {
            return;
        }
        let cancelled = false;
        load()
            .then((review) => !cancelled && setState(review ? { stage: "ready", review } : { stage: "unavailable" }))
            .catch(() => !cancelled && setState({ stage: "failed" }));
        return () => {
            cancelled = true;
        };
        // `load` belongs to one game; callers remount this panel to change game.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isLoading]);

    return (
        <div aria-live="polite" aria-busy={isLoading}>
            {state.stage === "idle" && (
                <Button variant="outline" onClick={() => setState({ stage: "loading" })}>
                    Review my moves
                </Button>
            )}
            {isLoading && <p className="text-sm text-muted-foreground">Playing out your moves. This takes a few seconds.</p>}
            {state.stage === "unavailable" && (
                <p className="text-sm text-muted-foreground">
                    This game can’t be reviewed. Only games finished since reviews were added have the cards saved.
                </p>
            )}
            {state.stage === "failed" && (
                <div className="flex flex-wrap items-center gap-3">
                    <p className="text-sm">The review didn’t load.</p>
                    <Button variant="outline" onClick={() => setState({ stage: "loading" })}>
                        Try again
                    </Button>
                </div>
            )}
            {state.stage === "ready" && <ReviewResult review={state.review} />}
        </div>
    );
};

const GameReview = ({ gameId }: { gameId: string }) => <ReviewPanel load={() => getGameReview(gameId)} />;

/** Review of the game that just ended here. The win message has no game id, so look the game up. */
export const LatestGameReview = ({ roomId, winner }: { roomId: string; winner: string | null }) => (
    <ReviewPanel
        startsOpen
        load={async () => {
            const [latest] = (await getMyRecentGames(1)).games;
            const game = latest && (await getCompletedGame(latest.game_id));
            if (!game || game.room_id !== roomId || game.winner_uuid !== winner) {
                throw new Error("The finished game is not saved yet");
            }
            return getGameReview(game.game_id);
        }}
    />
);

export default GameReview;
