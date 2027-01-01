import React from "react";
import { Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import Home from "./components/Home";
import RoomContainer from "./components/RoomContainer";
import Header from "./components/Header";
import { useSessionContext } from "./contexts/SessionContext";
import SeoHead from "./components/SeoHead";
import {
    CapsaBantingPage,
    ChohDaiDiPage,
    DaiDiPage,
    FaqPage,
    GameReviewPage,
    HowToPlayPage,
    PusoyDosPage,
    RulesPage,
    StrategyPage,
} from "./components/SeoPages";
import MyStatsPage from "./components/MyStatsPage";
import OfflinePage from "./components/OfflinePage";
import PrivacyPage from "./components/PrivacyPage";
import { cn } from "./lib/utils";

const RoomPage: React.FC<{ username: string }> = ({ username }) => {
    const { roomId } = useParams<{ roomId: string }>();

    return (
        <>
            <SeoHead
                title="Big Two Game Room | big2.app"
                description="Live Big Two multiplayer room on big2.app."
                canonicalPath={roomId ? `/room/${roomId}` : "/"}
                robots="noindex, nofollow"
            />
            <RoomContainer username={username} />
        </>
    );
};

const App: React.FC = () => {
    const { username, isLoading } = useSessionContext();
    const location = useLocation();
    const isOffline = location.pathname === "/offline";
    // Rooms and offline games are full screen, with a header of their own.
    const isFullScreen = isOffline || location.pathname.startsWith("/room/");

    // Offline games need no session, so they do not wait for one.
    if (isLoading && !isOffline) {
        return (
            <div className="flex min-h-dvh items-center justify-center bg-background text-foreground">
                <p className="text-xl font-medium">Loading…</p>
            </div>
        );
    }

    return (
        <div className="flex min-h-dvh flex-col bg-background text-foreground">
            {/* Keeps a scrolled page from showing through the phone's clock and battery. */}
            <div aria-hidden="true" className="fixed inset-x-0 top-0 z-40 h-[var(--safe-top)] bg-background" />
            {!isFullScreen && <Header />}
            <div role={isFullScreen ? undefined : "main"} className={cn("flex-1", !isFullScreen && "pb-20 sm:pb-0")}>
                <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/how-to-play" element={<HowToPlayPage />} />
                    <Route path="/rules" element={<RulesPage />} />
                    <Route path="/strategy" element={<StrategyPage />} />
                    <Route path="/faq" element={<FaqPage />} />
                    <Route path="/game-review" element={<GameReviewPage />} />
                    <Route path="/pusoy-dos" element={<PusoyDosPage />} />
                    <Route path="/dai-di" element={<DaiDiPage />} />
                    <Route path="/choh-dai-di" element={<ChohDaiDiPage />} />
                    <Route path="/capsa-banting" element={<CapsaBantingPage />} />
                    <Route path="/me/stats" element={<MyStatsPage />} />
                    <Route path="/privacy" element={<PrivacyPage />} />
                    <Route path="/offline" element={<OfflinePage />} />
                    <Route path="/room/:roomId" element={<RoomPage username={username} />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </div>
        </div>
    );
};

export default App;
