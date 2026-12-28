import { cn } from "../lib/utils";
import { resolveSealId } from "../data/seals";

interface SealProps {
    playerUuid: string;
    avatar?: string | null;
    isBot?: boolean;
    size: number;
    className?: string;
}

/** A player's avatar. Decorative: always shown next to the player's name. */
const Seal = ({ playerUuid, avatar, isBot, size, className }: SealProps) => (
    <img
        src={`/seals/${resolveSealId(playerUuid, avatar, isBot)}.svg`}
        alt=""
        width={size}
        height={size}
        draggable={false}
        className={cn("block flex-shrink-0", className)}
    />
);

export default Seal;
