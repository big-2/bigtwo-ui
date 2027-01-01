import { ArrowLeft } from "lucide-react";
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
const RoomHeader = ({ backLabel, onBack, connectionState, notice }: RoomHeaderProps) => (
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
        <p role="status" className="min-w-0 flex-1 text-center text-sm leading-tight text-low">
            {CONNECTION_MESSAGES[connectionState] ?? notice}
        </p>
        <SettingsButton />
    </header>
);

export default RoomHeader;
