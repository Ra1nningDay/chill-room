'use client';

import { useState, useEffect } from 'react';
import { Room, Agent, Message, UserPersona } from '@/lib/types';
import RoomSidebar from './RoomSidebar';
import ChatRoom from './ChatRoom';
import CreateRoomModal from './CreateRoomModal';
import { getRooms, getAgents, getRoomChatHistory, getRoom, getUserPersona } from '@/app/actions';

type HomeClientProps = {
    initialRooms: Room[];
    initialAgents: Agent[];
    initialRoomId: string;
    initialMessages: Message[];
};

export default function HomeClient({
    initialRooms,
    initialAgents,
    initialRoomId,
    initialMessages
}: HomeClientProps) {
    const [rooms, setRooms] = useState<Room[]>(initialRooms);
    const [agents, setAgents] = useState<Agent[]>(initialAgents);
    const [currentRoomId, setCurrentRoomId] = useState<string>(initialRoomId);
    const [currentRoom, setCurrentRoom] = useState<Room | null>(initialRooms.find(r => r.id === initialRoomId) || null);
    const [messages, setMessages] = useState<Message[]>(initialMessages);
    const [userPersona, setUserPersona] = useState<UserPersona | null>(null);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    // Fetch user persona on mount
    useEffect(() => {
        getUserPersona().then(setUserPersona);
    }, []);

    // Get agents for current room
    const roomAgents = currentRoom
        ? agents.filter(a => currentRoom.agentIds.includes(a.id))
        : [];

    // Refresh data from server
    const refreshData = async () => {
        const [newRooms, newAgents] = await Promise.all([
            getRooms(),
            getAgents()
        ]);
        setRooms(newRooms);
        setAgents(newAgents);
    };

    // Handle room selection
    const handleSelectRoom = async (roomId: string) => {
        if (roomId === currentRoomId) return;

        setIsLoading(true);
        try {
            const [room, history] = await Promise.all([
                getRoom(roomId),
                getRoomChatHistory(roomId)
            ]);

            if (room) {
                setCurrentRoomId(roomId);
                setCurrentRoom(room);
                setMessages(history);
            }
        } catch (err) {
            console.error('Failed to load room:', err);
        } finally {
            setIsLoading(false);
        }
    };

    // Handle room created
    const handleRoomCreated = async (roomId: string) => {
        await refreshData();
        await handleSelectRoom(roomId);
    };

    // Handle rooms change (delete)
    const handleRoomsChange = async () => {
        await refreshData();

        // If current room was deleted, switch to first available
        const newRooms = await getRooms();
        if (!newRooms.find(r => r.id === currentRoomId)) {
            if (newRooms.length > 0) {
                await handleSelectRoom(newRooms[0].id);
            }
        }
    };

    // Handle room update (world setting changed)
    const handleRoomUpdate = async () => {
        await refreshData();
        const room = await getRoom(currentRoomId);
        if (room) setCurrentRoom(room);
    };

    if (!currentRoom) {
        return (
            <div className="flex items-center justify-center h-screen">
                <div className="text-gray-500">Loading...</div>
            </div>
        );
    }

    return (
        <div className="flex h-screen">
            {/* Sidebar */}
            <RoomSidebar
                rooms={rooms}
                agents={agents}
                currentRoomId={currentRoomId}
                onSelectRoom={handleSelectRoom}
                onCreateRoom={() => setShowCreateModal(true)}
                onRoomsChange={handleRoomsChange}
            />

            {/* Main Chat Area */}
            <div className="flex-1 relative">
                {isLoading && (
                    <div className="absolute inset-0 bg-white/80 flex items-center justify-center z-10">
                        <div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin" />
                    </div>
                )}
                <ChatRoom
                    key={currentRoomId}
                    roomId={currentRoomId}
                    room={currentRoom}
                    agents={roomAgents}
                    allAgents={agents}
                    initialMessages={messages}
                    userPersona={userPersona}
                    onRoomUpdate={handleRoomUpdate}
                />
            </div>

            {/* Create Room Modal */}
            <CreateRoomModal
                isOpen={showCreateModal}
                agents={agents}
                onClose={() => setShowCreateModal(false)}
                onRoomCreated={handleRoomCreated}
            />
        </div>
    );
}
