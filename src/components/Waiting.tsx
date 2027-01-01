import { useSettings } from "../contexts/SettingsContext";
import { useViewport } from "../hooks/useViewport";
import { ConnectionState } from "../services/websocket-reconnect";
import { getTableSizes } from "../utils/tableSizes";
import RoomHeader from "./RoomHeader";
import TableSeats from "./TableSeats";

const BOTS = ["bot-1", "bot-2", "bot-3"];

interface WaitingProps {
    /** Bots are about to be dealt in, so their seats can be shown already. */
    isTable?: boolean;
    onBack: () => void;
}

/** A room before it is known what to show in it. Whatever comes next keeps what is here in place. */
const Waiting = ({ isTable, onBack }: WaitingProps) => {
    const { settings } = useSettings();
    const viewport = useViewport();
    const sizes = getTableSizes(viewport.width, viewport.height, settings.layout);
    return (
        <div className="flex min-h-dvh w-full flex-col" aria-busy="true">
            <div className={isTable && sizes.isWide ? "mx-auto w-full max-w-[1196px]" : undefined}>
                <RoomHeader
                    backLabel="Leave room"
                    onBack={onBack}
                    connectionState={ConnectionState.CONNECTED}
                    notice={null}
                />
            </div>
            {isTable && (
                <div className={sizes.isWide ? "mx-auto w-full max-w-[1196px] px-6" : "mx-auto w-full max-w-[480px] px-4"}>
                    <TableSeats
                        seats={BOTS.map((uuid) => ({ uuid, name: "\u00a0", isBot: true, count: null }))}
                        sizes={sizes}
                        viewportHeight={viewport.height}
                    />
                </div>
            )}
            <p role="status" className="late m-auto px-6 pb-[20dvh] text-muted-foreground">
                {isTable ? "Setting the table" : "Opening the room"}
            </p>
        </div>
    );
};

export default Waiting;
