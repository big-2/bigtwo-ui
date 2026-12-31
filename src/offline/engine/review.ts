/** Compares the person's moves in a finished game with the Expert's, as `services/reviewer.py` in bigtwo-bot-svc does. */
import type { GameReviewResponse, ReviewedTurn, TurnReviewResponse } from "../../types.profile";
import { toCodes } from "./cards";
import type { PlayerView, ValueNet } from "./net";
import { type Outcome, playOut } from "./playout";
import type { GameRecord } from "./record";
import { fiveCardOptions, fiveKey, type Move, rankOf, sameMove, TWO } from "./rules";
import { applyMove, SEATS, startTable, type Table, viewOf } from "./table";

// The Expert was trained with a win worth 12 cards, so mistakes are measured the same way.
const WIN_IN_CARDS = 12;
// A difference between two moves counts when it is this big and stands clear of the luck of the deals.
const MIN_COST = 0.75;
const MIN_STANDARD_ERRORS = 2.5;
const DEALS = 200;

/** Whether the Expert agrees with `made`, and the move to compare it with. */
export const otherMove = (net: ValueNet, view: PlayerView, made: Move): { sameAsExpert: boolean; other: Move } => {
    const expert = net.choose(view);
    if (!sameMove(expert, made)) return { sameAsExpert: false, other: expert };
    // The next best move, preferably not the same ranks in other suits.
    const ranked = net.rankOthers(view, made);
    const ranks = (move: Move) => move.map(rankOf).join();
    return { sameAsExpert: true, other: ranked.find((move) => ranks(move) !== ranks(made)) ?? ranked[0] };
};

/** How the move made and the other move do across the same deals of the unseen cards. */
export const compare = (
    net: ValueNet,
    view: PlayerView,
    made: Move,
    tables: readonly (readonly (readonly number[])[])[]
): TurnReviewResponse => {
    const { sameAsExpert, other } = otherMove(net, view, made);
    const playAll = (move: Move) => tables.map((table) => playOut(net, view, move, table).outcome);
    const madeOutcomes = playAll(made);
    const otherOutcomes = playAll(other);
    const better = clearlyBetter(otherOutcomes, madeOutcomes);
    const worse = clearlyBetter(madeOutcomes, otherOutcomes);
    let verdict: TurnReviewResponse["verdict"];
    let reason: string;
    if (sameAsExpert) {
        verdict = "same";
        reason = better
            ? `But ${other.length ? "this other move" : "passing"} did better in the simulations, so you may both have missed it.`
            : worse
              ? "The next best option does worse."
              : "The next best option comes out about even.";
    } else if (better) {
        verdict = "mistake";
        reason = explain(view, made, other, madeOutcomes, otherOutcomes);
    } else {
        verdict = "close";
        reason = worse ? "Your move did better in the simulations." : "The two are too close to call.";
    }
    return { verdict, made_win_chance: winChance(madeOutcomes), other_win_chance: winChance(otherOutcomes), reason };
};

/** A small seeded generator (mulberry32), so that a turn always gets the same numbers. */
const seeded = (text: string) => {
    let state = 2166136261;
    for (let i = 0; i < text.length; i++) state = Math.imul(state ^ text.charCodeAt(i), 16777619);
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

/** Random hands for all four seats that fit everything the player could see. */
const dealTables = (view: PlayerView, seed: string, count = DEALS) => {
    const random = seeded(seed);
    const [, a, b] = view.counts;
    return Array.from({ length: count }, () => {
        const unseen = [...view.unseen];
        for (let i = unseen.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [unseen[i], unseen[j]] = [unseen[j], unseen[i]];
        }
        const hands = [unseen.slice(0, a), unseen.slice(a, a + b), unseen.slice(a + b)];
        return [view.hand, ...hands.map((hand) => hand.sort((x, y) => x - y))];
    });
};

/** What the person sees if it is their turn and there is something to choose, else null. */
const turnAt = (table: Table) => {
    if (table.turn !== 0) return null;
    const view = viewOf(table);
    return view.legal.length > 1 ? view : null;
};

/** The Expert's move on every turn, and the rest of the game from it with the real cards. */
export const reviewGame = (net: ValueNet, { hands, moves }: GameRecord): GameReviewResponse => {
    const table = startTable(hands);
    const opener = table.turn;
    const startingHand = toCodes(table.hands[0]);
    const turns: ReviewedTurn[] = [];
    moves.forEach((made, index) => {
        const view = turnAt(table);
        if (view) {
            const { sameAsExpert, other } = otherMove(net, view, made);
            turns.push({
                sequence: index + 1,
                same_as_expert: sameAsExpert,
                other: toCodes(other),
                line: playOut(net, view, other, table.hands).line.map(toCodes),
            });
        }
        applyMove(table, made);
    });
    return {
        players: Array.from({ length: SEATS }, (_, seat) => ({
            player_uuid: seat ? `bot-${seat}` : "you",
            display_name: seat ? `Bot ${seat}` : null,
            is_bot: seat > 0,
        })),
        starting_hand: startingHand,
        moves: moves.map((cards, index) => ({ seat: (opener + index) % SEATS, cards: toCodes(cards) })),
        turns,
    };
};

/** Win chances for the move at `sequence`, counting from 1. */
export const reviewTurn = (net: ValueNet, { id, hands, moves }: GameRecord, sequence: number): TurnReviewResponse => {
    const table = startTable(hands);
    moves.slice(0, sequence - 1).forEach((move) => applyMove(table, move));
    const view = turnAt(table);
    if (!view) throw new Error(`There was nothing to choose at move ${sequence}`);
    return compare(net, view, moves[sequence - 1], dealTables(view, `${id}:${sequence}`));
};

const values = (outcomes: Outcome[]) => outcomes.map((o) => (o.winner === 0 ? WIN_IN_CARDS : 0) - o.cardsLeft);

const clearlyBetter = (outcomes: Outcome[], than: Outcome[]) => {
    const theirs = values(than);
    const gaps = values(outcomes).map((value, i) => value - theirs[i]);
    const gap = gaps.reduce((sum, x) => sum + x, 0) / gaps.length;
    const variance = gaps.reduce((sum, x) => sum + (x - gap) ** 2, 0) / (gaps.length - 1);
    return gap >= MIN_COST && gap >= MIN_STANDARD_ERRORS * Math.sqrt(variance / gaps.length);
};

const share = (outcomes: Outcome[], condition: (outcome: Outcome) => boolean) =>
    outcomes.filter(condition).length / outcomes.length;
const winChance = (outcomes: Outcome[]) => Math.round(share(outcomes, (o) => o.winner === 0) * 1000) / 1000;
const rushed = (o: Outcome) => o.winner !== 0 && o.winnerTurns === 1;
const unbeaten = (o: Outcome) => o.nextPlaySeat === 0 || o.nextPlaySeat === null;

/** Like Python's `:.0%`, which sends exact halves to the even number. */
const percent = (ratio: number) => {
    const value = ratio * 100;
    const below = Math.floor(value);
    const up = value - below > 0.5 || (value - below === 0.5 && below % 2 === 1);
    return `${up ? below + 1 : below}%`;
};

/** Orders moves of one size. Suits are left out except where the five-card rules need them. */
const strength = (move: Move) => (move.length === 5 ? fiveKey(move) : rankOf(move[move.length - 1]));
const twos = (move: Move) => move.filter((card) => rankOf(card) === TWO).length;
const countRank = (cards: readonly number[], rank: number) => cards.filter((card) => rankOf(card) === rank).length;

/** Name of a pair, triple or four of a kind the move takes only part of. */
const splitSet = (hand: readonly number[], move: Move) => {
    for (const rank of [...new Set(move.map(rankOf))].sort((a, b) => a - b)) {
        const held = countRank(hand, rank);
        if (held > countRank(move, rank)) return { 2: "pair", 3: "triple", 4: "four of a kind" }[held];
    }
    return undefined;
};

/**
 * The most telling difference between the two moves. The network cannot say why it prefers a move, so these
 * are checks in order of importance, each a fact about the cards or a count from the playouts.
 */
const explain = (view: PlayerView, made: Move, better: Move, madeOutcomes: Outcome[], betterOutcomes: Outcome[]) => {
    const { hand } = view;
    if (better.length === hand.length) return "You could have played your last cards and won on the spot.";

    const subject = better.length ? "The Expert's move" : "Passing";
    const rushMade = share(madeOutcomes, rushed);
    const rushBetter = share(betterOutcomes, rushed);
    if (rushMade - rushBetter >= 0.15) {
        return (
            `An opponent went out on their very next play ${percent(rushMade)} of the time after your move, ` +
            `against ${percent(rushBetter)} after the Expert's.`
        );
    }

    const kept = (move: Move) => hand.filter((card) => !move.includes(card));
    if (made.length && made.length < 5 && fiveCardOptions(hand).length && !fiveCardOptions(kept(made)).length) {
        if (better.length === 5) return "You broke up your five-card hand. The Expert plays it.";
        if (fiveCardOptions(kept(better)).length) return `You broke up your five-card hand. ${subject} keeps it.`;
    }

    const split = splitSet(hand, made);
    if (split && !splitSet(hand, better)) return `You split a ${split}. ${subject} keeps it whole.`;

    const twosMade = twos(made);
    const twosBetter = twos(better);
    if (twosMade > twosBetter) {
        const spent = ["a 2", "two 2s", "three 2s", "four 2s"][twosMade - 1];
        return `You spent ${spent}. ${subject} saves ${twosMade === 1 ? "it" : "more"} for later.`;
    }
    if (twosBetter > twosMade) return "This was the time to use a 2.";

    if (made.length && better.length) {
        const heldMade = share(madeOutcomes, unbeaten);
        const heldBetter = share(betterOutcomes, unbeaten);
        if (heldBetter - heldMade >= 0.15) {
            return (
                `Nobody beat the Expert's move ${percent(heldBetter)} of the time, against ${percent(heldMade)} for yours. ` +
                "That wins the next lead."
            );
        }
        if (better.length > made.length) {
            return `The Expert's move gets rid of ${better.length} cards instead of ${made.length}.`;
        }
        if (better.length === made.length && strength(made) > strength(better)) {
            return "You played higher than you needed to. The Expert's move saves your stronger cards.";
        }
        if (better.length === made.length && strength(made) < strength(better)) {
            return "You played too low. The Expert uses stronger cards here.";
        }
    } else if (better.length) {
        return `You passed when you could have got rid of ${better.length} ${better.length === 1 ? "card" : "cards"}.`;
    } else {
        return "This was one to let go. Passing saves your cards for later.";
    }

    return `No single reason stands out. ${subject} simply won more often in the simulations.`;
};
