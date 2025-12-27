'use client';

import { useState } from 'react';
import { Agent, WorldSetting } from '@/lib/types';
import { Plus, X } from 'lucide-react';
import { createRoom } from '@/app/actions';
import { DEFAULT_WORLD_SETTING } from '@/lib/constants';

type CreateRoomModalProps = {
    isOpen: boolean;
    agents: Agent[];
    onClose: () => void;
    onRoomCreated: (roomId: string) => void;
};

export default function CreateRoomModal({
    isOpen,
    agents,
    onClose,
    onRoomCreated
}: CreateRoomModalProps) {
    const [roomName, setRoomName] = useState('');
    const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>(agents.map(a => a.id));
    const [isCreating, setIsCreating] = useState(false);

    if (!isOpen) return null;

    const toggleAgent = (agentId: string) => {
        setSelectedAgentIds(prev =>
            prev.includes(agentId)
                ? prev.filter(id => id !== agentId)
                : [...prev, agentId]
        );
    };

    const handleCreate = async () => {
        if (!roomName.trim()) {
            alert('กรุณาใส่ชื่อห้อง');
            return;
        }

        if (selectedAgentIds.length === 0) {
            alert('กรุณาเลือกอย่างน้อย 1 Agent');
            return;
        }

        setIsCreating(true);

        try {
            const newRoom = await createRoom(roomName, selectedAgentIds, DEFAULT_WORLD_SETTING);
            onRoomCreated(newRoom.id);

            // Reset form
            setRoomName('');
            setSelectedAgentIds(agents.map(a => a.id));
            onClose();
        } catch (err) {
            console.error('Failed to create room:', err);
            alert('ไม่สามารถสร้างห้องได้');
        } finally {
            setIsCreating(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
                {/* Header */}
                <div className="flex justify-between items-center p-4 border-b">
                    <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                        <Plus size={20} className="text-purple-500" />
                        Create New Room
                    </h2>
                    <button
                        onClick={onClose}
                        className="p-1 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Form */}
                <div className="p-4 space-y-4">
                    {/* Room Name */}
                    <div>
                        <label className="text-sm font-bold text-gray-600 mb-1 block">
                            Room Name
                        </label>
                        <input
                            type="text"
                            className="w-full p-3 border rounded-lg text-gray-900 focus:ring-2 focus:ring-purple-500 focus:outline-none"
                            placeholder="e.g., The Last Drop, Piltover Cafe..."
                            value={roomName}
                            onChange={e => setRoomName(e.target.value)}
                            autoFocus
                        />
                    </div>

                    {/* Agent Selection */}
                    <div>
                        <label className="text-sm font-bold text-gray-600 mb-2 block">
                            Select Agents ({selectedAgentIds.length} selected)
                        </label>
                        <div className="space-y-2 max-h-48 overflow-y-auto pr-2">
                            {agents.map(agent => (
                                <label
                                    key={agent.id}
                                    className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-all ${selectedAgentIds.includes(agent.id)
                                            ? 'bg-purple-100 border-2 border-purple-300'
                                            : 'bg-gray-50 border-2 border-transparent hover:bg-gray-100'
                                        }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={selectedAgentIds.includes(agent.id)}
                                        onChange={() => toggleAgent(agent.id)}
                                        className="sr-only"
                                    />
                                    <span className="text-2xl">{agent.avatar}</span>
                                    <span className={`font-medium ${selectedAgentIds.includes(agent.id) ? 'text-purple-700' : 'text-gray-700'
                                        }`}>
                                        {agent.name}
                                    </span>
                                    {selectedAgentIds.includes(agent.id) && (
                                        <span className="ml-auto text-purple-500">✓</span>
                                    )}
                                </label>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="flex gap-2 p-4 border-t bg-gray-50 rounded-b-2xl">
                    <button
                        onClick={onClose}
                        disabled={isCreating}
                        className="flex-1 py-2.5 text-gray-600 hover:bg-gray-200 rounded-lg transition"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleCreate}
                        disabled={isCreating || !roomName.trim() || selectedAgentIds.length === 0}
                        className="flex-1 py-2.5 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        {isCreating ? (
                            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                            <>
                                <Plus size={18} />
                                Create Room
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
