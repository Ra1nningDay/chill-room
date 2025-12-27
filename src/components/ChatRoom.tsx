'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Agent, Message, WorldSetting, Room, UserPersona } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Play, Pause, Send, User, Settings, MapPin, ChevronDown, ChevronUp, Globe, Clock, Sparkles, MessageCircle } from 'lucide-react';
import { saveRoomMessage, updateRoom, clearRoomChatHistory, updateAgentRelationship } from '@/app/actions';
import AgentConfig from './AgentConfig';

type ChatRoomProps = {
    roomId: string;
    room: Room;
    agents: Agent[];  // Only agents in this room
    allAgents: Agent[]; // All agents for config
    initialMessages: Message[];
    userPersona: UserPersona | null;
    onRoomUpdate: () => void;
};

type RelationshipNotification = {
    agentName: string;
    change: number;
    reason: string;
} | null;

export default function ChatRoom({ roomId, room, agents, allAgents, initialMessages, userPersona, onRoomUpdate }: ChatRoomProps) {
    const [messages, setMessages] = useState<Message[]>(initialMessages);
    const [isLooping, setIsLooping] = useState(false);
    const [inputValue, setInputValue] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);
    const [showConfig, setShowConfig] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);

    // World Setting State (from room)
    const [worldSetting, setWorldSetting] = useState<WorldSetting>(room.worldSetting);
    const [showWorldSettings, setShowWorldSettings] = useState(false);
    const [tempWorldSetting, setTempWorldSetting] = useState<WorldSetting>(worldSetting);
    const [silenceCount, setSilenceCount] = useState(0);

    // Relationship Notification State
    const [relationshipNotification, setRelationshipNotification] = useState<RelationshipNotification>(null);
    const [agentRelationships, setAgentRelationships] = useState<Record<string, number>>(() => {
        const initial: Record<string, number> = {};
        agents.forEach(a => { initial[a.id] = a.userRelationship ?? 0; });
        return initial;
    });

    // Client-side user ID
    const [userId] = useState(() => {
        if (typeof window !== 'undefined') {
            const stored = localStorage.getItem('chill_user_id');
            if (stored) return stored;
            const newId = 'user-' + Math.random().toString(36).substr(2, 9);
            localStorage.setItem('chill_user_id', newId);
            return newId;
        }
        return 'user-guest';
    });

    // Auto-scroll
    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
        }
    }, [messages, isProcessing]);

    // Update local world setting if room changes
    useEffect(() => {
        if (room?.worldSetting) {
            setWorldSetting(room.worldSetting);
            setTempWorldSetting(room.worldSetting);
        }
    }, [room]);

    // Reset messages when room changes
    useEffect(() => {
        setMessages(initialMessages);
        setIsLooping(false);
    }, [roomId, initialMessages]);

    const handleWorldSettingSave = async (clearHistory = false) => {
        await updateRoom(roomId, { worldSetting: tempWorldSetting });
        setWorldSetting(tempWorldSetting);
        setShowWorldSettings(false);
        onRoomUpdate();

        if (clearHistory) {
            await clearRoomChatHistory(roomId);
            setMessages([]);
            setIsLooping(false);
        }
    };

    // Main Loop Trigger
    const triggerNextAgentCallback = useCallback(async () => {
        await triggerNextAgent();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [agents, agentRelationships, messages, roomId, silenceCount, userPersona, worldSetting]);

    useEffect(() => {
        if (!isLooping || isProcessing) return;

        // Optional: Safety pause if too many messages
        if (messages.length > 50 && isLooping) {
            setIsLooping(false);
            return;
        }

        const delay = Math.floor(Math.random() * (7000 - 3000 + 1)) + 3000;
        const timer = setTimeout(async () => {
            await triggerNextAgentCallback();
        }, delay);

        return () => clearTimeout(timer);
    }, [isLooping, messages, isProcessing, triggerNextAgentCallback]);

    const triggerNextAgent = async () => {
        setIsProcessing(true);

        try {
            // Ask orchestrator who should speak next
            const orchResponse = await fetch('/api/orchestrate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    messages,
                    agents,
                    worldSetting
                }),
            });

            const { nextSpeakerId, reason } = await orchResponse.json();
            console.log(`[Orchestrator] Next: ${nextSpeakerId} | Reason: ${reason}`);

            // If no one should speak, pause the loop
            if (nextSpeakerId === 'none') {
                console.log('[Orchestrator] Pausing loop - waiting for user');
                setIsLooping(false);
                setIsProcessing(false);
                return;
            }

            // Find the selected agent
            const agent = agents.find(a => a.id === nextSpeakerId);
            if (!agent) {
                console.error('[Orchestrator] Agent not found:', nextSpeakerId);
                setIsProcessing(false);
                return;
            }

            // Optimistic UI: Prepare placeholder
            const messageId = Date.now().toString();
            const newMessage: Message = {
                id: messageId,
                senderId: agent.id,
                content: '',
                timestamp: Date.now()
            };

            setMessages(prev => [...prev, newMessage]);

            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    messages: messages.map(m => {
                        const isMe = m.senderId === agent.id;
                        const senderAgent = agents.find(a => a.id === m.senderId);
                        const senderName = senderAgent ? senderAgent.name : 'User';

                        return {
                            role: isMe ? 'assistant' : 'user',
                            content: isMe ? m.content : `${senderName}: ${m.content}`
                        };
                    }),
                    agent,
                    allAgents: agents,
                    worldSetting,
                    userPersona
                }),
            });

            if (!response.body) throw new Error("No body");

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let done = false;
            let accumulatedContent = '';

            while (!done) {
                const { value, done: doneReading } = await reader.read();
                done = doneReading;
                if (value) {
                    const chunkValue = decoder.decode(value, { stream: !done });
                    accumulatedContent += chunkValue;

                    setMessages(prev => prev.map(m =>
                        m.id === messageId ? { ...m, content: accumulatedContent } : m
                    ));
                }
            }

            // check for silence token
            if (accumulatedContent.trim().includes('[SILENCE]') || accumulatedContent.trim().includes('[เงียบ]')) {
                console.log(`Agent ${agent.name} chose silence.`);
                setMessages(prev => prev.filter(m => m.id !== messageId));
                setSilenceCount(prev => prev + 1);

                if (silenceCount >= 1) {
                    setIsLooping(false);
                    setSilenceCount(0);
                }
                setIsProcessing(false);
                return;
            }

            setSilenceCount(0);

            // Finalize and Save
            const finalMessage = { ...newMessage, content: accumulatedContent };
            await saveRoomMessage(roomId, finalMessage);

            // Analyze relationship change (don't block on this)
            try {
                const allMsgs = [...messages, finalMessage];
                const analyzeResponse = await fetch('/api/analyze-relationship', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        agentId: agent.id,
                        agentName: agent.name,
                        currentRelationship: agentRelationships[agent.id] ?? 0,
                        recentMessages: allMsgs.slice(-5)
                    })
                });

                const { change, reason, newRelationship } = await analyzeResponse.json();

                if (change !== 0) {
                    // Update local state
                    setAgentRelationships(prev => ({ ...prev, [agent.id]: newRelationship }));

                    // Save to server
                    await updateAgentRelationship(agent.id, newRelationship);

                    // Show notification
                    setRelationshipNotification({
                        agentName: agent.name,
                        change,
                        reason
                    });

                    // Auto-hide notification after 3 seconds
                    setTimeout(() => setRelationshipNotification(null), 3000);
                }
            } catch (analyzeErr) {
                console.error('Relationship analysis failed:', analyzeErr);
            }

        } catch (err) {
            console.error("Loop error:", err);
            setIsLooping(false);
        } finally {
            setIsProcessing(false);
        }
    };

    const handleUserSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!inputValue.trim()) return;

        const userMsg: Message = {
            id: Date.now().toString(),
            senderId: userId,
            content: inputValue,
            timestamp: Date.now()
        };

        setMessages(prev => [...prev, userMsg]);
        setInputValue('');
        await saveRoomMessage(roomId, userMsg);

        setSilenceCount(0);
        if (!isLooping) {
            setIsLooping(true);
        }
    };

    // Build setting summary for header
    const settingSummary = [
        worldSetting.location,
        worldSetting.event
    ].filter(Boolean).join(' • ') || worldSetting.world || 'No setting configured';

    return (
        <div className="flex flex-col h-screen max-w-4xl mx-auto p-4 bg-gray-50 h-full relative">
            {/* Relationship Change Notification */}
            {relationshipNotification && (
                <div className={cn(
                    "absolute top-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full shadow-lg animate-bounce",
                    relationshipNotification.change > 0
                        ? "bg-gradient-to-r from-pink-500 to-purple-500 text-white"
                        : "bg-gradient-to-r from-gray-600 to-gray-800 text-white"
                )}>
                    <div className="flex items-center gap-2 text-sm font-medium">
                        <span>{relationshipNotification.change > 0 ? '💕' : '💔'}</span>
                        <span>{relationshipNotification.agentName}</span>
                        <span className="font-bold">
                            {relationshipNotification.change > 0 ? '+' : ''}{relationshipNotification.change}
                        </span>
                        <span className="opacity-75 text-xs">• {relationshipNotification.reason}</span>
                    </div>
                </div>
            )}
            {/* Header */}
            <div className="mb-4 p-4 bg-white rounded-xl shadow-sm border border-gray-100">
                <div className="flex justify-between items-center">
                    <div className="flex-1">
                        <h1 className="text-xl font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">Chill Room</h1>
                        <button
                            onClick={() => { setTempWorldSetting(worldSetting); setShowWorldSettings(!showWorldSettings); }}
                            className="flex items-center gap-2 group mt-1 text-sm text-gray-500 hover:text-gray-700 transition"
                        >
                            <MapPin size={14} className="text-gray-400" />
                            <span className="truncate max-w-xs">{settingSummary}</span>
                            {showWorldSettings ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={() => setShowConfig(true)}
                            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-all"
                        >
                            <Settings size={20} />
                        </button>
                        <button
                            onClick={() => setIsLooping(!isLooping)}
                            disabled={isProcessing}
                            className={cn(
                                "flex items-center gap-2 px-4 py-2 rounded-full font-medium transition-all",
                                isLooping
                                    ? "bg-red-100 text-red-600 hover:bg-red-200"
                                    : "bg-green-100 text-green-600 hover:bg-green-200",
                                isProcessing && "opacity-50 cursor-not-allowed"
                            )}
                        >
                            {isLooping ? <><Pause size={18} /> Stop Loop</> : <><Play size={18} /> Start Loop</>}
                        </button>
                    </div>
                </div>

                {/* World Setting Editor (Collapsible) */}
                {showWorldSettings && (
                    <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase mb-1 flex items-center gap-1">
                                    <Globe size={12} /> Universe / World
                                </label>
                                <input
                                    className="w-full p-2 border rounded-lg text-sm text-gray-900"
                                    value={tempWorldSetting.world}
                                    onChange={e => setTempWorldSetting({ ...tempWorldSetting, world: e.target.value })}
                                    placeholder="e.g. Arcane / Runeterra"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase mb-1 flex items-center gap-1">
                                    <Clock size={12} /> Era / Timeline
                                </label>
                                <input
                                    className="w-full p-2 border rounded-lg text-sm text-gray-900"
                                    value={tempWorldSetting.era}
                                    onChange={e => setTempWorldSetting({ ...tempWorldSetting, era: e.target.value })}
                                    placeholder="e.g. หลัง Season 1 - 5 ปีต่อมา"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase mb-1 flex items-center gap-1">
                                    <MapPin size={12} /> Location
                                </label>
                                <input
                                    className="w-full p-2 border rounded-lg text-sm text-gray-900"
                                    value={tempWorldSetting.location}
                                    onChange={e => setTempWorldSetting({ ...tempWorldSetting, location: e.target.value })}
                                    placeholder="e.g. The Last Drop - บาร์ลับใน Zaun"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase mb-1 flex items-center gap-1">
                                    <Sparkles size={12} /> Event / Situation
                                </label>
                                <input
                                    className="w-full p-2 border rounded-lg text-sm text-gray-900"
                                    value={tempWorldSetting.event}
                                    onChange={e => setTempWorldSetting({ ...tempWorldSetting, event: e.target.value })}
                                    placeholder="e.g. ซ่อนตัวจาก Enforcers"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase mb-1">🌙 Mood / Atmosphere</label>
                                <input
                                    className="w-full p-2 border rounded-lg text-sm text-gray-900"
                                    value={tempWorldSetting.mood}
                                    onChange={e => setTempWorldSetting({ ...tempWorldSetting, mood: e.target.value })}
                                    placeholder="e.g. ตึงเครียด มืดมน มีความหวังริบหรี่"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase mb-1 flex items-center gap-1">
                                    <MessageCircle size={12} /> Topic (Optional)
                                </label>
                                <input
                                    className="w-full p-2 border rounded-lg text-sm text-gray-900"
                                    value={tempWorldSetting.topic}
                                    onChange={e => setTempWorldSetting({ ...tempWorldSetting, topic: e.target.value })}
                                    placeholder="e.g. ความสัมพันธ์พี่น้อง"
                                />
                            </div>
                        </div>
                        <div className="flex gap-2 justify-end pt-2">
                            <button
                                onClick={() => setShowWorldSettings(false)}
                                className="px-3 py-1.5 text-sm text-gray-500 hover:text-gray-700"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => handleWorldSettingSave(false)}
                                className="px-3 py-1.5 text-sm bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200"
                            >
                                Save
                            </button>
                            <button
                                onClick={() => {
                                    if (confirm('Clear chat history and start a new scene?')) {
                                        handleWorldSettingSave(true);
                                    }
                                }}
                                className="px-3 py-1.5 text-sm bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200"
                            >
                                Save & New Scene
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Chat Area */}
            <div className="flex-1 overflow-y-auto mb-4 space-y-4 p-4 scroll-smooth" ref={scrollRef}>
                {messages.length === 0 && (
                    <div className="text-center text-gray-400 mt-20 space-y-2">
                        <p className="font-medium text-gray-600">🎭 Scene Ready</p>
                        <p className="text-sm">{worldSetting.location || worldSetting.world || 'Set up your world and start the loop!'}</p>
                        {worldSetting.event && <p className="text-xs text-gray-500">Situation: {worldSetting.event}</p>}
                    </div>
                )}
                {messages.map((m) => {
                    const agent = agents.find(a => a.id === m.senderId);
                    const isUser = !agent;

                    return (
                        <div key={m.id} className={cn("flex gap-3", isUser ? "flex-row-reverse" : "flex-row")}>
                            <div className={cn(
                                "w-8 h-8 rounded-full flex items-center justify-center text-lg shadow-sm border border-white shrink-0",
                                agent?.color || "bg-blue-100 text-blue-600"
                            )}>
                                {isUser ? <User size={16} /> : agent?.avatar}
                            </div>
                            <div className={cn(
                                "max-w-[80%] p-3 rounded-2xl text-sm shadow-sm",
                                isUser
                                    ? "bg-blue-600 text-white rounded-tr-none"
                                    : "bg-white text-gray-800 border border-gray-100 rounded-tl-none"
                            )}>
                                <div className={cn("font-bold text-xs mb-1 opacity-50", isUser ? "text-blue-100" : "text-gray-500")}>
                                    {isUser ? 'You' : agent?.name}
                                </div>
                                <div className="whitespace-pre-wrap leading-relaxed">
                                    {m.content.split(/(\*[^*]+\*)/g).map((part, i) =>
                                        part.startsWith('*') && part.endsWith('*') ? (
                                            <span key={i} className="italic text-gray-500">{part}</span>
                                        ) : (
                                            <span key={i}>{part}</span>
                                        )
                                    )}
                                </div>
                            </div>
                        </div>
                    )
                })}
                {isProcessing && !messages.some(m => m.content === '' && m.senderId !== userId) && (
                    <div className="flex gap-2 items-center text-gray-400 text-xs ml-12">
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" />
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:0.2s]" />
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:0.4s]" />
                    </div>
                )}
            </div>

            {/* Input Area */}
            <form
                onSubmit={handleUserSubmit}
                className="flex gap-2 p-2 bg-white rounded-xl shadow-sm border border-gray-100"
            >
                <input
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder="Join the conversation... "
                    className="flex-1 px-4 py-2 bg-gray-50 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all text-gray-900 placeholder:text-gray-400"
                />
                <button
                    type="submit"
                    disabled={!inputValue.trim()}
                    className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <Send size={20} />
                </button>
            </form>

            <AgentConfig agents={allAgents} isOpen={showConfig} onClose={() => setShowConfig(false)} />
        </div>
    );
}
