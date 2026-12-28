const SUIT_PATHS: Record<string, string> = {
    H: "M12 21C5 15.5 2.5 12 2.5 8.3 2.5 5.3 4.7 3.2 7.3 3.2c2 0 3.7 1.1 4.7 3 1-1.9 2.7-3 4.7-3 2.6 0 4.8 2.1 4.8 5.1C21.5 12 19 15.5 12 21z",
    D: "M12 1.8c2.2 4 4.9 7.2 8 10.2-3.1 3-5.8 6.2-8 10.2C9.8 18.2 7.1 15 4 12c3.1-3 5.8-6.2 8-10.2z",
    S: "M12 2c1.5 3.6 9 7.3 9 12.2 0 2.6-1.9 4.4-4.2 4.4-1.5 0-2.8-.7-3.6-1.9.2 2.2 1 3.9 2.5 5.3H8.3c1.5-1.4 2.3-3.1 2.5-5.3-.8 1.2-2.1 1.9-3.6 1.9C4.9 18.6 3 16.8 3 14.2 3 9.3 10.5 5.6 12 2z",
    C: "M12 2a4.6 4.6 0 0 1 4 6.9 4.7 4.7 0 1 1-2.8 8c.2 2 .9 3.7 2.3 5.1h-7c1.4-1.4 2.1-3.1 2.3-5.1a4.7 4.7 0 1 1-2.8-8A4.6 4.6 0 0 1 12 2z",
};

const isRed = (card: string) => card[1] === "H" || card[1] === "D";
export const cardColour = (card: string) => (isRed(card) ? "#e03a2f" : "#17171b");

export const SuitIcon = ({ card, size }: { card: string; size: number }) => (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="block">
        <path d={SUIT_PATHS[card[1]]} />
    </svg>
);

export const rankLabel = (card: string) => (card[0] === "T" ? "10" : card[0]);

interface CardFaceProps {
    card: string;
    rankSize: number;
    suitSize: number;
    padding: number;
    /** Draws a large suit in the bottom right corner. Used on the table, where cards do not overlap. */
    pipSize?: number;
}

/** The printed side of a card. The parent sets the card's size, shape and background. */
const CardFace = ({ card, rankSize, suitSize, padding, pipSize }: CardFaceProps) => (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 block" style={{ color: cardColour(card) }}>
        <span
            className="figures absolute block font-medium"
            style={{
                left: padding,
                top: padding,
                fontSize: rankSize,
                lineHeight: 0.95,
                letterSpacing: card[0] === "T" ? "-0.06em" : "-0.02em",
            }}
        >
            {rankLabel(card)}
        </span>
        <span className="absolute block" style={{ left: padding, top: padding + rankSize * 1.1 }}>
            <SuitIcon card={card} size={suitSize} />
        </span>
        {pipSize && (
            <span className="absolute block" style={{ right: padding, bottom: padding }}>
                <SuitIcon card={card} size={pipSize} />
            </span>
        )}
    </span>
);

export default CardFace;
