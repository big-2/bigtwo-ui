import { useState } from "react";
import { ArrowLeft, MessageCircle, SlidersHorizontal } from "lucide-react";
import { ConnectionState } from "../services/websocket-reconnect";
import SettingsDialog from "./SettingsDialog";

const CONNECTION_MESSAGES: Partial<Record<ConnectionState, string>> = {
    [ConnectionState.RECONNECTING]: "Connection lost. Reconnecting…",
    [ConnectionState.FAILED]: "Could not reconnect. Refresh the page.",
};

const BUTTON = "press relative grid h-11 w-11 flex-shrink-0 place-items-center rounded-full";

interface RoomHeaderProps {
    backLabel: string;
    onBack: () => void;
    unreadCount: number;
    onOpenChat: () => void;
    connectionState: ConnectionState;
    /** Something the player should know, such as an error from the server. */
    notice: string | null;
}

/** Top bar shared by the room and the game. */
const RoomHeader = ({ backLabel, onBack, unreadCount, onOpenChat, connectionState, notice }: RoomHeaderProps) => {
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);

    return (
        <header className="relative z-10 flex h-[52px] flex-shrink-0 items-center gap-2 px-1 sm:px-3">
            <button type="button" aria-label={backLabel} title={backLabel} onClick={onBack} className={BUTTON}>
                <ArrowLeft className="h-[22px] w-[22px]" />
            </button>
            <p role="status" className="min-w-0 flex-1 text-center text-sm leading-tight text-low">
                {CONNECTION_MESSAGES[connectionState] ?? notice}
            </p>
            <button
                type="button"
                aria-label={unreadCount > 0 ? `Open chat, ${unreadCount} unread` : "Open chat"}
                title="Chat"
                onClick={onOpenChat}
                className={BUTTON}
            >
                <MessageCircle className="h-[22px] w-[22px]" />
                {unreadCount > 0 && (
                    <span className="figures absolute right-0.5 top-0.5 min-w-[18px] rounded-full bg-low px-1 text-center text-xs font-bold leading-[18px] text-background">
                        {unreadCount}
                    </span>
                )}
            </button>
            <button
                type="button"
                aria-label="Settings"
                title="Settings"
                onClick={() => setIsSettingsOpen(true)}
                className={BUTTON}
            >
                <SlidersHorizontal className="h-[22px] w-[22px]" />
            </button>
            <SettingsDialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen} />
        </header>
    );
};

export default RoomHeader;
