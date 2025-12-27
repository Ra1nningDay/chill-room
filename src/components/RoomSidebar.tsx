'use client';

import { useState } from 'react';
import { Room, Agent } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Plus, Trash2, MessageSquare, Users } from 'lucide-react';
import { deleteRoom } from '@/app/actions';

type RoomSidebarProps = {
    rooms: Room[];
    agents: Agent[];
    currentRoomId: string;
    onSelectRoom: (roomId: string) => void;
    onCreateRoom: () => void;
    onRoomsChange: () => void;
};

export default function RoomSidebar({
    rooms,
    agents,
    currentRoomId,
    onSelectRoom,
    onCreateRoom,
    onRoomsChange
}: RoomSidebarProps) {
    const [deletingRoomId, setDeletingRoomId] = useState<string | null>(null);

    const handleDeleteRoom = async (roomId: string, e: React.MouseEvent) => {
        e.stopPropagation();

        if (rooms.length <= 1) {
            alert('ต้องมีอย่างน้อย 1 ห้อง!');
            return;
        }

        if (!confirm('ลบห้องนี้? ประวัติแชททั้งหมดจะหายไป')) return;

        setDeletingRoomId(roomId);
        await deleteRoom(roomId);

        // If deleting current room, switch to first available room
        if (roomId === currentRoomId) {
            const remainingRooms = rooms.filter(r => r.id !== roomId);
            if (remainingRooms.length > 0) {
                onSelectRoom(remainingRooms[0].id);
            }
        }

        onRoomsChange();
        setDeletingRoomId(null);
    };

    const getAgentAvatars = (agentIds: string[]) => {
        return agentIds
            .map(id => agents.find(a => a.id === id)?.avatar)
            .filter(Boolean)
            .slice(0, 4)
            .join(' ');
    };

    return (
        <div className="w-64 bg-white border-r border-gray-200 flex flex-col h-full">
            {/* Header */}
            <div className="p-4 border-b border-gray-100">
                <h2 className="font-bold text-gray-800 flex items-center gap-2">
                    <MessageSquare size={18} className="text-purple-500" />
                    Rooms
                </h2>
            </div>

            {/* Room List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {rooms.map(room => (
                    <div
                        key={room.id}
                        onClick={() => onSelectRoom(room.id)}
                        className={cn(
                            "p-3 rounded-lg cursor-pointer transition-all group",
                            room.id === currentRoomId
                                ? "bg-purple-100 border-2 border-purple-300"
                                : "hover:bg-gray-100 border-2 border-transparent"
                        )}
                    >
                        <div className="flex justify-between items-start">
                            <div className="flex-1 min-w-0">
                                <p className={cn(
                                    "font-medium truncate",
                                    room.id === currentRoomId ? "text-purple-700" : "text-gray-800"
                                )}>
                                    📍 {room.name}
                                </p>
                                <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                                    <span>{getAgentAvatars(room.agentIds)}</span>
                                    {room.agentIds.length > 4 && (
                                        <span className="text-gray-400">+{room.agentIds.length - 4}</span>
                                    )}
                                </p>
                            </div>

                            {/* Delete button */}
                            <button
                                onClick={(e) => handleDeleteRoom(room.id, e)}
                                disabled={deletingRoomId === room.id}
                                className={cn(
                                    "p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity",
                                    "text-gray-400 hover:text-red-500 hover:bg-red-50",
                                    deletingRoomId === room.id && "animate-pulse"
                                )}
                            >
                                <Trash2 size={14} />
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            {/* Create Room Button */}
            <div className="p-3 border-t border-gray-100">
                <button
                    onClick={onCreateRoom}
                    className="w-full py-2.5 px-3 border-2 border-dashed border-purple-300 rounded-lg text-purple-600 hover:bg-purple-50 hover:border-purple-400 transition-all flex items-center justify-center gap-2 font-medium text-sm"
                >
                    <Plus size={18} />
                    New Room
                </button>
            </div>
        </div>
    );
}
