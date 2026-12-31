import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
    // Cannot change after the first store release
    appId: "app.big2",
    appName: "Big Two",
    webDir: "dist",
    backgroundColor: "#0c3a2c",
    // Light status bar text. SettingsContext changes it for the light table.
    plugins: { SystemBars: { style: "DARK" } },
};

export default config;
