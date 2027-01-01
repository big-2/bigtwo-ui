import axios from "axios";
import { components } from "../types";
import { getNormalizedApiUrl } from "../utils/config";
import { clearSession, getSessionId } from "./session";
import { RoomStats } from "../types.stats";
import {
    CompletedGameDetailResponse,
    GameReviewResponse,
    TendenciesResponse,
    TurnReviewResponse,
    ProfileStatsGameFilter,
    PlayerProfileStatsResponse,
    PlayerRecentGamesResponse,
} from "../types.profile";

const API_URL = getNormalizedApiUrl();

// A connection that hangs has to fail, so that the app can say so.
axios.defaults.timeout = 15_000;
/** For answers the server plays out games to find. */
const SLOW = { timeout: 60_000 };

export type RoomResponse = components["schemas"]["RoomResponse"];

export interface CurrentRoomResponse {
    room: RoomResponse;
    is_connected: boolean;
    has_active_game: boolean;
}

// Configure axios to include session ID from localStorage in Authorization header
axios.interceptors.request.use((config) => {
    const sessionId = localStorage.getItem('session_id');
    if (sessionId) {
        config.headers['Authorization'] = `Bearer ${sessionId}`;
    }
    return config;
});

// Handle JWT token expiration
axios.interceptors.response.use(
    (response) => response,
    (error) => {
        // A refusal of an earlier session, such as one replaced by linking, changes nothing.
        const sent = error.config?.headers?.Authorization;
        if (error.response?.status === 401 && sent === `Bearer ${getSessionId()}`) {
            console.log('JWT token expired or invalid, clearing session');
            void clearSession().then(() => window.location.reload());
        }
        return Promise.reject(error);
    }
);

export const createRoom = async (hostUuid: string): Promise<RoomResponse | null> => {
    try {
        console.log("Creating room with host uuid:", hostUuid);
        const response = await axios.post(`${API_URL}/room`, { host_uuid: hostUuid });
        console.log("Room created:", response.data);
        return response.data;
    } catch (error) {
        console.error("Error creating room:", error);
        return null;
    }
};

export const joinRoom = async (roomId: string): Promise<RoomResponse | null> => {
    try {
        console.log("Joining room:", roomId);
        const response = await axios.post(`${API_URL}/room/${roomId}/join`, {});
        console.log("Joined room:", response.data);
        return response.data;
    } catch (error) {
        console.error("Error joining room:", error);

        // Log detailed error information for debugging
        if (axios.isAxiosError(error) && error.response) {
            console.error("Response status:", error.response.status);
            console.error("Response data:", error.response.data);
            console.error("Response headers:", error.response.headers);
        }

        return null;
    }
};

export const getRooms = async (): Promise<RoomResponse[]> => {
    try {
        const response = await axios.get(`${API_URL}/rooms`);
        // Filter out rooms that are full (4 players)
        return response.data.filter((room: RoomResponse) => room.player_count < 4);
    } catch (error) {
        console.error("Error fetching rooms:", error);
        return [];
    }
};

export const getCurrentRoom = async (): Promise<CurrentRoomResponse | null> => {
    try {
        const response = await axios.get<CurrentRoomResponse | null>(`${API_URL}/room/current`);
        return response.data;
    } catch (error) {
        console.error("Error fetching current room:", error);
        return null;
    }
};

export const leaveRoom = async (roomId: string): Promise<boolean> => {
    try {
        await axios.post(`${API_URL}/room/${roomId}/leave`, {});
        return true;
    } catch (error) {
        console.error("Error leaving room:", error);
        if (axios.isAxiosError(error) && error.response) {
            console.error("Response status:", error.response.status);
            console.error("Response data:", error.response.data);
        }
        return false;
    }
};

export const getRoomDetails = async (roomId: string): Promise<RoomResponse | null> => {
    // Call GET /room/{roomId} - no auth required
    try {
        const response = await axios.get(`${API_URL}/room/${roomId}`);
        return response.data;
    } catch (error) {
        console.error("Error fetching room details:", error);
        return null;
    }
}

// Bot API Types
export interface AddBotRequest {
    difficulty?: "easy" | "medium" | "hard" | "ai" | "expert";
}

export interface BotResponse {
    uuid: string;
    name: string;
    difficulty: "easy" | "medium" | "hard" | "ai" | "expert";
}

// Bot management API
export const addBotToRoom = async (
    roomId: string,
    difficulty: "easy" | "medium" | "hard" | "ai" | "expert" = "easy"
): Promise<BotResponse | null> => {
    try {
        console.log(`Adding ${difficulty} bot to room:`, roomId);
        const response = await axios.post(`${API_URL}/room/${roomId}/bot`, { difficulty });
        console.log("Bot added:", response.data);
        return response.data;
    } catch (error) {
        console.error("Error adding bot:", error);
        if (axios.isAxiosError(error) && error.response) {
            console.error("Response status:", error.response.status);
            console.error("Response data:", error.response.data);
        }
        return null;
    }
};

export const removeBotFromRoom = async (roomId: string, botUuid: string): Promise<boolean> => {
    try {
        console.log("Removing bot from room:", roomId, botUuid);
        await axios.delete(`${API_URL}/room/${roomId}/bot/${botUuid}`);
        console.log("Bot removed successfully");
        return true;
    } catch (error) {
        console.error("Error removing bot:", error);
        if (axios.isAxiosError(error) && error.response) {
            console.error("Response status:", error.response.status);
            console.error("Response data:", error.response.data);
        }
        return false;
    }
};

/**
 * Fetch current stats for a room
 * GET /room/{room_id}/stats
 */
export const getRoomStats = async (roomId: string): Promise<RoomStats | null> => {
    try {
        const response = await axios.get<RoomStats>(`${API_URL}/room/${roomId}/stats`);
        return response.data;
    } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) {
            // No stats yet for this room
            return null;
        }
        console.error('Failed to fetch room stats:', error);
        throw error;
    }
};

/**
 * Get the number of players currently online (connected via WebSocket)
 * GET /online
 */
export interface OnlinePlayersResponse {
    online_players: number;
}

export const getOnlinePlayers = async (): Promise<number | null> => {
    try {
        const response = await axios.get<OnlinePlayersResponse>(`${API_URL}/online`);
        return response.data.online_players;
    } catch (error) {
        console.error('Failed to fetch online players:', error);
        return null;
    }
};

/**
 * The avatar the player saved, or null if there is none.
 * Servers without avatar support leave the field out.
 */
export const getSavedAvatar = async (): Promise<string | null> => {
    const response = await axios.get<{ avatar?: string | null }>(`${API_URL}/session/validate`);
    return response.data.avatar ?? null;
};

export const saveAvatar = async (avatar: string): Promise<void> => {
    await axios.post(`${API_URL}/session/avatar`, { avatar });
};

export const getMyProfileStats = async (
    filter: ProfileStatsGameFilter = "all"
): Promise<PlayerProfileStatsResponse> => {
    try {
        const response = await axios.get<PlayerProfileStatsResponse>(`${API_URL}/player/me/stats`, {
            params: { filter },
        });
        return response.data;
    } catch (error) {
        console.error('Failed to fetch profile stats:', error);
        throw error;
    }
};

export const getMyRecentGames = async (
    limit = 20,
    filter: ProfileStatsGameFilter = "all"
): Promise<PlayerRecentGamesResponse> => {
    try {
        const response = await axios.get<PlayerRecentGamesResponse>(`${API_URL}/player/me/games`, {
            params: { limit, filter },
        });
        return response.data;
    } catch (error) {
        console.error('Failed to fetch recent games:', error);
        throw error;
    }
};

export const getCompletedGame = async (
    gameId: string
): Promise<CompletedGameDetailResponse | null> => {
    try {
        const response = await axios.get<CompletedGameDetailResponse>(`${API_URL}/games/${gameId}`);
        return response.data;
    } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) {
            return null;
        }
        console.error('Failed to fetch completed game detail:', error);
        throw error;
    }
};

/** Null when the game can never be reviewed, such as games from before hands were saved. */
export const getGameReview = async (gameId: string): Promise<GameReviewResponse | null> => {
    try {
        const response = await axios.get<GameReviewResponse>(`${API_URL}/games/${gameId}/review`, SLOW);
        return response.data;
    } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 409) {
            return null;
        }
        console.error('Failed to fetch game review:', error);
        throw error;
    }
};

/** Win chances for one turn. Slow: the moves are played out hundreds of times. */
export const getTurnReview = async (gameId: string, sequence: number): Promise<TurnReviewResponse> => {
    const response = await axios.get<TurnReviewResponse>(`${API_URL}/games/${gameId}/review/${sequence}`, SLOW);
    return response.data;
};

/** Slow, and may cover only some of the games: ask again until `games_to_check` is reached. */
export const getMyTendencies = async (filter: ProfileStatsGameFilter = "all"): Promise<TendenciesResponse> => {
    const response = await axios.get<TendenciesResponse>(`${API_URL}/player/me/tendencies`, {
        params: { filter },
        ...SLOW,
    });
    return response.data;
};

export const createLinkCode = async (): Promise<{ code: string; expires_in: number }> => {
    const response = await axios.post(`${API_URL}/session/link-code`);
    return response.data;
};

export const linkSession = async (code: string): Promise<{ session_id: string; avatar: string | null }> => {
    const response = await axios.post(`${API_URL}/session/link`, { code });
    return response.data;
};

export const deletePlayer = async (): Promise<void> => {
    await axios.delete(`${API_URL}/player/me`);
};
