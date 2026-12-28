import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import GameRoom from "./GameRoom";
import { joinRoom, RoomResponse } from "../services/api";

interface RoomContainerProps {
    username: string;
}

const RoomContainer: React.FC<RoomContainerProps> = ({ username }) => {
    const { roomId } = useParams<{ roomId: string }>();
    const [joinStatus, setJoinStatus] = useState<'loading' | 'success' | 'failed'>('loading');
    const [roomDetails, setRoomDetails] = useState<RoomResponse | null>(null);
    const navigate = useNavigate();

    useEffect(() => {
        const handleJoinRoom = async () => {
            if (!roomId) {
                setJoinStatus('failed');
                return;
            }

            try {
                console.log(`Attempting to join room ${roomId} as ${username}`);
                const joinedRoom = await joinRoom(roomId);

                if (joinedRoom) {
                    setRoomDetails(joinedRoom);
                    setJoinStatus('success');
                    console.log(`Successfully joined room ${roomId}:`, joinedRoom);
                } else {
                    setJoinStatus('failed');
                    console.error(`Failed to join room ${roomId}`);
                }
            } catch (error) {
                console.error("Error joining room:", error);
                setJoinStatus('failed');
            }
        };

        handleJoinRoom();
    }, [roomId, username]);

    // Redirect to home if join failed
    useEffect(() => {
        if (joinStatus === 'failed') {
            const timer = setTimeout(() => {
                navigate("/");
            }, 4000);

            return () => clearTimeout(timer);
        }
    }, [joinStatus, navigate]);

    if (joinStatus === 'loading') {
        return <p className="p-6 text-center text-xl font-medium">Joining the room…</p>;
    }

    if (joinStatus === 'failed') {
        return (
            <div className="mx-auto flex max-w-sm flex-col gap-3 p-6 text-center">
                <h1 className="text-2xl font-medium">Could not join {roomId}</h1>
                <p className="text-muted-foreground">It may be full or closed. Taking you to the open rooms.</p>
                <button
                    type="button"
                    onClick={() => navigate("/")}
                    className="press h-14 rounded-xl bg-primary text-[17px] font-medium text-primary-foreground"
                >
                    See open rooms
                </button>
            </div>
        );
    }

    return roomId ? (
        <GameRoom
            roomId={roomId}
            username={username}
            roomDetails={roomDetails}
        />
    ) : null;
};

export default RoomContainer;
