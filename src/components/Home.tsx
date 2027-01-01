import React, { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { ChevronRight, Pencil, RefreshCw } from "lucide-react";
import { createRoom, getCurrentRoom, getRooms, leaveRoom, RoomResponse } from "../services/api";
import { useSessionContext } from "../contexts/SessionContext";
import { type BotLevel, useSettings } from "../contexts/SettingsContext";
import { useOnline } from "../hooks/useOnline";
import { cn } from "../lib/utils";
import { loadGames } from "../offline/storage";
import AboutBigTwo from "./AboutBigTwo";
import Brand from "./Brand";
import CardFace from "./CardFace";
import { RoomLocationState } from "./GameRoom";
import LastGame from "./LastGame";
import type { OfflineRequest } from "./OfflinePage";
import { BOT_LEVELS } from "./RoomLobby";
import Seal from "./Seal";
import SealPicker from "./SealPicker";
import SeoHead from "./SeoHead";
import SettingsButton from "./SettingsButton";

type RoomListItem = RoomResponse & {
    isCurrentRoom?: boolean;
    isDisconnected?: boolean;
};

const SEATS = 4;
/** The tables from the last visit to this page, shown until the new ones are here. */
let lastRooms: RoomListItem[] | null = null;
const ROW_BUTTON = "press h-11 flex-shrink-0 rounded-[10px] px-[18px] text-base font-medium disabled:opacity-60";

const FAN = ["TS", "JS", "QS", "KS", "AS"];

const TileCards = () => (
    <span
        aria-hidden="true"
        className="absolute left-1/2 top-[34px] h-[140px] w-[262px] -translate-x-1/2 max-[359px]:origin-top max-[359px]:scale-[.88] sm:top-10 sm:origin-top sm:scale-[1.15]"
    >
        {FAN.map((card, index) => (
            <span
                key={card}
                className="absolute top-0 block h-[140px] w-[98px] rounded-[11px] bg-[#fffdf8] shadow-[-6px_2px_14px_-6px_rgba(0,0,0,.45)]"
                style={{
                    left: index * 41,
                    transform: `rotate(${-20 + index * 10}deg)`,
                    transformOrigin: "50% 130%",
                }}
            >
                <CardFace card={card} rankSize={42} suitSize={25} padding={10} />
            </span>
        ))}
    </span>
);

const Home: React.FC = () => {
    const navigate = useNavigate();
    const { isLoading, username, userUuid, avatar, createNewSession } = useSessionContext();
    const [rooms, setRooms] = useState<RoomListItem[] | null>(lastRooms);
    const [hasLoaded, setHasLoaded] = useState(false);
    const [isBusy, setIsBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isPickingSeal, setIsPickingSeal] = useState(false);
    const { settings, updateSettings } = useSettings();
    const [localGame] = useState(() => loadGames().current);

    const isOnline = useOnline();
    // No session means the server could not be reached.
    const isCutOff = !isOnline || (!userUuid && !isLoading);

    const fetchRooms = useCallback(async () => {
        const [availableRooms, currentRoom] = await Promise.all([getRooms(), getCurrentRoom()]);

        const others = availableRooms.filter((room) => room.id !== currentRoom?.room.id);
        // Not an empty list: the message about it would flash if there is a table by then
        lastRooms = others.length > 0 ? others : null;
        setHasLoaded(true);
        if (!currentRoom || !(currentRoom.has_active_game || currentRoom.room.player_count < SEATS)) {
            setRooms(availableRooms);
            return;
        }

        setRooms([
            { ...currentRoom.room, isCurrentRoom: true, isDisconnected: !currentRoom.is_connected },
            ...availableRooms.filter((room) => room.id !== currentRoom.room.id),
        ]);
    }, []);

    useEffect(() => {
        if (!isCutOff && userUuid) {
            void fetchRooms();
        }
    }, [fetchRooms, isCutOff, userUuid]);

    const handleCreateRoom = async (state?: RoomLocationState) => {
        setIsBusy(true);
        setError(null);
        const room = await createRoom(userUuid);
        setIsBusy(false);
        if (room) {
            navigate(`/room/${room.id}`, { state: { ...state, isNew: true } satisfies RoomLocationState });
        } else {
            setError("Could not open a table. Please try again.");
        }
    };

    // The "AI" level needs the server.
    const isPlayable = (level: BotLevel) => !isCutOff || level !== "ai";
    const level = isPlayable(settings.botLevel) ? settings.botLevel : "easy";

    // A tap from before the first session waits for it.
    const [queued, setQueued] = useState<"bots" | "friends" | null>(null);
    useEffect(() => {
        if (isLoading || !queued) return;
        setQueued(null);
        if (queued === "bots") void handlePlayBots();
        else if (!isCutOff) void handleCreateRoom();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isLoading, queued]);

    const handlePlayBots = () => {
        if (isLoading) {
            return setQueued("bots");
        }
        if (!isCutOff) {
            return handleCreateRoom({ fillWithBots: level });
        }
        if (level !== "ai") {
            navigate("/offline", { state: { level } satisfies OfflineRequest });
        }
    };

    const activeRoom = isCutOff ? undefined : rooms?.find((room) => room.isCurrentRoom);
    const resume = activeRoom
        ? { label: "Back to your table", detail: activeRoom.id, go: () => navigate(`/room/${activeRoom.id}`) }
        : // Once it is known that there is no table to go back to, so that one does not replace the other
          (isCutOff || hasLoaded) &&
          localGame && {
              label: "Resume your game",
              detail: `${localGame.level === "expert" ? "Expert" : "Easy"} bots, offline`,
              go: () => navigate("/offline", { state: { resume: true } satisfies OfflineRequest }),
          };

    const handleLeaveCurrentRoom = async (roomId: string) => {
        setIsBusy(true);
        const didLeave = await leaveRoom(roomId);
        setIsBusy(false);
        if (didLeave) {
            await fetchRooms();
        } else {
            setError("Could not leave the room. Please try again.");
        }
    };

    const renderRoom = (room: RoomListItem) => (
        <li key={room.id} className="flex min-h-[68px] flex-wrap items-center gap-x-4 gap-y-1 border-t py-2">
            <div className="min-w-0 flex-1">
                <p className="truncate text-[17px] font-medium">{room.id}</p>
                {room.isCurrentRoom && (
                    <p className="text-[15px] leading-5 text-muted-foreground">
                        {room.isDisconnected ? "Your seat is kept" : "Your room"}
                    </p>
                )}
            </div>
            <div
                role="img"
                aria-label={`${room.player_count} of ${SEATS} players`}
                className={cn("flex gap-[5px]", room.isCurrentRoom && "hidden xs:flex")}
            >
                {Array.from({ length: SEATS }, (_, seat) => (
                    <span
                        key={seat}
                        className={cn(
                            "h-3 w-3 rounded-[3px]",
                            seat < room.player_count ? "bg-low" : "border-[1.5px] border-muted-foreground/60"
                        )}
                    />
                ))}
            </div>
            <div className="flex gap-2">
                {room.isCurrentRoom && (
                    <button
                        type="button"
                        aria-label={`Leave ${room.id}`}
                        disabled={isBusy}
                        onClick={() => handleLeaveCurrentRoom(room.id)}
                        className={cn(ROW_BUTTON, "border-[1.5px]")}
                    >
                        Leave
                    </button>
                )}
                <button
                    type="button"
                    aria-label={`${room.isCurrentRoom ? "Rejoin" : "Join"} ${room.id}`}
                    onClick={() => navigate(`/room/${room.id}`)}
                    className={cn(ROW_BUTTON, room.isCurrentRoom ? "bg-primary text-primary-foreground" : "bg-card")}
                >
                    {room.isCurrentRoom ? "Rejoin" : "Join"}
                </button>
            </div>
        </li>
    );

    return (
        <>
            <SeoHead
                title="Play Big Two Online Free With Friends Or Bots | big2.app"
                description="Play Big Two (Big 2) free in your browser with friends or bots. No sign-up. Review your moves after every game and track your stats."
                canonicalPath="/"
            />
            <div className="mx-auto flex w-full max-w-[1196px] flex-col gap-6 px-4 pb-20 pt-[calc(var(--safe-top)+12px)] sm:gap-9 sm:px-6 sm:py-6">
                <div className="flex items-center gap-3 sm:gap-5">
                    <button
                        type="button"
                        aria-label="Change your seal"
                        title="Change your seal"
                        onClick={() => setIsPickingSeal(true)}
                        className="press relative flex-shrink-0 rounded-2xl"
                    >
                        <Seal
                            playerUuid={userUuid}
                            avatar={avatar}
                            size={88}
                            className={cn("h-12 w-12 sm:h-[88px] sm:w-[88px]", isLoading && !avatar && "invisible")}
                        />
                        <span className="absolute -bottom-1.5 -right-1.5 grid h-[22px] w-[22px] place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_0_0_2px_hsl(var(--background))]">
                            <Pencil aria-hidden="true" className="h-3 w-3" />
                        </span>
                    </button>
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-xl font-semibold leading-tight tracking-[-0.01em] sm:text-[34px]">
                            {username || (isLoading ? "\u00a0" : "Guest")}
                        </p>
                        <p className="mt-1 flex items-center gap-2 text-sm leading-none text-muted-foreground sm:hidden">
                            <Brand height={15} />
                            Big Two
                        </p>
                    </div>
                    <SettingsButton className="-mr-2.5 sm:hidden" />

                    {/* Both depend on the server's answer, so they sit over the page on phones, and beside the name elsewhere. */}
                    <div className="fixed inset-x-4 bottom-[calc(66px+max(env(safe-area-inset-bottom),4px))] z-30 flex flex-col gap-2 sm:static sm:w-80">
                        {error && (
                            <p role="alert" className="rounded-[18px] bg-destructive px-5 py-3 font-medium text-destructive-foreground">
                                {error}
                            </p>
                        )}
                        {resume && (
                            <button
                                type="button"
                                onClick={resume.go}
                                className="press flex min-h-16 items-center gap-3 rounded-[20px] bg-primary px-5 py-2 text-left text-primary-foreground shadow-[0_6px_24px_rgba(0,0,0,.35)] sm:shadow-none"
                            >
                                <span className="min-w-0 flex-1">
                                    <span className="block text-[17px] font-semibold">{resume.label}</span>
                                    <span className="block truncate text-[15px] opacity-80">{resume.detail}</span>
                                </span>
                                <ChevronRight aria-hidden="true" className="h-[22px] w-[22px] flex-shrink-0" />
                            </button>
                        )}
                    </div>
                </div>

                <section aria-label="Start a game" className="flex flex-col gap-3 sm:grid sm:grid-cols-[1.25fr_1fr] sm:gap-4">
                    <div className="relative overflow-hidden rounded-3xl bg-[#c5321f] pt-[150px] text-[#fdf8ec] sm:pt-[190px]">
                        <TileCards />
                        <div className="relative bg-[#c5321f] p-4 shadow-[0_-14px_22px_-10px_rgba(90,14,6,.55)] sm:p-5">
                            <h2 className="text-[25px] font-semibold leading-tight tracking-[-0.02em]">Play bots</h2>
                            <div role="group" aria-label="Bot level" className="mt-3 flex rounded-[14px] bg-[#8f2013] p-[3px]">
                                {BOT_LEVELS.map(({ value, label }) => (
                                    <button
                                        key={value}
                                        type="button"
                                        aria-pressed={level === value}
                                        disabled={!isPlayable(value)}
                                        onClick={() => updateSettings({ botLevel: value })}
                                        className={cn(
                                            "press h-11 flex-1 rounded-[11px] text-[15px] font-semibold disabled:opacity-50",
                                            level === value ? "bg-[#fdf8ec] text-[#3a0d06]" : "text-[#ffe4dc]"
                                        )}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                disabled={isBusy}
                                onClick={handlePlayBots}
                                className="press mt-2.5 h-[54px] w-full rounded-[14px] bg-[#fdf8ec] text-[17px] font-semibold text-[#3a0d06] disabled:opacity-70"
                            >
                                Deal me in
                            </button>
                        </div>
                    </div>

                    <button
                        type="button"
                        disabled={isBusy || isCutOff}
                        onClick={() => (isLoading ? setQueued("friends") : handleCreateRoom())}
                        className="press flex min-h-[104px] items-center gap-3 rounded-3xl bg-[#e2a72b] py-3 pl-5 pr-4 text-left text-[#3b1d08] disabled:opacity-70 sm:flex-col sm:items-start sm:justify-between sm:p-6"
                    >
                        <span className="min-w-0 flex-1 sm:order-2 sm:flex-none">
                            <span className="block text-xl font-semibold leading-tight tracking-[-0.02em] sm:text-[25px]">
                                Play with friends
                            </span>
                            <span className="mt-0.5 block text-[15px] leading-snug">
                                {isCutOff ? "Needs a connection" : "Share a link to play"}
                            </span>
                        </span>
                        <span aria-hidden="true" className="flex flex-shrink-0 max-[359px]:hidden sm:order-1">
                            {["tiger", "teapot", "rabbit"].map((seal, index) => (
                                <img
                                    key={seal}
                                    src={`/seals/${seal}.svg`}
                                    alt=""
                                    className={cn("h-9 w-9 sm:h-20 sm:w-20", index > 0 && "-ml-2")}
                                    style={{ transform: `rotate(${[-5, 4, -3][index]}deg)` }}
                                />
                            ))}
                        </span>
                        <ChevronRight aria-hidden="true" className="h-[22px] w-[22px] flex-shrink-0 sm:hidden" />
                    </button>
                </section>
                <LastGame isCutOff={isCutOff} />

                <Link
                    to="/offline"
                    className="-my-3 flex min-h-11 w-fit items-center text-[15px] text-muted-foreground underline underline-offset-[3px]"
                >
                    Offline games
                </Link>

                {isCutOff ? (
                    <div className="flex min-h-[204px] flex-wrap content-start items-center justify-between gap-3 border-t py-5">
                        <p className="text-muted-foreground">
                            {isOnline ? "Can’t reach the server." : "You are offline."} Open tables show here when you
                            reconnect.
                        </p>
                        {isOnline && (
                            <button type="button" onClick={createNewSession} className={cn(ROW_BUTTON, "bg-card")}>
                                Try again
                            </button>
                        )}
                    </div>
                ) : (
                    // Room for a few tables, so that the list can change without moving what follows
                    <section className="min-h-[204px]">
                        <div className="flex items-center justify-between">
                            <h2 className="text-[17px] font-semibold">Open tables</h2>
                            <button
                                type="button"
                                aria-label="Refresh rooms"
                                title="Refresh rooms"
                                onClick={fetchRooms}
                                className="press -mr-3 grid h-11 w-11 place-items-center rounded-full text-muted-foreground"
                            >
                                <RefreshCw className="h-5 w-5" />
                            </button>
                        </div>
                        {rooms?.length === 0 ? (
                            <p className="border-t py-5 text-muted-foreground">
                                No open tables. Start one with “Play with friends”.
                            </p>
                        ) : (
                            <ul className="sm:grid sm:grid-cols-2 sm:gap-x-14">{rooms?.map(renderRoom)}</ul>
                        )}
                    </section>
                )}

                {/* For people who find the website through a search. The apps have the Learn tab. */}
                {!Capacitor.isNativePlatform() && (
                    <section aria-label="About the game" className="grid gap-x-14 gap-y-9 border-t pt-8 md:grid-cols-2">
                        <div className="md:col-span-2">
                            <h1 className="max-w-3xl text-2xl font-medium leading-tight tracking-[-0.02em] sm:text-[34px]">
                                Big Two Online With Friends Or Bots, With Game Review
                            </h1>
                            <p className="mt-2 max-w-2xl text-muted-foreground">
                                Play Big 2 in a clean browser app. Start private games with friends or practice against bots, then review your moves and track your results.
                            </p>
                        </div>

                        <AboutBigTwo />

                        <div className="space-y-9">
                            <section className="space-y-2">
                                <h2 className="text-xl font-medium">Big Two Guides</h2>
                                <p className="text-muted-foreground">Learn the rules, improve your decisions, and then jump into a tracked match.</p>
                                <ul className="space-y-1.5 underline underline-offset-[3px]">
                                    <li><Link to="/how-to-play">How to Play Big Two</Link></li>
                                    <li><Link to="/rules">Big Two Rules and Rankings</Link></li>
                                    <li><Link to="/strategy">Big Two Strategy Tips</Link></li>
                                    <li><Link to="/game-review">Big Two Game Review</Link></li>
                                    <li><Link to="/faq">Big Two FAQ</Link></li>
                                </ul>
                            </section>

                            <section className="space-y-2">
                                <h2 className="text-xl font-medium">Big Two Around The World</h2>
                                <p className="text-muted-foreground">
                                    Big Two is also known by several regional names. If you searched for one of these, you are in the right place.
                                </p>
                                <ul className="space-y-1.5 underline underline-offset-[3px]">
                                    <li><Link to="/pusoy-dos">Pusoy Dos online</Link></li>
                                    <li><Link to="/dai-di">Dai Di online</Link></li>
                                    <li><Link to="/choh-dai-di">Choh Dai Di online</Link></li>
                                    <li><Link to="/capsa-banting">Capsa Banting online</Link></li>
                                </ul>
                            </section>
                        </div>

                        <section className="max-w-3xl space-y-2 text-muted-foreground md:col-span-2">
                            <h2 className="text-xl font-medium text-foreground">Play Big Two Against A Trained AI Agent</h2>
                            <p>
                                Want a tougher challenge? You can play Big Two online against our AI bot, built with self-play and reinforcement learning.
                            </p>
                            <p>
                                In simple terms: the AI practices by playing thousands of Big Two games against versions of itself, then learns which moves help it win more often.
                                Over time, it gets better at timing, hand control, and endgame decisions.
                            </p>
                            <p>
                                If you are learning Big 2 strategy, this is a practical way to improve fast. Join a room, invite friends, or test your skill against the AI, then review your moves one turn at a time.
                            </p>
                        </section>
                    </section>
                )}
            </div>

            <SealPicker open={isPickingSeal} onOpenChange={setIsPickingSeal} />
        </>
    );
};

export default Home;
