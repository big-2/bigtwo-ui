import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { HandLayout } from "../contexts/SettingsContext";
import { clsx } from "clsx";
import { cardName, sortByRank } from "../utils/bigTwoHands";
import { HandSizes } from "../utils/tableSizes";
import CardFace from "./CardFace";

interface HandProps {
    cards: string[];
    selected: string[];
    /** Card under the keyboard cursor. */
    focused: string | null;
    onCardFocus: (card: string) => void;
    layout: HandLayout;
    sizes: HandSizes;
    speedRate: number;
    onSelect: (cards: string[]) => void;
    onReorder: (cards: string[]) => void;
    onFlick: () => void;
    /** Phones: centres the rows. */
    isCentered: boolean;
}

const MOVE_THRESHOLD = 8;
const FLICK_DISTANCE = 44;
/** A finger often slips this far during a tap. */
const TAP_SLIP = 20;

interface Gesture {
    pointerId: number;
    card: string;
    startX: number;
    startY: number;
    kind: "tap" | "slide" | "drag" | "flick";
    /** Slide: whether the cards passed over are being picked or dropped. */
    isPicking: boolean;
    lastIndex: number;
    hasMovedCards: boolean;
    grabX: number;
    grabY: number;
}

/**
 * The player's own cards.
 *
 * Tap to pick in both layouts. In "rows", drag a card to move it. In "fan",
 * slide across cards to pick them and flick up to play.
 */
const Hand = ({ cards, selected, focused, onCardFocus, layout, sizes, speedRate, onSelect, onReorder, onFlick, isCentered }: HandProps) => {
    const container = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);
    const gesture = useRef<Gesture | null>(null);
    const [dragged, setDragged] = useState<{ card: string; x: number; y: number } | null>(null);

    useLayoutEffect(() => {
        const element = container.current!;
        const measure = () => setWidth(element.clientWidth);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    const isFan = layout === "fan";
    const canSplit = sizes.rowGap !== null;
    const isSplit = canSplit && cards.length > 7;
    const perRow = isSplit ? Math.ceil(cards.length / 2) : cards.length;
    const step = Math.min(sizes.maxStep, (width - sizes.width) / Math.max(1, perRow - 1));
    const rowHeight = sizes.height + (sizes.rowGap ?? 0);
    // A hand down to one row keeps the space of two, and stays next to the buttons below it.
    const height = sizes.lift + sizes.height + (canSplit ? rowHeight : 0);
    const top = sizes.lift + (canSplit && !isSplit ? rowHeight : 0);

    const countIn = (row: number) => (row ? cards.length - perRow : perRow);
    const startOf = (row: number) => (isCentered ? (width - sizes.width - (countIn(row) - 1) * step) / 2 : 0);

    const slotOf = (index: number) => {
        const row = isSplit && index >= perRow ? 1 : 0;
        return { x: startOf(row) + (row ? index - perRow : index) * step, y: top + row * rowHeight };
    };

    const indexAt = (x: number, y: number) => {
        const row = isSplit && y > top + sizes.height + (sizes.rowGap ?? 0) / 2 ? 1 : 0;
        const column = Math.min(countIn(row) - 1, Math.max(0, Math.floor((x - startOf(row)) / step)));
        return row * perRow + column;
    };

    const toggle = (card: string) =>
        onSelect(selected.includes(card) ? selected.filter((other) => other !== card) : [...selected, card]);

    const pointIn = (event: React.PointerEvent) => {
        const rect = container.current!.getBoundingClientRect();
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };

    const handlePointerDown = (event: React.PointerEvent) => {
        const card = (event.target as HTMLElement).closest<HTMLElement>("[data-hand-card]")?.dataset.handCard;
        // Another finger is ignored. A new first finger means the end of the last touch never arrived.
        if (!card || event.button !== 0 || (gesture.current && !event.isPrimary)) {
            return;
        }
        const point = pointIn(event);
        const index = cards.indexOf(card);
        const slot = slotOf(index);
        gesture.current = {
            pointerId: event.pointerId,
            card,
            startX: point.x,
            startY: point.y,
            kind: "tap",
            isPicking: !selected.includes(card),
            lastIndex: index,
            hasMovedCards: false,
            grabX: point.x - slot.x,
            grabY: point.y - slot.y,
        };
        container.current!.setPointerCapture(event.pointerId);
    };

    const handlePointerMove = (event: React.PointerEvent) => {
        const current = gesture.current;
        if (current?.pointerId !== event.pointerId) {
            return;
        }
        const { x, y } = pointIn(event);
        const dx = x - current.startX;
        const dy = y - current.startY;

        if (current.kind === "tap") {
            if (Math.hypot(dx, dy) < MOVE_THRESHOLD) {
                return;
            }
            if (!isFan) {
                current.kind = "drag";
            } else if (-dy > Math.abs(dx)) {
                current.kind = "flick";
            } else {
                current.kind = "slide";
            }
        }

        if (current.kind === "slide") {
            const index = indexAt(x, y);
            const [from, to] = [Math.min(index, current.lastIndex), Math.max(index, current.lastIndex)];
            current.lastIndex = index;
            const passed = cards.slice(from, to + 1);
            onSelect(
                current.isPicking
                    ? [...selected, ...passed.filter((card) => !selected.includes(card))]
                    : selected.filter((card) => !passed.includes(card))
            );
        }

        if (current.kind === "drag") {
            setDragged({ card: current.card, x: x - current.grabX, y: y - current.grabY });
            const index = indexAt(x - current.grabX + step / 2, y - current.grabY + sizes.height / 2);
            if (cards[index] !== current.card) {
                const next = cards.filter((card) => card !== current.card);
                next.splice(index, 0, current.card);
                current.hasMovedCards = true;
                onReorder(next);
            }
        }
    };

    const handlePointerUp = (event: React.PointerEvent) => {
        const current = gesture.current;
        if (current?.pointerId !== event.pointerId) {
            return;
        }
        gesture.current = null;
        setDragged(null);
        if (event.type === "pointercancel") {
            return;
        }
        const { x, y } = pointIn(event);
        const isSlippedTap =
            (current.kind === "drag" || current.kind === "flick") &&
            !current.hasMovedCards &&
            Math.hypot(x - current.startX, y - current.startY) < TAP_SLIP;
        if (current.kind === "tap" || isSlippedTap) {
            toggle(current.card);
        } else if (current.kind === "flick" && current.startY - y > FLICK_DISTANCE) {
            onFlick();
        }
    };

    // A fixed DOM order keeps the slide transitions running when the hand is re-sorted.
    const inDomOrder = useMemo(() => sortByRank(cards), [cards]);

    // After a click or Tab, native Space activates the focused button.
    useLayoutEffect(() => {
        const active = document.activeElement;
        if (!(active instanceof HTMLButtonElement) || !container.current?.contains(active)) return;
        if (focused === null) {
            active.blur();
        } else {
            container.current.querySelector<HTMLButtonElement>(`[data-hand-card="${focused}"]`)?.focus({ preventScroll: true });
        }
    }, [focused]);

    return (
        <div
            ref={container}
            data-moves
            className="relative w-full flex-shrink-0 touch-none select-none"
            style={{ height }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
        >
            {width > 0 &&
                inDomOrder.map((card) => {
                    const index = cards.indexOf(card);
                    const slot = slotOf(index);
                    const isSelected = selected.includes(card);
                    const isDragged = dragged?.card === card;
                    const x = isDragged ? dragged.x : slot.x;
                    const y = isDragged ? dragged.y : slot.y - (isSelected ? sizes.lift : 0);
                    const isFirstInRow = index === 0 || (isSplit && index === perRow);

                    return (
                        <button
                            key={card}
                            type="button"
                            data-hand-card={card}
                            aria-label={cardName(card)}
                            aria-pressed={isSelected}
                            onFocus={() => onCardFocus(card)}
                            onClick={(event) => {
                                // Pointers are handled above. This is for the keyboard.
                                if (event.detail === 0) {
                                    toggle(card);
                                }
                            }}
                            className={clsx(
                                "absolute left-0 top-0",
                                focused === card && "outline outline-[3px] outline-offset-2 outline-ring"
                            )}
                            style={{
                                width: sizes.width,
                                height: sizes.height,
                                borderRadius: sizes.radius,
                                zIndex: isDragged ? cards.length : index,
                                transform: `translate(${x}px, ${y}px)`,
                                transition: isDragged
                                    ? "none"
                                    : `transform ${200 * speedRate}ms cubic-bezier(.2,.8,.2,1)`,
                                backgroundColor: "#fffdf8",
                                boxShadow: [
                                    isSelected && "0 0 0 3px hsl(var(--low))",
                                    isDragged
                                        ? "0 10px 24px rgba(0,0,0,.4)"
                                        : `${isFirstInRow ? 0 : -10}px 0 14px -8px rgba(0,0,0,${isFirstInRow ? 0 : 0.34})`,
                                ]
                                    .filter(Boolean)
                                    .join(", "),
                            }}
                        >
                            <CardFace
                                card={card}
                                rankSize={sizes.rank}
                                suitSize={sizes.suit}
                                padding={sizes.padding}
                                pipSize={cards.length === 1 ? Math.round(sizes.width / 2) : undefined}
                            />
                        </button>
                    );
                })}
        </div>
    );
};

export default Hand;
