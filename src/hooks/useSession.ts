import { useState, useEffect, useCallback } from 'react';
import {
    createSession,
    hasStoredSession,
    getStoredSession,
    clearSession,
    UserSession
} from '../services/session';
import { getNormalizedApiUrl } from '../utils/config';
import { extractSessionIdFromJWT } from '../utils/jwt';
import { getSavedAvatar, saveAvatar } from '../services/api';
import { syncGames } from '../offline/sync';
import { AVATAR_STORAGE_KEY } from '../services/account';

interface UseSessionReturn {
    session: UserSession | null;
    isLoading: boolean;
    error: string | null;
    username: string;
    userUuid: string;
    /** Avatar id the player picked, or null if they have not picked one */
    avatar: string | null;
    chooseAvatar: (avatar: string) => Promise<void>;
    createNewSession: () => Promise<void>;
    logout: () => void;
    validateCurrentSession: () => Promise<boolean>;
}

/**
 * Custom hook for JWT-based session management
 * Since JWT tokens are stateless, we only store them locally and let the server validate them
 */
export const useSession = (): UseSessionReturn => {
    const [session, setSession] = useState<UserSession | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [username, setUsername] = useState<string>('');
    const [userUuid, setUserUuid] = useState<string>('');
    const [avatar, setAvatar] = useState<string | null>(() => localStorage.getItem(AVATAR_STORAGE_KEY));

    const createNewSession = useCallback(async () => {
        try {
            setError(null);

            const newSession = await createSession();
            setSession(newSession);
            setUsername(newSession.username);
            // Use session_id as the player identifier (extract from JWT payload)
            const sessionId = extractSessionIdFromJWT(newSession.session_id);
            setUserUuid(sessionId || '');

            console.log('New session created:', newSession.username);
        } catch (err) {
            setError('Failed to create user session.');
            console.error('Error creating session:', err);
        } finally {
            setIsLoading(false);
        }
    }, []);

    const logout = useCallback(() => {
        clearSession();
        setSession(null);
        setUsername('');
        setUserUuid('');
        console.log('Session cleared');
    }, []);

    const initializeSession = useCallback(async () => {
        try {
            setIsLoading(true);
            setError(null);

            if (hasStoredSession()) {
                const storedSession = getStoredSession();
                if (storedSession) {
                    // Optimistic approach: Assume stored session is valid
                    // Let axios interceptor handle validation on first actual request
                    setSession(storedSession);
                    setUsername(storedSession.username);
                    // Use session_id as the player identifier (extract from JWT payload)
                    const sessionId = extractSessionIdFromJWT(storedSession.session_id);
                    setUserUuid(sessionId || '');
                    console.log('Found existing session for:', storedSession.username, '(will validate on first request)');
                } else {
                    console.log('Invalid stored session, creating a new one');
                    await createNewSession();
                }
            } else {
                console.log('No existing session found, creating a new one');
                await createNewSession();
            }
        } catch (err) {
            setError('Failed to initialize user session.');
            console.error('Error initializing session:', err);
        } finally {
            setIsLoading(false);
        }
    }, [createNewSession]);

    const chooseAvatar = useCallback(async (nextAvatar: string) => {
        setAvatar(nextAvatar);
        localStorage.setItem(AVATAR_STORAGE_KEY, nextAvatar);
        try {
            await saveAvatar(nextAvatar);
        } catch (err) {
            // The local copy is sent again the next time the app loads.
            console.error('Error saving avatar:', err);
        }
    }, []);

    // Keep the avatar the same on the server and in this browser. The browser copy
    // also carries it over when an expired session is replaced by a new one.
    useEffect(() => {
        if (!userUuid) return;

        void syncGames();
        const local = localStorage.getItem(AVATAR_STORAGE_KEY);
        getSavedAvatar()
            .then((saved) => {
                if (local && local !== saved) {
                    return saveAvatar(local);
                }
                if (saved) {
                    setAvatar(saved);
                    localStorage.setItem(AVATAR_STORAGE_KEY, saved);
                }
            })
            .catch((err) => console.error('Error syncing avatar:', err));
    }, [userUuid]);

    // Optional: Explicit validation method for when you need to ensure session is valid
    const validateCurrentSession = useCallback(async (): Promise<boolean> => {
        const currentSession = getStoredSession();
        if (!currentSession) return false;

        try {
            // Use environment variable for API URL, fallback to localhost for development
            const API_URL = getNormalizedApiUrl();
            const response = await fetch(`${API_URL}/session/validate`, {
                headers: {
                    'X-Session-ID': currentSession.session_id
                }
            });

            if (response.ok) {
                return true;
            } else {
                // Session invalid, clear it
                clearSession();
                setSession(null);
                setUsername('');
                setUserUuid('');
                return false;
            }
        } catch (error) {
            console.error('Error validating session:', error);
            return false;
        }
    }, []);

    // Someone who first opened the app without a connection gets a session when there is one.
    useEffect(() => {
        const retry = () => {
            if (!hasStoredSession()) {
                void createNewSession();
            }
        };
        window.addEventListener('online', retry);
        return () => window.removeEventListener('online', retry);
    }, [createNewSession]);

    // Initialize session on mount
    useEffect(() => {
        initializeSession();
    }, [initializeSession]);

    return {
        session,
        isLoading,
        error,
        username,
        userUuid,
        avatar,
        chooseAvatar,
        createNewSession,
        logout,
        validateCurrentSession,
    };
}; 