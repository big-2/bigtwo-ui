import type { ReviewSource } from "../components/GameReview";
import type { GameRecord } from "./engine/record";
import { reviewGame, reviewTurn } from "./engineClient";

/** Cards the person had left after the recorded moves. */
export const cardsLeft = ({ hands, moves }: GameRecord) => {
    const opener = hands.findIndex((hand) => hand.includes(0));
    return moves.reduce((left, move, i) => ((opener + i) % 4 === 0 ? left - move.length : left), 13);
};

/** Reviews a game kept on this device, without the server. */
export const reviewSource = (record: GameRecord): ReviewSource => ({
    getGameReview: () => reviewGame(record),
    getTurnReview: (_, sequence) => reviewTurn(record, sequence),
});
