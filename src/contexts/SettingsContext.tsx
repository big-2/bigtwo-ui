import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { isCardFlightAnimationEnabled } from "../utils/config";

export type HandLayout = "rows" | "fan";
export type GameSpeed = "slow" | "normal" | "fast" | "instant";
export type TableColour = "jade" | "ink" | "lacquer" | "porcelain";

export type BotLevel = "easy" | "ai" | "expert";

export interface GameSettings {
    layout: HandLayout;
    suggestHands: boolean;
    /** Pass without asking when no card in hand can beat the table. */
    autoPass: boolean;
    speed: GameSpeed;
    table: TableColour;
    /** The bots last played from the home page. */
    botLevel: BotLevel;
}

/** Multiplies every in-game animation and pause. 0 turns them off. */
const SPEED_RATES: Record<GameSpeed, number> = { slow: 1.8, normal: 1, fast: 0.6, instant: 0 };
const LAYOUTS: HandLayout[] = ["rows", "fan"];
const BOT_LEVELS: BotLevel[] = ["easy", "ai", "expert"];
const TABLES: TableColour[] = ["jade", "ink", "lacquer", "porcelain"];

// index.html reads the same key to set the table colour before first paint.
const SETTINGS_KEY = "bigtwo.settings";
const DEFAULT_SETTINGS: GameSettings = {
    layout: "rows",
    suggestHands: true,
    autoPass: false,
    speed: "normal",
    table: "jade",
    botLevel: "easy",
};

/** Carries over choices made before the settings were merged. */
const loadLegacySettings = (): Partial<GameSettings> => {
    const gameFeel = JSON.parse(localStorage.getItem("bigtwo.gameFeelSettings") ?? "{}");
    return {
        table: localStorage.getItem("theme") === "light" ? "porcelain" : undefined,
        speed: ({ fast: "fast", relaxed: "slow" } as const)[gameFeel.cardFlightSpeed as "fast" | "relaxed"],
    };
};

const loadSettings = (): GameSettings => {
    try {
        const stored = localStorage.getItem(SETTINGS_KEY);
        const saved: Partial<GameSettings> = stored ? JSON.parse(stored) : loadLegacySettings();
        return {
            layout: LAYOUTS.includes(saved.layout!) ? saved.layout! : DEFAULT_SETTINGS.layout,
            suggestHands: typeof saved.suggestHands === "boolean" ? saved.suggestHands : DEFAULT_SETTINGS.suggestHands,
            autoPass: typeof saved.autoPass === "boolean" ? saved.autoPass : DEFAULT_SETTINGS.autoPass,
            speed: saved.speed && saved.speed in SPEED_RATES ? saved.speed : DEFAULT_SETTINGS.speed,
            table: TABLES.includes(saved.table!) ? saved.table! : DEFAULT_SETTINGS.table,
            botLevel: BOT_LEVELS.includes(saved.botLevel!) ? saved.botLevel! : DEFAULT_SETTINGS.botLevel,
        };
    } catch {
        return DEFAULT_SETTINGS;
    }
};

interface SettingsContextType {
    settings: GameSettings;
    updateSettings: (changes: Partial<GameSettings>) => void;
    /** Speed multiplier for animations and pauses, 0 when motion is off. */
    speedRate: number;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [settings, setSettings] = useState<GameSettings>(loadSettings);

    useEffect(() => {
        document.documentElement.dataset.table = settings.table;
        // In the apps the status bar text has to stand out from the table. Porcelain is the light one.
        if (Capacitor.isNativePlatform()) {
            const style = settings.table === "porcelain" ? SystemBarsStyle.Light : SystemBarsStyle.Dark;
            void SystemBars.setStyle({ style });
        }
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        } catch {
            // Storage can be blocked. The settings still work until the page closes.
        }
    }, [settings]);

    const updateSettings = useCallback((changes: Partial<GameSettings>) => {
        setSettings((current) => ({ ...current, ...changes }));
    }, []);

    const value = useMemo(
        () => ({
            settings,
            updateSettings,
            speedRate: isCardFlightAnimationEnabled() ? SPEED_RATES[settings.speed] : 0,
        }),
        [settings, updateSettings]
    );

    return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export const useSettings = (): SettingsContextType => {
    const context = useContext(SettingsContext);
    if (!context) {
        throw new Error("useSettings must be used within a SettingsProvider");
    }
    return context;
};
