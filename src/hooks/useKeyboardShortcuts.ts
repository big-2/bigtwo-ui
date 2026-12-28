import { useEffect, useRef } from "react";

interface UseKeyboardShortcutsOptions {
    onRankKey: (rank: string) => void;
    onArrowKey: (direction: "left" | "right", heldRank: string | null) => void;
    onUpArrow: () => void;
    onDownArrow: () => void;
    onSpacebar: () => void;
    onEnter: () => void;
    onBackspace: () => void;
    onPass: () => void;
    onEscape: () => void;
    isCurrentTurn: boolean; // Only allow actions during player's turn
    gameWon: boolean; // Disable when game is won
    canPass: boolean; // Can pass (requires lastPlayedCards.length > 0)
}

// Arrow key repeat timing constants
const ARROW_KEY_REPEAT_INTERVAL = 100; // Repeat every 100ms
const ARROW_KEY_INITIAL_DELAY = 300; // Initial delay of 300ms before repeating

// Map keyboard keys to card ranks
const KEY_TO_RANK: Record<string, string> = {
    "2": "2",
    "3": "3",
    "4": "4",
    "5": "5",
    "6": "6",
    "7": "7",
    "8": "8",
    "9": "9",
    "t": "T", // T for 10
    "j": "J",
    "q": "Q",
    "k": "K",
    "a": "A",
};

export function useKeyboardShortcuts(options: UseKeyboardShortcutsOptions) {
    const { gameWon } = options;

    const optionsRef = useRef(options);

    // Keep refs in sync with latest options
    useEffect(() => {
        optionsRef.current = options;
    }, [options]);

    useEffect(() => {
        if (gameWon) {
            return;
        }

        let heldRank: string | null = null;
        let heldArrow: "left" | "right" | null = null;
        let delay: number | undefined;
        let repeat: number | undefined;

        const stopArrow = () => {
            heldArrow = null;
            window.clearTimeout(delay);
            window.clearInterval(repeat);
        };

        const resetHeldKeys = () => {
            heldRank = null;
            stopArrow();
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            const {
                onRankKey: latestOnRankKey,
                onUpArrow: latestOnUpArrow,
                onDownArrow: latestOnDownArrow,
                onSpacebar: latestOnSpacebar,
                onEnter: latestOnEnter,
                onBackspace: latestOnBackspace,
                onPass: latestOnPass,
                onEscape: latestOnEscape,
                isCurrentTurn: latestIsCurrentTurn,
                canPass: latestCanPass,
            } = optionsRef.current;

            // Leave typing, open dialogs and browser shortcuts alone
            if (
                e.target instanceof HTMLInputElement ||
                e.target instanceof HTMLTextAreaElement ||
                (e.target instanceof Element && e.target.closest("[role=dialog]")) ||
                e.metaKey ||
                e.ctrlKey ||
                e.altKey
            ) {
                return;
            }

            const key = e.key.toLowerCase();

            // Enter and Space belong to a focused button
            if ((key === "enter" || key === " ") && e.target instanceof HTMLButtonElement) {
                return;
            }

            // Handle rank keys (card selection)
            if (KEY_TO_RANK[key]) {
                e.preventDefault();
                const rank = KEY_TO_RANK[key];

                // If not already holding this key, it's a new press
                if (heldRank !== rank) {
                    heldRank = rank;
                    latestOnRankKey(rank);
                }
            }

            // Handle left/right arrow keys (navigation)
            if (key === "arrowleft" || key === "arrowright") {
                e.preventDefault();
                const direction = key === "arrowleft" ? "left" : "right";

                if (heldArrow !== direction) {
                    stopArrow();
                    heldArrow = direction;
                    // Each step needs the cursor and selection from the latest render.
                    const move = () => optionsRef.current.onArrowKey(direction, heldRank);
                    move();
                    delay = window.setTimeout(() => {
                        repeat = window.setInterval(move, ARROW_KEY_REPEAT_INTERVAL);
                    }, ARROW_KEY_INITIAL_DELAY);
                }
            }

            // Handle up arrow (select focused card)
            if (key === "arrowup") {
                e.preventDefault();
                latestOnUpArrow();
            }

            // Handle down arrow (deselect focused card)
            if (key === "arrowdown") {
                e.preventDefault();
                latestOnDownArrow();
            }

            // Handle Spacebar (select/deselect focused card)
            if (key === " ") {
                e.preventDefault();
                latestOnSpacebar();
            }

            // Handle Enter (play cards)
            if (key === "enter" && latestIsCurrentTurn) {
                e.preventDefault();
                latestOnEnter();
            }

            // Handle Backspace (clear selection)
            if (key === "backspace") {
                e.preventDefault();
                latestOnBackspace();
            }

            // Handle P key (pass)
            if (key === "p" && latestIsCurrentTurn && latestCanPass) {
                e.preventDefault();
                latestOnPass();
            }

            // Handle Escape (clear focus)
            if (key === "escape") {
                e.preventDefault();
                latestOnEscape();
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            const key = e.key.toLowerCase();

            if (KEY_TO_RANK[key] === heldRank) {
                heldRank = null;
            }
            if (heldArrow && key === `arrow${heldArrow}`) {
                stopArrow();
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        window.addEventListener("keyup", handleKeyUp);
        window.addEventListener("blur", resetHeldKeys);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("keyup", handleKeyUp);
            window.removeEventListener("blur", resetHeldKeys);
            resetHeldKeys();
        };
    }, [gameWon]);
}
