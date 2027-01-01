import { type ReactNode } from "react";
import { useMistakes } from "../hooks/useMistakes";
import { cn } from "../lib/utils";
import { cardName } from "../utils/bigTwoHands";
import { cardsText } from "../utils/gameReview";
import CardFace from "./CardFace";
import { findFinishedGame, ReviewDialog, type ReviewSource, SERVER } from "./GameReview";
import Seal from "./Seal";

/** At this many cards or fewer, a loss was close. */
const CLOSE_CARDS = 3;

const cardCount = (count: number) => `${count} ${count === 1 ? "card" : "cards"}`;
const moveText = (cards: string[], verb: string, pass: string) => (cards.length ? `${verb} ${cardsText(cards)}` : pass);
const isSame = (a: string[], b: string[]) => a.length === b.length && a.every((card) => b.includes(card));

const CardStack = ({ cards }: { cards: string[] }) => (
    <div role="img" aria-label={cards.map(cardName).join(", ")} className="flex flex-shrink-0 self-start">
        {cards.map((card, index) => (
            <span
                key={card}
                className="relative block h-[84px] w-[60px] rounded-[7px] bg-[#fffdf8] shadow-[-4px_2px_10px_-4px_rgba(0,0,0,.45)]"
                style={{ marginLeft: index && (cards.length > 3 ? -40 : -32) }}
            >
                <CardFace card={card} rankSize={25} suitSize={15} padding={6} pipSize={index === cards.length - 1 ? 26 : undefined} />
            </span>
        ))}
    </div>
);

export interface Standing {
    uuid: string;
    name: string;
    avatar?: string;
    isBot: boolean;
    /** Cards left. */
    count: number;
}

interface GameOverProps {
    /** In turn order, with the player first. */
    standings: Standing[];
    winner: string;
    winningCards: string[];
    roomId: string;
    /** Set for a game on this device. */
    local?: { source: ReviewSource; gameId: string };
    feedback: ReactNode;
    isReviewing: boolean;
    onReviewingChange: (isReviewing: boolean) => void;
    /** Shown at the bottom. */
    action: ReactNode;
}

/** How the game ended, and the move most worth learning from. */
const GameOver = ({
    standings,
    winner,
    winningCards,
    roomId,
    local,
    feedback,
    isReviewing,
    onReviewingChange,
    action,
}: GameOverProps) => {
    const source = local?.source ?? SERVER;
    const findGameId = async () => local?.gameId ?? findFinishedGame(roomId, winner);
    const check = useMistakes({
        source,
        findGameId,
        isRightGame: ({ moves }) => isSame(moves[moves.length - 1]?.cards ?? [], winningCards),
    });

    const [me] = standings;
    const hasWon = winner === me.uuid;
    const winnerName = standings.find(({ uuid }) => uuid === winner)?.name ?? "Player";
    const places = [...standings].sort((a, b) => a.count - b.count);

    const mistakes = check.stage === "done" ? check.mistakes : [];
    const [worst] = mistakes;

    const describeCheck = () => {
        if (worst) {
            const { made, turn, result } = worst;
            return {
                title: hasWon ? "Your biggest slip" : "Your costliest move",
                text: `${moveText(made, "You played", "You passed")}. Expert would ${moveText(turn.other, "play", "pass")}, for a ${Math.round(result.other_win_chance * 100)}% chance to win instead of ${Math.round(result.made_win_chance * 100)}%.`,
                button: mistakes.length === 1 ? "Review the mistake" : `Review ${mistakes.length} mistakes`,
            };
        }
        if (check.stage === "done") {
            return {
                title: "No clear mistakes",
                text: "Nothing you did cost you much. See where the Expert would have played differently.",
                button: "Review my moves",
            };
        }
        return {
            title: "How did you play?",
            text:
                check.stage === "checking"
                    ? "Checking your moves against the Expert…"
                    : "See what the Expert would have played on your turns.",
            button: "Review my moves",
        };
    };
    const { title, text, button } = describeCheck();

    return (
        <>
            <main className="mx-auto flex w-full max-w-[520px] flex-1 flex-col gap-6 pt-2">
                <h2 className="text-balance text-[32px] font-semibold leading-[1.1] tracking-[-0.025em]">
                    {hasWon ? (
                        "You won!"
                    ) : (
                        <>
                            {me.count <= CLOSE_CARDS ? "So close." : `${winnerName} won.`}
                            <br />
                            You had {cardCount(me.count)} left.
                        </>
                    )}
                </h2>

                <ol aria-label="Results" className="divide-y">
                    {places.map(({ uuid, name, avatar, isBot, count }) => (
                        <li key={uuid} className="flex h-[52px] items-center gap-3">
                            <Seal playerUuid={uuid} avatar={avatar} isBot={isBot} size={34} />
                            <span
                                className={cn("min-w-0 flex-1 truncate", (uuid === me.uuid || uuid === winner) && "font-semibold")}
                            >
                                {name}
                            </span>
                            <span className={cn("figures text-xl font-semibold", uuid === winner && "text-low")}>
                                {uuid === winner ? "Won" : `${count} left`}
                            </span>
                        </li>
                    ))}
                </ol>

                <section aria-live="polite" className="flex flex-col gap-[18px] rounded-3xl bg-card p-5">
                    <div className="flex items-center gap-4">
                        {worst && <CardStack cards={worst.made.length ? worst.made : worst.turn.other} />}
                        <div className="min-w-0 flex-1">
                            <h3 className="text-xl font-semibold leading-tight tracking-[-0.01em]">{title}</h3>
                            <p className="mt-1.5 leading-snug text-card-foreground/85">{text}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => onReviewingChange(true)}
                        className="press h-[54px] rounded-[14px] bg-low text-[17px] font-semibold text-background"
                    >
                        {button}
                    </button>
                </section>

                {feedback}
            </main>

            <div className="sticky bottom-0 mx-auto w-full max-w-[520px] bg-background pt-4">{action}</div>

            <ReviewDialog
                open={isReviewing}
                onOpenChange={onReviewingChange}
                source={source}
                findGameId={async () => check.gameId ?? findGameId()}
                sequence={worst?.turn.sequence}
            />
        </>
    );
};

export default GameOver;
