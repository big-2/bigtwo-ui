import { cn } from "../lib/utils";
import type { TableSizes } from "../utils/tableSizes";
import Seal from "./Seal";

const LOW_CARD_COUNT = 4;

export interface TableSeat {
    uuid: string;
    name: string;
    avatar?: string;
    isBot: boolean;
    /** Null before the deal. */
    count: number | null;
    hasTurn?: boolean;
    hasPassed?: boolean;
    hasWon?: boolean;
}

const Opponent = ({ uuid, name, avatar, isBot, count, hasTurn, hasPassed, hasWon, size }: TableSeat & { size: number }) => (
    <div
        role="group"
        aria-label={
            count === null
                ? undefined
                : hasWon
                ? `${name}, won`
                : `${name}, ${hasPassed ? "passed, " : ""}${count} ${count === 1 ? "card" : "cards"} left`
        }
        className="flex min-w-0 flex-col items-center"
    >
        <div
            data-seat={uuid}
            className={cn("relative border-[3px] p-1 transition-colors", hasTurn ? "border-low" : "border-transparent")}
            style={{ borderRadius: size * 0.26 + 3 }}
        >
            <Seal
                playerUuid={uuid}
                avatar={avatar}
                isBot={isBot}
                size={size}
                className={cn("transition-opacity", hasPassed && "opacity-40")}
            />
            <span
                className={cn(
                    "figures absolute -bottom-0.5 -right-3 min-w-[30px] rounded-[9px] px-1.5 text-center text-xl font-semibold leading-7 shadow-[0_0_0_3px_hsl(var(--background))]",
                    count === null && "invisible",
                    hasWon || (count !== null && count < LOW_CARD_COUNT) ? "bg-low text-background" : "bg-primary text-primary-foreground"
                )}
            >
                {hasWon ? "Won" : count}
            </span>
        </div>
        <div
            className={cn(
                "mt-1 max-w-full truncate px-1 text-sm leading-[18px]",
                hasPassed ? "text-muted-foreground" : "text-foreground"
            )}
        >
            {name}
        </div>
        <div className="h-[18px] text-sm leading-[18px] text-muted-foreground">{hasPassed && "Passed"}</div>
    </div>
);

interface TableSeatsProps {
    seats: TableSeat[];
    sizes: TableSizes;
    viewportHeight: number;
}

/** The other players, along the top of the table. */
const TableSeats = ({ seats, sizes, viewportHeight }: TableSeatsProps) => {
    // On phones the players sit in an arc: the one opposite goes up beside the header buttons.
    const isArc = !sizes.isWide && viewportHeight >= 610;
    return (
        <div
            className={cn(
                "grid flex-shrink-0 auto-cols-fr grid-flow-col",
                // On wide screens the players share the top edge with the header buttons.
                sizes.isWide && "mx-auto w-[min(640px,70%)] -mt-9",
                isArc && "-mx-2 -mt-11"
            )}
        >
            {seats.map((seat, index) => (
                // Keyed by place, so that the seats shown before the deal stay as they are
                <div key={index} className={cn("min-w-0", isArc && index !== 1 && "mt-12")}>
                    <Opponent {...seat} size={sizes.seal} />
                </div>
            ))}
        </div>
    );
};

export default TableSeats;
