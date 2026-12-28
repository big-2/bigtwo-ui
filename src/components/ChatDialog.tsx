import { useEffect, useRef, useState } from "react";
import { cn } from "../lib/utils";
import { Dialog, DialogContent } from "./ui/dialog";

export interface DisplayMessage {
    /** Null for messages from the room itself. */
    sender: string | null;
    content: string;
    isCurrentUser: boolean;
}

interface ChatDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    messages: DisplayMessage[];
    onSend: (message: string) => void;
}

const Messages = ({ messages }: { messages: DisplayMessage[] }) => {
    const end = useRef<HTMLDivElement>(null);

    useEffect(() => {
        end.current?.scrollIntoView({ block: "end" });
    }, [messages]);

    return (
        <div aria-live="polite" className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain py-2">
            {messages.length === 0 && <p className="text-muted-foreground">No messages yet.</p>}
            {messages.map((message, index) => (
                <p key={index} className={cn("break-words", !message.sender && "text-sm text-muted-foreground")}>
                    {message.sender && (
                        <span className="mr-2 text-sm text-muted-foreground">
                            {message.isCurrentUser ? "You" : message.sender}
                        </span>
                    )}
                    {message.content}
                </p>
            ))}
            <div ref={end} />
        </div>
    );
};

const ChatDialog = ({ open, onOpenChange, messages, onSend }: ChatDialogProps) => {
    const [draft, setDraft] = useState("");

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (draft.trim()) {
            onSend(draft.trim());
            setDraft("");
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                title="Chat"
                className="inset-x-0 bottom-0 h-[70dvh] rounded-b-none data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-auto sm:w-[380px] sm:rounded-none sm:data-[state=closed]:slide-out-to-right sm:data-[state=open]:slide-in-from-right"
            >
                <Messages messages={messages} />
                <form onSubmit={handleSubmit} className="flex flex-shrink-0 gap-2 pt-2">
                    {/* 16px text: iOS zooms the page in on anything smaller */}
                    <input
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        placeholder="Message"
                        aria-label="Message"
                        autoComplete="off"
                        className="h-12 min-w-0 flex-1 rounded-xl border border-input bg-background px-4 text-base placeholder:text-muted-foreground"
                    />
                    <button
                        type="submit"
                        disabled={!draft.trim()}
                        className="press h-12 rounded-xl bg-primary px-5 font-medium text-primary-foreground disabled:opacity-50"
                    >
                        Send
                    </button>
                </form>
            </DialogContent>
        </Dialog>
    );
};

export default ChatDialog;
