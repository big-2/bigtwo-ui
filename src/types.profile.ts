export type ProfileStatsGameFilter = "all" | "human_only" | "with_bots";

export interface PlayerStatsSummary {
    games_played: number;
    wins: number;
    win_rate: number;
    current_win_streak: number;
    best_win_streak: number;
}

export interface PlayerPlayStyle {
    total_passes: number;
    total_single_plays: number;
    total_pair_plays: number;
    total_triple_plays: number;
    total_five_card_plays: number;
}

export interface PlayerSplitSummary {
    games_played: number;
    wins: number;
    win_rate: number;
}

export interface PlayerRecentWindow {
    wins: number;
    win_rate: number;
}

export interface PlayerProfileStatsResponse {
    player_uuid: string;
    display_name: string;
    summary: PlayerStatsSummary;
    play_style: PlayerPlayStyle;
    splits: {
        human_only: PlayerSplitSummary;
        with_bots: PlayerSplitSummary;
    };
    recent_form: {
        last_10: PlayerRecentWindow;
        last_25: PlayerRecentWindow;
    };
}

export interface GameOpponentSummary {
    player_uuid: string;
    display_name?: string | null;
    won: boolean;
    is_bot: boolean;
}

export interface PlayerRecentGameSummary {
    game_id: string;
    completed_at: string;
    winner_uuid: string;
    cards_remaining: number;
    final_score: number;
    had_bots: boolean;
    opponents: GameOpponentSummary[];
}

export interface PlayerRecentGamesResponse {
    games: PlayerRecentGameSummary[];
    next_before?: string | null;
}

export interface MatchCard {
    suit: string;
    rank: string;
}

export interface CompletedGameDetailPlayer {
    player_uuid: string;
    display_name?: string | null;
    won: boolean;
    is_bot: boolean;
    cards_remaining: number;
    raw_score: number;
    final_score: number;
    turns_taken: number;
    passes: number;
    plays: number;
    cards_played: number;
    started_first: boolean;
}

export interface CompletedGameDetailMove {
    sequence: number;
    player_uuid: string;
    display_name?: string | null;
    is_bot: boolean;
    action: "Pass" | "Play" | string;
    cards: MatchCard[];
}

export interface CompletedGameDetailResponse {
    game_id: string;
    room_id: string;
    game_number: number;
    winner_uuid: string;
    started_at: string;
    completed_at: string;
    had_bots: boolean;
    players: CompletedGameDetailPlayer[];
    moves: CompletedGameDetailMove[];
}

/** What the Expert would have done on one of the player's turns. */
export interface ReviewedTurn {
    /** The player's move is `moves[sequence - 1]`. */
    sequence: number;
    same_as_expert: boolean;
    /** The Expert's move or, when the player made that same move, the next best one. Empty for a pass. */
    other: string[];
    /** The rest of the game from `other`, with the real cards and the Expert in every seat. */
    line: string[][];
}

/** Seats count from the player whose review it is (0), in turn order. */
export interface GameReviewResponse {
    players: { player_uuid: string; display_name: string | null; is_bot: boolean }[];
    starting_hand: string[];
    /** Every move of the game. No cards means a pass. */
    moves: { seat: number; cards: string[] }[];
    /** Only turns with more than one legal move. */
    turns: ReviewedTurn[];
}

export interface TurnReviewResponse {
    verdict: "same" | "close" | "mistake";
    made_win_chance: number;
    other_win_chance: number;
    reason: string;
}

export type TendencyTag =
    | "missed_win"
    | "opponent_went_out"
    | "broke_five_card"
    | "split_set"
    | "spent_two"
    | "held_two"
    | "missed_lead"
    | "fewer_cards"
    | "too_high"
    | "too_low"
    | "passed"
    | "should_pass"
    | "unclear";

export interface TendencyMistake {
    sequence: number;
    tag: TendencyTag;
    /** Cards given up, with a win worth 12. */
    cost: number;
}

/** Worked out from the latest games on every request. */
export interface TendenciesResponse {
    /** Newest first. Turns only count when there was more than one legal move. */
    games: { game_id: string; turns: number; mistakes: TendencyMistake[] }[];
    /** More than `games` when the server ran out of time. Asking again covers more. */
    games_to_check: number;
    situations: { situation: "lead" | "single" | "pair" | "triple" | "five_card"; turns: number; mistakes: number }[];
}
