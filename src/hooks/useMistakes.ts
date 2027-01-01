import { useEffect, useRef, useState } from "react";
import type { ReviewSource } from "../components/GameReview";
import type { GameReviewResponse, ReviewedTurn, TurnReviewResponse } from "../types.profile";

/** The server saves a game shortly after it ends. */
const ATTEMPTS = 4;
const RETRY_MS = 1500;

export interface Mistake {
    turn: ReviewedTurn;
    /** What the player did. Empty for a pass. */
    made: string[];
    result: TurnReviewResponse;
}

export type MistakesState =
    | { stage: "checking" | "failed"; gameId?: string }
    /** The most costly first. */
    | { stage: "done"; gameId: string; mistakes: Mistake[] };

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
const costOf = ({ result }: Mistake) => result.other_win_chance - result.made_win_chance;

/** Games checked since the app opened. Verdicts are worked out when needed and never saved. */
const checked = new Map<string, Mistake[]>();
export const knownMistakes = (gameId: string) => checked.get(gameId);

interface UseMistakesOptions {
    source: ReviewSource;
    findGameId: () => Promise<string>;
    /** Turns down a game that is not the one on screen, such as the one before it. */
    isRightGame: (review: GameReviewResponse) => boolean;
}

/** Checks the game that just ended for clear mistakes. Mount it for one game. */
export const useMistakes = (options: UseMistakesOptions): MistakesState => {
    const [state, setState] = useState<MistakesState>({ stage: "checking" });
    const latest = useRef(options);
    latest.current = options;

    useEffect(() => {
        let isCancelled = false;

        const load = async (attempt = 1): Promise<{ gameId: string; review: GameReviewResponse }> => {
            try {
                const { source, findGameId, isRightGame } = latest.current;
                const gameId = await findGameId();
                const review = await source.getGameReview(gameId);
                if (!review || !isRightGame(review)) {
                    throw new Error("The finished game is not saved yet");
                }
                return { gameId, review };
            } catch (error) {
                if (attempt === ATTEMPTS || isCancelled) throw error;
                await wait(RETRY_MS);
                return load(attempt + 1);
            }
        };

        const check = async () => {
            const { gameId, review } = await load();
            if (isCancelled) return;
            setState({ stage: "checking", gameId });
            const mistakes: Mistake[] = [];
            // A move that is the Expert's own is never a mistake.
            for (const turn of review.turns.filter((turn) => !turn.same_as_expert)) {
                const result = await latest.current.source.getTurnReview(gameId, turn.sequence);
                if (isCancelled) return;
                if (result.verdict === "mistake") {
                    mistakes.push({ turn, made: review.moves[turn.sequence - 1].cards, result });
                }
            }
            mistakes.sort((a, b) => costOf(b) - costOf(a));
            checked.set(gameId, mistakes);
            setState({ stage: "done", gameId, mistakes });
        };

        check().catch((error) => {
            console.error("Failed to check the game for mistakes:", error);
            if (!isCancelled) setState(({ gameId }) => ({ stage: "failed", gameId }));
        });
        return () => {
            isCancelled = true;
        };
    }, []);

    return state;
};
