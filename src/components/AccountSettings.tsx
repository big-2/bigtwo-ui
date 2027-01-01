import { isAxiosError } from "axios";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useSessionContext } from "../contexts/SessionContext";
import { useOnline } from "../hooks/useOnline";
import { cn } from "../lib/utils";
import { deleteMyData, linkDevice } from "../services/account";
import { createLinkCode } from "../services/api";
import { CENTERED_DIALOG, Dialog, DialogContent } from "./ui/dialog";

type Panel = "show" | "enter" | "delete";

const BUTTON = "press min-h-11 rounded-xl px-4 text-base font-medium disabled:opacity-40";
const PRIMARY = cn(BUTTON, "bg-primary text-primary-foreground");

/** The server's own words where it gave some. */
const failureText = (error: unknown) =>
    (isAxiosError<{ error?: string }>(error) && error.response?.data?.error) || "That didn’t work. Try again.";

/** Runs a request, keeping its button off while it is out and saying why it failed. */
const useAction = () => {
    const [isBusy, setIsBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const run = async (action: () => Promise<void>) => {
        setIsBusy(true);
        setError(null);
        try {
            await action();
        } catch (failure) {
            console.error(failure);
            setError(failureText(failure));
        } finally {
            setIsBusy(false);
        }
    };
    return { isBusy, error, run };
};

const Failure = ({ error }: { error: string | null }) =>
    error && (
        <p role="alert" className="text-destructive">
            {error}
        </p>
    );

const ShowCode = () => {
    const { isBusy, error, run } = useAction();
    const [made, setMade] = useState<{ code: string; until: string } | null>(null);
    const make = () =>
        run(async () => {
            const { code, expires_in } = await createLinkCode();
            const until = new Date(Date.now() + expires_in * 1000);
            setMade({ code, until: until.toLocaleTimeString(undefined, { timeStyle: "short" }) });
        });
    return (
        <>
            <p>
                On your other device, open Settings, choose Enter a code and type this. Keep it to yourself: whoever uses
                it can play as you.
            </p>
            {made && (
                <div role="status" className="text-center">
                    <p className="figures select-all text-[32px] font-bold tracking-wider">{made.code}</p>
                    <p className="text-muted-foreground">Works once, until {made.until}.</p>
                </div>
            )}
            <Failure error={error} />
            <button type="button" disabled={isBusy} onClick={make} className={PRIMARY}>
                {made ? "Get a new code" : "Get a code"}
            </button>
        </>
    );
};

const EnterCode = () => {
    const { isBusy, error, run } = useAction();
    const [code, setCode] = useState("");
    return (
        <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
                event.preventDefault();
                void run(() => linkDevice(code));
            }}
        >
            <p>This device’s games are added to that player, and its name is replaced.</p>
            <label className="flex flex-col gap-1">
                Code
                <input
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    autoCapitalize="characters"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={12}
                    placeholder="ABCD-EFGH"
                    className="figures h-12 rounded-xl border bg-background px-3 text-xl uppercase"
                />
            </label>
            <Failure error={error} />
            <button type="submit" disabled={isBusy || !code.trim()} className={PRIMARY}>
                Link this device
            </button>
        </form>
    );
};

const DeleteData = ({ onCancel }: { onCancel: () => void }) => {
    const { isBusy, error, run } = useAction();
    return (
        <>
            <p>
                This deletes your name, seal, stats and games, here and on our server. Linked devices lose this player
                too. Games you played with other people stay in their history without your name.
            </p>
            <p className="font-medium">This cannot be undone.</p>
            <Failure error={error} />
            <button
                type="button"
                disabled={isBusy}
                onClick={() => void run(deleteMyData)}
                className={cn(BUTTON, "bg-destructive text-destructive-foreground")}
            >
                Delete my data
            </button>
            <button type="button" onClick={onCancel} className={cn(BUTTON, "bg-background")}>
                Cancel
            </button>
        </>
    );
};

const TITLES: Record<Panel, string> = {
    show: "Use on another device",
    enter: "Enter a code",
    delete: "Delete my data",
};

/** The settings that change who this device is. All of them need the server. */
const AccountSettings = ({ onLeave }: { onLeave: () => void }) => {
    const isOnline = useOnline();
    const [panel, setPanel] = useState<Panel | null>(null);
    const { isLoading, userUuid } = useSessionContext();
    const canUse = isOnline && !!userUuid;

    return (
        <div className="flex flex-shrink-0 flex-col gap-1 border-t pt-2">
            {(["show", "enter", "delete"] as const).map((name) => (
                <button
                    key={name}
                    type="button"
                    disabled={!canUse}
                    onClick={() => setPanel(name)}
                    className={cn(
                        "press min-h-11 text-left disabled:opacity-40",
                        name === "delete" && "text-destructive"
                    )}
                >
                    {TITLES[name]}
                </button>
            ))}
            {!canUse && !isLoading && <p className="text-sm text-muted-foreground">These need a connection.</p>}
            <Link to="/privacy" onClick={onLeave} className="press flex min-h-11 items-center">
                Privacy
            </Link>
            <Dialog open={panel !== null} onOpenChange={(open) => !open && setPanel(null)}>
                {panel && (
                    <DialogContent
                        title={TITLES[panel]}
                        className={cn(CENTERED_DIALOG, "max-h-[calc(100dvh-32px)] gap-3 overflow-y-auto")}
                    >
                        {panel === "show" && <ShowCode />}
                        {panel === "enter" && <EnterCode />}
                        {panel === "delete" && <DeleteData onCancel={() => setPanel(null)} />}
                    </DialogContent>
                )}
            </Dialog>
        </div>
    );
};

export default AccountSettings;
