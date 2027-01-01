import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useSessionContext } from "../contexts/SessionContext";
import { getCurrentRoom, getRoomStats, joinRoom, type RoomResponse } from "../services/api";
import type { RoomStats } from "../types.stats";
import GameRoom, { type RoomLocationState } from "./GameRoom";
import Waiting from "./Waiting";

/** What the server said on joining. */
export interface RoomEntry {
    details: RoomResponse;
    stats: RoomStats | null;
    /** We left a game here, which the room's socket is about to send. */
    hasGame: boolean;
}

const RoomContainer = () => {
    const { roomId } = useParams<{ roomId: string }>();
    const { username, userUuid, isLoading } = useSessionContext();
    const navigate = useNavigate();
    const location = useLocation();
    // The room forgets this state once it has used it.
    const [{ isNew = false, fillWithBots }] = useState(() => (location.state ?? {}) as RoomLocationState);
    const [entry, setEntry] = useState<RoomEntry | null>(null);
    const [hasFailed, setHasFailed] = useState(false);

    useEffect(() => {
        if (!roomId || isLoading) return;
        let isCancelled = false;
        const enter = async () => {
            // Everything that decides what the room looks like, so that it is shown once and complete
            const [details, stats, current] = await Promise.all([
                joinRoom(roomId),
                isNew ? null : getRoomStats(roomId).catch(() => null),
                isNew ? null : getCurrentRoom(),
            ]);
            if (isCancelled) return;
            if (details) {
                setEntry({ details, stats, hasGame: current?.room.id === roomId && current.has_active_game });
            } else {
                setHasFailed(true);
            }
        };
        void enter();
        return () => {
            isCancelled = true;
        };
    }, [roomId, userUuid, isLoading, isNew]);

    if (hasFailed) {
        return (
            <div className="mx-auto flex max-w-sm flex-col gap-3 px-6 pt-[calc(var(--safe-top)+1.5rem)] text-center">
                <h1 className="text-2xl font-medium">Could not join {roomId}</h1>
                <p className="text-muted-foreground">It may be full or closed.</p>
                <button
                    type="button"
                    onClick={() => navigate("/")}
                    className="press h-14 rounded-xl bg-primary text-[17px] font-medium text-primary-foreground"
                >
                    See open rooms
                </button>
            </div>
        );
    }

    if (!roomId || isLoading) {
        return <Waiting onBack={() => navigate("/")} />;
    }

    return (
        <GameRoom
            key={roomId}
            roomId={roomId}
            username={username}
            userUuid={userUuid}
            entry={entry}
            isNew={isNew}
            fillWithBots={fillWithBots}
        />
    );
};

export default RoomContainer;
