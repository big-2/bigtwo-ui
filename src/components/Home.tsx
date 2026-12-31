import React, { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { createRoom, getCurrentRoom, getRooms, leaveRoom, RoomResponse } from "../services/api";
import { useSessionContext } from "../contexts/SessionContext";
import { useOnline } from "../hooks/useOnline";
import { BOT_SEAL_ID } from "../data/seals";
import { cn } from "../lib/utils";
import AboutBigTwo from "./AboutBigTwo";
import CardFace from "./CardFace";
import { RoomLocationState } from "./GameRoom";
import { BOT_LEVELS } from "./RoomLobby";
import Seal from "./Seal";
import SealPicker from "./SealPicker";
import SeoHead from "./SeoHead";
import { CENTERED_DIALOG, Dialog, DialogContent } from "./ui/dialog";

type RoomListItem = RoomResponse & {
    isCurrentRoom?: boolean;
    isDisconnected?: boolean;
};

const SEATS = 4;
const TILE =
    "press relative h-[142px] overflow-hidden rounded-[18px] text-left disabled:opacity-70 sm:h-[220px] sm:flex-1";
const TILE_LABEL =
    "absolute bottom-[18px] left-5 text-2xl font-medium leading-[1.08] tracking-[-0.02em] sm:bottom-6 sm:left-7 sm:text-[32px]";
const ROW_BUTTON = "press h-11 flex-shrink-0 rounded-[10px] px-[18px] text-base font-medium disabled:opacity-60";

const TileCards = () => (
    <span
        aria-hidden="true"
        className="absolute right-[38px] top-6 h-24 w-[138px] origin-top-right max-[359px]:right-5 max-[359px]:scale-[.85] sm:right-16 sm:top-10 sm:scale-[1.5]"
    >
        {["JS", "KD", "2H"].map((card, index) => (
            <span
                key={card}
                className="absolute top-0 block h-24 w-[68px] rounded-[7px] bg-[#fffdf8] shadow-[-10px_0_16px_-8px_rgba(0,0,0,.35)]"
                style={{ left: index * 35, transform: `rotate(${[-16, -2, 12][index]}deg)`, transformOrigin: "50% 120%" }}
            >
                <CardFace card={card} rankSize={29} suitSize={18} padding={8} />
            </span>
        ))}
    </span>
);

const Home: React.FC = () => {
    const navigate = useNavigate();
    const { username, userUuid, avatar, createNewSession } = useSessionContext();
    const [rooms, setRooms] = useState<RoomListItem[] | null>(null);
    const [isBusy, setIsBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isPickingSeal, setIsPickingSeal] = useState(false);
    const [isPickingBots, setIsPickingBots] = useState(false);

    const isOnline = useOnline();
    // No session means the server could not be reached.
    const isCutOff = !isOnline || !userUuid;

    const fetchRooms = useCallback(async () => {
        const [availableRooms, currentRoom] = await Promise.all([getRooms(), getCurrentRoom()]);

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
        if (!isCutOff) {
            void fetchRooms();
        }
    }, [fetchRooms, isCutOff]);

    const handleCreateRoom = async (state?: RoomLocationState) => {
        setIsBusy(true);
        setError(null);
        const room = await createRoom(userUuid);
        setIsBusy(false);
        setIsPickingBots(false);
        if (room) {
            navigate(`/room/${room.id}`, { state });
        } else {
            setError("Could not open a table. Please try again.");
        }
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
            <div className="mx-auto flex w-full max-w-[1196px] flex-col gap-6 px-4 py-4 sm:gap-9 sm:px-6 sm:py-6">
                <button
                    type="button"
                    onClick={() => setIsPickingSeal(true)}
                    className="press flex min-w-0 items-center gap-3.5 self-start rounded-2xl text-left sm:gap-5"
                >
                    <Seal playerUuid={userUuid} avatar={avatar} size={88} className="h-[60px] w-[60px] sm:h-[88px] sm:w-[88px]" />
                    <span className="min-w-0">
                        <span className="block break-words text-[26px] font-medium leading-tight tracking-[-0.02em] sm:text-[34px]">
                            {username || "Guest"}
                        </span>
                        <span className="mt-0.5 block text-[15px] text-muted-foreground underline underline-offset-[3px]">
                            Change seal
                        </span>
                    </span>
                </button>

                <section aria-label="Start a game">
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-4">
                        <button
                            type="button"
                            disabled={isBusy || isCutOff}
                            aria-describedby={isCutOff ? "friends-offline" : undefined}
                            onClick={() => handleCreateRoom()}
                            className={cn(TILE, "bg-[#c5321f] text-[#fdf8ec]")}
                        >
                            <span className={TILE_LABEL}>
                                Play with
                                <br />
                                friends
                            </span>
                            <TileCards />
                        </button>
                        <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => (isCutOff ? navigate("/offline") : setIsPickingBots(true))}
                            className={cn(TILE, "bg-[#e2a72b] text-[#3b1d08]")}
                        >
                            <span className={TILE_LABEL}>
                                Play
                                <br />
                                bots
                            </span>
                            <img
                                src={`/seals/${BOT_SEAL_ID}.svg`}
                                alt=""
                                className="absolute right-[18px] top-[17px] h-[108px] w-[108px] sm:right-8 sm:top-[30px] sm:h-40 sm:w-40"
                            />
                        </button>
                    </div>
                    {isCutOff ? (
                        <p id="friends-offline" className="mt-3 text-muted-foreground">
                            Playing with friends needs a connection.
                        </p>
                    ) : (
                        <Link
                            to="/offline"
                            className="mt-1 flex min-h-11 w-fit items-center text-[15px] text-muted-foreground underline underline-offset-[3px]"
                        >
                            Play offline
                        </Link>
                    )}
                    {error && (
                        <p role="alert" className="mt-3 text-destructive">
                            {error}
                        </p>
                    )}
                </section>

                <section aria-labelledby="game-review" className="border-t pt-5">
                    <h2 id="game-review" className="text-xl font-medium">
                        Review your moves after every game
                    </h2>
                    <p className="mt-1 max-w-2xl text-muted-foreground">
                        With friends or bots, see what the Expert bot would have played on your turns, and how your
                        choice compares.{" "}
                        <Link to="/game-review" className="underline underline-offset-[3px]">
                            How game review works
                        </Link>
                    </p>
                </section>

                {isCutOff ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t py-5">
                        <p className="text-muted-foreground">
                            {isOnline ? "Can’t reach the server." : "You are offline."} Open rooms show here when you
                            reconnect.
                        </p>
                        {isOnline && (
                            <button type="button" onClick={createNewSession} className={cn(ROW_BUTTON, "bg-card")}>
                                Try again
                            </button>
                        )}
                    </div>
                ) : (
                    <section>
                        <div className="flex items-center justify-between">
                            <h2 className="text-[15px] text-muted-foreground">Open rooms</h2>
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
                                No open rooms. Start one with “Play with friends”.
                            </p>
                        ) : (
                            <ul className="sm:grid sm:grid-cols-2 sm:gap-x-14">{rooms?.map(renderRoom)}</ul>
                        )}
                    </section>
                )}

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
            </div>

            <SealPicker open={isPickingSeal} onOpenChange={setIsPickingSeal} />
            <Dialog open={isPickingBots} onOpenChange={setIsPickingBots}>
                <DialogContent title="How strong?" className={cn(CENTERED_DIALOG, "gap-2")}>
                    {BOT_LEVELS.map(({ value, label }) => (
                        <button
                            key={value}
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCreateRoom({ fillWithBots: value })}
                            className="press h-14 rounded-xl bg-background text-[17px] font-medium disabled:opacity-60"
                        >
                            {label}
                        </button>
                    ))}
                </DialogContent>
            </Dialog>
        </>
    );
};

export default Home;
