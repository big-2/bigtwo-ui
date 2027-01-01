import { ArrowLeft } from "lucide-react";
import { cn } from "../lib/utils";
import { ConnectionState } from "../services/websocket-reconnect";
import SettingsButton from "./SettingsButton";

const CONNECTION_MESSAGES: Partial<Record<ConnectionState, string>> = {
    [ConnectionState.RECONNECTING]: "Connection lost. Reconnecting…",
    [ConnectionState.FAILED]: "Could not reconnect. Refresh the page.",
};

interface RoomHeaderProps {
    backLabel: string;
    onBack: () => void;
    connectionState: ConnectionState;
    /** Something the player should know, such as an error from the server. */
    notice: string | null;
}

/** Top bar shared by the room and the game. */
const RoomHeader = ({ backLabel, onBack, connectionState, notice }: RoomHeaderProps) => {
    const message = CONNECTION_MESSAGES[connectionState] ?? notice;
    return (
        <header className="relative z-10 mt-[var(--safe-top)] flex h-[52px] flex-shrink-0 items-center gap-2 px-1 sm:px-3">
            <button
                type="button"
                aria-label={backLabel}
                title={backLabel}
                onClick={onBack}
                className="press grid h-11 w-11 flex-shrink-0 place-items-center rounded-full"
            >
                <ArrowLeft className="h-[22px] w-[22px]" />
            </button>
            {/* Over the page rather than in it, so that a message moves nothing */}
            <div role="status" className="flex min-w-0 flex-1 justify-center">
                {message && (
                    <p
                        key={message}
                        className={cn(
                            "rounded-2xl bg-primary px-4 py-2 text-center text-sm font-medium leading-tight text-primary-foreground shadow-lg",
                            // Most reconnects are over before anyone needs to know
                            connectionState === ConnectionState.RECONNECTING && "late"
                        )}
                    >
                        {message}
                    </p>
                )}
            </div>
            <SettingsButton />
        </header>
    );
};

export default RoomHeader;
