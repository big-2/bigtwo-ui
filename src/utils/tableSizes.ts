import { HandLayout } from "../contexts/SettingsContext";

export interface HandSizes {
    width: number;
    height: number;
    rank: number;
    suit: number;
    padding: number;
    radius: number;
    /** How far a picked card rises. */
    lift: number;
    /** Widest gap between the left edges of neighbouring cards. */
    maxStep: number;
    /** Space between rows, or null to keep every card on one row. */
    rowGap: number | null;
}

interface PlaySizes {
    width: number;
    height: number;
    rank: number;
    pip: number;
    padding: number;
    radius: number;
}

export interface TableSizes {
    /** Wide layout: controls and hand span the screen. Otherwise a single phone column. */
    isWide: boolean;
    /** Status, suggestions and buttons share one line. */
    isInline: boolean;
    seal: number;
    button: number;
    hand: HandSizes;
    play: PlaySizes;
    /** For plays of up to three cards, where there is room for larger ones. */
    smallPlay: PlaySizes;
}

const play = (
    width: number,
    height: number,
    rank: number,
    pip: number,
    padding: number,
    radius: number
): PlaySizes => ({
    width,
    height,
    rank,
    pip,
    padding,
    radius,
});

const hand = (
    width: number,
    height: number,
    rank: number,
    suit: number,
    padding: number,
    radius: number,
    lift: number,
    maxStep: number,
    rowGap: number | null = null
): HandSizes => ({ width, height, rank, suit, padding, radius, lift, maxStep, rowGap });

/** Picks card and seal sizes so the whole game fits the window without scrolling. */
export const getTableSizes = (width: number, height: number, layout: HandLayout): TableSizes => {
    const sizes = pickSizes(width, height, layout);
    return { ...sizes, smallPlay: sizes.smallPlay ?? sizes.play };
};

const pickSizes = (
    width: number,
    height: number,
    layout: HandLayout
): Omit<TableSizes, "smallPlay"> & { smallPlay?: PlaySizes } => {
    const isFan = layout === "fan";

    if (width >= 768) {
        const isInline = width >= 1100 || height < 540;
        if (height >= 720) {
            return {
                isWide: true,
                isInline,
                seal: 72,
                button: 56,
                hand: isFan ? hand(148, 206, 40, 28, 13, 11, 20, 92) : hand(116, 164, 40, 28, 13, 11, 20, 86),
                play: play(112, 158, 42, 56, 11, 12),
            };
        }
        if (height >= 540) {
            return {
                isWide: true,
                isInline,
                seal: 52,
                button: 50,
                hand: isFan ? hand(108, 150, 32, 22, 9, 10, 16, 88) : hand(92, 124, 32, 22, 9, 10, 16, 86),
                play: play(78, 110, 32, 38, 8, 10),
            };
        }
        return {
            isWide: true,
            isInline,
            seal: 36,
            button: 44,
            hand: hand(56, 74, 24, 16, 6, 7, 10, 60),
            play: play(46, 64, 21, 21, 5, 7),
        };
    }

    if (height >= 740) {
        return {
            isWide: false,
            isInline: false,
            seal: 56,
            button: 54,
            hand: isFan ? hand(86, 128, 23, 14, 5, 9, 20, 58) : hand(66, 92, 28, 19, 8, 8, 14, 58, 14),
            play: play(67, 94, 29, 32, 7, 9),
            smallPlay: play(84, 118, 36, 40, 9, 10),
        };
    }
    if (height >= 610) {
        return {
            isWide: false,
            isInline: false,
            seal: 44,
            button: 50,
            hand: isFan ? hand(80, 116, 23, 14, 5, 9, 16, 58) : hand(60, 76, 26, 17, 7, 8, 12, 56, 12),
            play: play(56, 78, 25, 26, 6, 8),
        };
    }
    return {
        isWide: false,
        isInline: false,
        seal: 38,
        button: 48,
        hand: width < 360 ? hand(66, 88, 19, 13, 3, 8, 12, 58) : hand(66, 88, 23, 14, 5, 8, 12, 58),
        play: play(48, 67, 22, 22, 5, 7),
    };
};
