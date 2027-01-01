import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import { SessionProvider } from "./contexts/SessionContext";
import { SettingsProvider } from "./contexts/SettingsContext";
import { keepModel } from "./offline/model";
import { syncGames } from "./offline/sync";
import { restoreSession } from "./services/session";
import { validateEnvironment } from "./utils/config";
import "./index.css";

validateEnvironment();

if (Capacitor.isNativePlatform()) {
    // Android's back button goes back a page, and leaves the app from the first one.
    void NativeApp.addListener("backButton", ({ canGoBack }) => {
        if (canGoBack) window.history.back();
        else void NativeApp.exitApp();
    });
} else if (import.meta.env.PROD && "serviceWorker" in navigator) {
    // The apps ship with their files, so only the website needs a service worker.
    navigator.serviceWorker
        .register("/sw.js")
        .then(() => {
            // Someone who installed the app gets the Expert ahead of time.
            if (window.matchMedia("(display-mode: standalone)").matches) return keepModel();
        })
        .catch((error) => console.warn("Offline support is unavailable:", error));
}

window.addEventListener("online", () => void syncGames());
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void syncGames();
});

// The apps keep a second copy of the session, which has to be back before anything looks for one.
void restoreSession().finally(() => {
    ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
        <ErrorBoundary>
            <BrowserRouter>
                <SessionProvider>
                    <SettingsProvider>
                        <App />
                    </SettingsProvider>
                </SessionProvider>
            </BrowserRouter>
        </ErrorBoundary>
    );
});
