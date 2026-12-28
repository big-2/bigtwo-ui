import { RefObject, useCallback, useLayoutEffect, useMemo, useRef } from "react";

interface Box {
    x: number;
    y: number;
    width: number;
}

const EASE_OUT = "cubic-bezier(.2,.8,.2,1)";
const PLAY_MS = 240;
const SWEEP_MS = 180;
const DEAL_MS = 260;

const boxOf = (element: Element): Box => {
    const rect = element.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width };
};

/** Moves an element from `from` to where it now is. */
const animateFrom = (element: HTMLElement, from: Box, options: KeyframeAnimationOptions) => {
    const to = boxOf(element);
    // Measured size includes any scale on a parent, and the transform runs inside it.
    const parentScale = to.width / element.offsetWidth || 1;
    const x = (from.x - to.x) / parentScale;
    const y = (from.y - to.y) / parentScale;
    element.animate(
        [{ transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` }, { transform: "none" }],
        { easing: EASE_OUT, fill: "backwards", ...options }
    );
};

/**
 * Animations for the game table.
 *
 * Elements are found through data attributes: `data-hand-card`, `data-table-card`,
 * `data-previous-card` and `data-seat`. Call a `before…` function just before the
 * state update; the animation starts when React commits it.
 */
export const useTableMotion = (root: RefObject<HTMLElement>, rate: number) => {
    const rateRef = useRef(rate);
    rateRef.current = rate;
    const pending = useRef<{ origins: Box[]; oldTable: Box[] } | "deal" | null>(null);

    const isStill = useCallback(
        () => rateRef.current === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        []
    );

    const find = useCallback(
        (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? []),
        [root]
    );

    /** Cards fly from the player's own hand, or from an opponent's seal. */
    const beforePlay = useCallback(
        (player: string, cards: string[]) => {
            const inHand = cards.flatMap((card) => find(`[data-hand-card="${card}"]`));
            const origins = inHand.length > 0 ? inHand : find(`[data-seat="${player}"]`);
            pending.current = { origins: origins.map(boxOf), oldTable: find("[data-table-card]").map(boxOf) };
        },
        [find]
    );

    const beforeDeal = useCallback(() => {
        pending.current = "deal";
    }, []);

    /** Lifts the finished trick off the table. Resolves when it is time to remove the cards. */
    const sweepTable = useCallback(async () => {
        const cards = find("[data-table-card], [data-previous-card]");
        if (isStill() || document.hidden || cards.length === 0) {
            return;
        }
        const animations = cards.map((card) =>
            card.animate([{}, { opacity: 0, transform: "translateY(-24px)" }], {
                duration: SWEEP_MS * rateRef.current,
                easing: "ease-in",
                fill: "forwards",
            })
        );
        await Promise.allSettled(animations.map((animation) => animation.finished));
    }, [find, isStill]);

    useLayoutEffect(() => {
        const motion = pending.current;
        pending.current = null;
        if (!motion || isStill()) {
            return;
        }
        const speed = rateRef.current;

        if (motion === "deal") {
            find("[data-hand-card]").forEach((card) => {
                card.animate([{ opacity: 0, translate: "0 36px" }, { opacity: 1, translate: "0 0" }], {
                    duration: DEAL_MS * speed,
                    delay: Number(card.style.zIndex) * 24 * speed,
                    easing: EASE_OUT,
                    fill: "backwards",
                });
            });
            return;
        }

        find("[data-table-card]").forEach((card, index) => {
            const origin = motion.origins[index] ?? motion.origins[0];
            if (origin) {
                animateFrom(card, origin, { duration: PLAY_MS * speed, delay: index * 18 * speed });
            }
        });
        find("[data-previous-card]").forEach((card, index) => {
            const origin = motion.oldTable[index];
            if (origin) {
                animateFrom(card, origin, { duration: PLAY_MS * speed });
            }
        });
    });

    return useMemo(() => ({ beforePlay, beforeDeal, sweepTable }), [beforePlay, beforeDeal, sweepTable]);
};

export type TableMotion = ReturnType<typeof useTableMotion>;
