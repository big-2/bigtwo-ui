export const SEATS = 4;

/** A bot that was asked for and is not in the room's list of players yet. */
export interface PendingBot<Level = string> {
    seat: number;
    level: Level;
    /** Known once the server has made the bot. */
    uuid?: string;
    name?: string;
}

/**
 * Who sits where. Everyone keeps their place, a new bot takes the seat it was added to, and other new
 * players take the first seat that is not waiting for a bot.
 */
export const arrangeSeats = (
    seats: (string | null)[],
    players: string[],
    bots: Set<string>,
    pending: PendingBot[]
): (string | null)[] => {
    const next = Array.from({ length: SEATS }, (_, i) => {
        const player = seats[i];
        return player && players.includes(player) ? player : null;
    });
    for (const player of players) {
        if (next.includes(player)) continue;
        const asked =
            pending.find(({ uuid }) => uuid === player) ??
            (bots.has(player) ? pending.find(({ uuid, seat }) => !uuid && !next[seat]) : undefined);
        const isFree = (seat: number) => next[seat] === null;
        const free = [0, 1, 2, 3].filter(isFree);
        const seat =
            asked && isFree(asked.seat)
                ? asked.seat
                : (free.find((i) => !pending.some((bot) => bot.seat === i)) ?? free[0]);
        if (seat !== undefined) next[seat] = player;
    }
    return next;
};

const keyOf = (roomId: string) => `bigtwo.seats.${roomId}`;

/** Kept for this tab, so that leaving the game and coming back changes nobody's seat. */
export const loadSeats = (roomId: string): (string | null)[] => {
    try {
        const seats = JSON.parse(sessionStorage.getItem(keyOf(roomId)) ?? "[]");
        return Array.isArray(seats) ? seats : [];
    } catch {
        return [];
    }
};

export const saveSeats = (roomId: string, seats: (string | null)[]) => {
    try {
        sessionStorage.setItem(keyOf(roomId), JSON.stringify(seats));
    } catch {
        // Blocked storage: the seats last until the room is left.
    }
};
