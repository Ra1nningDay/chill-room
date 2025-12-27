'use client';

import { useState } from 'react';
import { Agent } from '@/lib/types';
import { saveAgents, resetAgents, generateAgentPersona, regenerateAgentPersona } from '@/app/actions';
import { X, Plus, Trash2, Save, RotateCcw, Wand2, Loader2, Sparkles, ChevronDown, ChevronUp, User, Brain } from 'lucide-react';
import { useRouter } from 'next/navigation';

type AgentConfigProps = {
    agents: Agent[];
    isOpen: boolean;
    onClose: () => void;
};

type AgentTab = 'profile' | 'personality';

export default function AgentConfig({ agents: initialAgents, isOpen, onClose }: AgentConfigProps) {
    const [agents, setAgents] = useState<Agent[]>(initialAgents);
    const [isGenerating, setIsGenerating] = useState(false);
    const [showGenModal, setShowGenModal] = useState(false);
    const [genPrompt, setGenPrompt] = useState('');
    const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
    const [editPrompt, setEditPrompt] = useState('');
    const [isRegenerating, setIsRegenerating] = useState(false);
    const [activeTab, setActiveTab] = useState<Record<string, AgentTab>>({});
    const [expandedSections, setExpandedSections] = useState<Record<string, Set<string>>>({});
    const router = useRouter();

    if (!isOpen) return null;

    const getActiveTab = (agentId: string): AgentTab => activeTab[agentId] || 'profile';
    const setAgentTab = (agentId: string, tab: AgentTab) => {
        setActiveTab(prev => ({ ...prev, [agentId]: tab }));
    };

    const toggleSection = (agentId: string, section: string) => {
        setExpandedSections(prev => {
            const agentSections = prev[agentId] || new Set();
            const newSet = new Set(agentSections);
            if (newSet.has(section)) {
                newSet.delete(section);
            } else {
                newSet.add(section);
            }
            return { ...prev, [agentId]: newSet };
        });
    };

    const isSectionExpanded = (agentId: string, section: string) => {
        return expandedSections[agentId]?.has(section) || false;
    };

    const handleSave = async () => {
        await saveAgents(agents);
        router.refresh();
        onClose();
    };

    const handleReset = async () => {
        if (confirm('Reset all agents to default? This cannot be undone.')) {
            const defaults = await resetAgents();
            setAgents(defaults);
        }
    };

    const addAgent = () => {
        const newAgent: Agent = {
            id: `agent-${Date.now()}`,
            name: 'New Agent',
            avatar: '🤖',
            systemPrompt: 'You are a helpful assistant.',
            memories: [],
            color: 'bg-gray-200 text-gray-800'
        };
        setAgents([...agents, newAgent]);
    };

    const handleGenerate = async () => {
        if (!genPrompt.trim()) return;
        setIsGenerating(true);
        try {
            const persona = await generateAgentPersona(genPrompt);
            const newAgent: Agent = {
                id: `agent-${Date.now()}`,
                name: persona.name,
                avatar: persona.avatar,
                systemPrompt: persona.systemPrompt,
                memories: persona.memories,
                dialect: persona.dialect,
                catchphrases: persona.catchphrases,
                likes: persona.likes,
                dislikes: persona.dislikes,
                color: persona.style || 'bg-gray-200 text-gray-800',
                model: 'gpt-4o-mini'
            };
            setAgents([...agents, newAgent]);
            setShowGenModal(false);
            setGenPrompt('');
        } catch (error) {
            console.error("Generation failed", error);
            alert("Failed to generate agent. Please try again.");
        } finally {
            setIsGenerating(false);
        }
    };

    const handleRegenerate = async () => {
        if (!editPrompt.trim() || !editingAgentId) return;
        const agent = agents.find(a => a.id === editingAgentId);
        if (!agent) return;

        setIsRegenerating(true);
        try {
            const persona = await regenerateAgentPersona(
                {
                    name: agent.name,
                    avatar: agent.avatar,
                    systemPrompt: agent.systemPrompt,
                    memories: agent.memories || [],
                    dialect: agent.dialect,
                    catchphrases: agent.catchphrases,
                    likes: agent.likes,
                    dislikes: agent.dislikes,
                    color: agent.color
                },
                editPrompt
            );
            setAgents(agents.map(a => a.id === editingAgentId ? {
                ...a,
                name: persona.name,
                avatar: persona.avatar,
                systemPrompt: persona.systemPrompt,
                memories: persona.memories,
                dialect: persona.dialect,
                catchphrases: persona.catchphrases,
                likes: persona.likes,
                dislikes: persona.dislikes,
                color: persona.style || a.color
            } : a));
            setEditingAgentId(null);
            setEditPrompt('');
        } catch (error) {
            console.error("Regeneration failed", error);
            alert("Failed to regenerate agent. Please try again.");
        } finally {
            setIsRegenerating(false);
        }
    };

    const removeAgent = (id: string) => {
        setAgents(agents.filter(a => a.id !== id));
    };

    const updateAgent = (id: string, field: keyof Agent, value: Agent[keyof Agent]) => {
        setAgents(agents.map(a => a.id === id ? { ...a, [field]: value } : a));
    };

    const updateArrayField = (id: string, field: keyof Agent, text: string) => {
        const items = text.split('\n').filter(line => line.trim() !== '');
        updateAgent(id, field, items);
    };

    // Collapsible Section Component
    const CollapsibleSection = ({ agentId, sectionKey, title, color, children }: {
        agentId: string;
        sectionKey: string;
        title: string;
        color: string;
        children: React.ReactNode;
    }) => {
        const isExpanded = isSectionExpanded(agentId, sectionKey);
        return (
            <div className="border border-gray-200 rounded-lg overflow-hidden">
                <button
                    onClick={() => toggleSection(agentId, sectionKey)}
                    className={`w-full px-3 py-2 flex items-center justify-between text-left text-sm font-medium ${color} hover:opacity-80 transition`}
                >
                    <span>{title}</span>
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
                {isExpanded && (
                    <div className="p-3 bg-white border-t border-gray-100">
                        {children}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col">
                <div className="p-4 border-b flex justify-between items-center bg-gray-50 rounded-t-2xl">
                    <h2 className="text-xl font-bold text-gray-800">Agent Configuration</h2>
                    <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-full transition"><X size={20} /></button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {agents.map((agent) => (
                        <div key={agent.id} className="border border-gray-200 rounded-xl bg-gray-50/50 hover:bg-white transition-colors hover:shadow-sm overflow-hidden">
                            {/* Agent Header - Always visible */}
                            <div className="p-4 flex gap-3 items-center border-b border-gray-100">
                                <div className="w-12 h-12 flex items-center justify-center text-2xl bg-white rounded-full border shadow-sm shrink-0">
                                    {agent.avatar}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="font-bold text-gray-900 truncate">{agent.name}</div>
                                    <div className="text-xs text-gray-500">{agent.model || 'gemini-1.5-flash'}</div>
                                </div>
                                <div className="flex gap-1">
                                    <button
                                        onClick={() => { setEditingAgentId(agent.id); setEditPrompt(''); }}
                                        className="p-2 text-purple-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition"
                                        title="Edit with AI"
                                    >
                                        <Sparkles size={18} />
                                    </button>
                                    <button
                                        onClick={() => removeAgent(agent.id)}
                                        className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                                        title="Delete Agent"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                </div>
                            </div>

                            {/* Tabs */}
                            <div className="flex border-b border-gray-100">
                                <button
                                    onClick={() => setAgentTab(agent.id, 'profile')}
                                    className={`flex-1 py-2 px-4 text-sm font-medium flex items-center justify-center gap-2 transition ${getActiveTab(agent.id) === 'profile'
                                        ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50'
                                        : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                                        }`}
                                >
                                    <User size={16} /> Profile
                                </button>
                                <button
                                    onClick={() => setAgentTab(agent.id, 'personality')}
                                    className={`flex-1 py-2 px-4 text-sm font-medium flex items-center justify-center gap-2 transition ${getActiveTab(agent.id) === 'personality'
                                        ? 'text-purple-600 border-b-2 border-purple-600 bg-purple-50/50'
                                        : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                                        }`}
                                >
                                    <Brain size={16} /> Personality
                                </button>
                            </div>

                            {/* Tab Content */}
                            <div className="p-4">
                                {getActiveTab(agent.id) === 'profile' && (
                                    <div className="space-y-3">
                                        <div className="flex gap-2">
                                            <input
                                                className="flex-1 p-2 border rounded-lg text-sm font-bold text-gray-900"
                                                value={agent.name}
                                                onChange={(e) => updateAgent(agent.id, 'name', e.target.value)}
                                                placeholder="Agent Name"
                                            />
                                            <input
                                                className="w-16 p-2 border rounded-lg text-center text-gray-900"
                                                value={agent.avatar}
                                                onChange={(e) => updateAgent(agent.id, 'avatar', e.target.value)}
                                                placeholder="Emoji"
                                            />
                                        </div>
                                        <select
                                            className="w-full p-2 border rounded-lg text-sm font-medium text-gray-700 bg-white"
                                            value={agent.model || 'gemini-1.5-flash'}
                                            onChange={(e) => updateAgent(agent.id, 'model', e.target.value)}
                                        >
                                            <optgroup label="Google">
                                                <option value="gemini-3-flash">Gemini 3 Flash (New & Fast)</option>
                                                <option value="gemini-3-pro">Gemini 3 Pro (New & Smart)</option>
                                                <option value="gemini-1.5-flash">Gemini 1.5 Flash</option>
                                                <option value="gemini-1.5-pro">Gemini 1.5 Pro</option>
                                            </optgroup>
                                            <optgroup label="OpenAI">
                                                <option value="gpt-5.2">GPT-5.2 (Latest)</option>
                                                <option value="gpt-5.1">GPT-5.1</option>
                                                <option value="gpt-4o">GPT-4o</option>
                                                <option value="gpt-4o-mini">GPT-4o Mini</option>
                                            </optgroup>
                                        </select>
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">System Prompt</label>
                                            <textarea
                                                className="w-full p-2 border rounded-lg text-sm font-mono h-24 text-gray-900"
                                                value={agent.systemPrompt}
                                                onChange={(e) => updateAgent(agent.id, 'systemPrompt', e.target.value)}
                                                placeholder="System Prompt (Personality)"
                                            />
                                        </div>
                                    </div>
                                )}

                                {getActiveTab(agent.id) === 'personality' && (
                                    <div className="space-y-3">
                                        {/* Memories - Always visible */}
                                        <div>
                                            <label className="text-xs font-bold text-yellow-600 uppercase mb-1 block">📝 Memories (One per line)</label>
                                            <textarea
                                                className="w-full p-2 border rounded-lg text-sm h-20 bg-yellow-50/50 text-gray-900"
                                                value={agent.memories ? agent.memories.join('\n') : ''}
                                                onChange={(e) => updateArrayField(agent.id, 'memories', e.target.value)}
                                                placeholder="- Knows about..."
                                            />
                                        </div>

                                        {/* Collapsible: Speaking Style */}
                                        <CollapsibleSection
                                            agentId={agent.id}
                                            sectionKey="dialect"
                                            title="🗣️ Speaking Style / Dialect"
                                            color="bg-gray-100 text-gray-700"
                                        >
                                            <input
                                                className="w-full p-2 border rounded-lg text-sm text-gray-900 bg-white"
                                                value={agent.dialect || ''}
                                                onChange={(e) => updateAgent(agent.id, 'dialect', e.target.value)}
                                                placeholder="e.g. Speaks fast, uses slang, formal tone..."
                                            />
                                        </CollapsibleSection>

                                        {/* Collapsible: Catchphrases */}
                                        <CollapsibleSection
                                            agentId={agent.id}
                                            sectionKey="catchphrases"
                                            title="💬 Catchphrases"
                                            color="bg-purple-100 text-purple-700"
                                        >
                                            <textarea
                                                className="w-full p-2 border rounded-lg text-sm h-20 text-gray-900"
                                                value={agent.catchphrases ? agent.catchphrases.join('\n') : ''}
                                                onChange={(e) => updateArrayField(agent.id, 'catchphrases', e.target.value)}
                                                placeholder="- Bingo!\n- Let's rock!"
                                            />
                                        </CollapsibleSection>

                                        {/* Collapsible: Likes & Dislikes */}
                                        <CollapsibleSection
                                            agentId={agent.id}
                                            sectionKey="preferences"
                                            title="❤️ Likes & ❌ Dislikes"
                                            color="bg-gradient-to-r from-green-100 to-red-100 text-gray-700"
                                        >
                                            <div className="grid grid-cols-2 gap-3">
                                                <div>
                                                    <label className="text-xs font-bold text-green-600 mb-1 block">Likes</label>
                                                    <textarea
                                                        className="w-full p-2 border rounded-lg text-sm h-20 bg-green-50/50 text-gray-900"
                                                        value={agent.likes ? agent.likes.join('\n') : ''}
                                                        onChange={(e) => updateArrayField(agent.id, 'likes', e.target.value)}
                                                        placeholder="- Cats\n- Pizza"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-xs font-bold text-red-600 mb-1 block">Dislikes</label>
                                                    <textarea
                                                        className="w-full p-2 border rounded-lg text-sm h-20 bg-red-50/50 text-gray-900"
                                                        value={agent.dislikes ? agent.dislikes.join('\n') : ''}
                                                        onChange={(e) => updateArrayField(agent.id, 'dislikes', e.target.value)}
                                                        placeholder="- Spiders\n- Waiting"
                                                    />
                                                </div>
                                            </div>
                                        </CollapsibleSection>

                                        {/* Relationship with User */}
                                        <div className="border border-pink-200 rounded-lg p-3 bg-gradient-to-r from-pink-50 to-purple-50">
                                            <label className="text-xs font-bold text-pink-600 uppercase mb-2 flex items-center gap-1 justify-between">
                                                <span>💕 Relationship with You</span>
                                                <span className="text-sm font-mono bg-white px-2 py-0.5 rounded border">
                                                    {agent.userRelationship ?? 0}
                                                </span>
                                            </label>
                                            <input
                                                type="range"
                                                min="-100"
                                                max="100"
                                                step="5"
                                                className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-pink-500"
                                                style={{
                                                    background: `linear-gradient(to right, 
                                                        #ef4444 0%, 
                                                        #f97316 25%, 
                                                        #6b7280 50%, 
                                                        #10b981 75%, 
                                                        #ec4899 100%)`
                                                }}
                                                value={agent.userRelationship ?? 0}
                                                onChange={(e) => updateAgent(agent.id, 'userRelationship', parseInt(e.target.value))}
                                            />
                                            <div className="flex justify-between text-xs text-gray-500 mt-1">
                                                <span>😡 ศัตรู</span>
                                                <span>😐 คนแปลกหน้า</span>
                                                <span>😊 เพื่อน</span>
                                                <span>💕 สนิท</span>
                                            </div>
                                            <p className="text-xs text-gray-500 mt-2 text-center italic">
                                                {(agent.userRelationship ?? 0) <= -75 && "❄️ เย็นชา ก้าวร้าว ไม่ไว้ใจ"}
                                                {(agent.userRelationship ?? 0) > -75 && (agent.userRelationship ?? 0) <= -25 && "😒 ระแวง ไม่เป็นมิตร"}
                                                {(agent.userRelationship ?? 0) > -25 && (agent.userRelationship ?? 0) < 25 && "🤝 สุภาพแต่ห่างเหิน"}
                                                {(agent.userRelationship ?? 0) >= 25 && (agent.userRelationship ?? 0) < 50 && "😊 เป็นมิตร พูดคุยง่าย"}
                                                {(agent.userRelationship ?? 0) >= 50 && (agent.userRelationship ?? 0) < 75 && "💚 สนิทสนม ใช้ชื่อเล่น"}
                                                {(agent.userRelationship ?? 0) >= 75 && "💖 รักใคร่ ห่วงใย เปิดเผย"}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}

                    <div className="flex gap-2">
                        <button onClick={addAgent} className="flex-1 py-3 border-2 border-dashed border-gray-300 rounded-xl text-gray-500 hover:border-blue-400 hover:text-blue-500 transition-colors flex items-center justify-center gap-2">
                            <Plus size={20} /> Add Empty
                        </button>
                        <button onClick={() => setShowGenModal(true)} className="flex-1 py-3 border-2 border-dashed border-purple-300 rounded-xl text-purple-600 hover:border-purple-500 hover:bg-purple-50 transition-colors flex items-center justify-center gap-2 font-medium">
                            <Wand2 size={20} /> Generate w/ AI
                        </button>
                    </div>
                </div>

                {/* Generator Modal Overlay */}
                {showGenModal && (
                    <div className="absolute inset-0 bg-white/90 backdrop-blur-sm z-10 flex items-center justify-center p-6 rounded-2xl">
                        <div className="w-full max-w-md space-y-4">
                            <div className="text-center space-y-2">
                                <div className="w-12 h-12 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mx-auto mb-2">
                                    <Wand2 size={24} />
                                </div>
                                <h3 className="text-lg font-bold text-gray-800">Generate Agent Persona</h3>
                                <p className="text-sm text-gray-500">Describe the character you want (e.g., &quot;A sarcastic robot,&quot; &quot;A wise old wizard,&quot; &quot;A cyberpunk hacker&quot;).</p>
                            </div>
                            <textarea
                                className="w-full p-3 border rounded-xl text-gray-900 focus:ring-2 focus:ring-purple-500 outline-none h-24 resize-none"
                                placeholder="A grumpy pirate captain who loves baking cookies..."
                                value={genPrompt}
                                onChange={(e) => setGenPrompt(e.target.value)}
                                autoFocus
                            />
                            <div className="flex gap-2">
                                <button
                                    onClick={() => setShowGenModal(false)}
                                    className="flex-1 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition"
                                    disabled={isGenerating}
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleGenerate}
                                    disabled={isGenerating || !genPrompt.trim()}
                                    className="flex-1 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    {isGenerating ? <Loader2 size={18} className="animate-spin" /> : <Wand2 size={18} />}
                                    Generate
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Regenerate Agent Modal */}
                {editingAgentId && (
                    <div className="absolute inset-0 bg-white/90 backdrop-blur-sm z-10 flex items-center justify-center p-6 rounded-2xl">
                        <div className="w-full max-w-md space-y-4">
                            <div className="text-center space-y-2">
                                <div className="w-12 h-12 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mx-auto mb-2">
                                    <Sparkles size={24} />
                                </div>
                                <h3 className="text-lg font-bold text-gray-800">Edit Agent with AI</h3>
                                <p className="text-sm text-gray-500">Describe how you want to modify <strong>{agents.find(a => a.id === editingAgentId)?.name}</strong> (e.g., &quot;Make more sarcastic&quot;, &quot;Add Thai language&quot;, &quot;Change to a pirate personality&quot;).</p>
                            </div>
                            <textarea
                                className="w-full p-3 border rounded-xl text-gray-900 focus:ring-2 focus:ring-purple-500 outline-none h-24 resize-none"
                                placeholder="Make them speak in a more casual tone..."
                                value={editPrompt}
                                onChange={(e) => setEditPrompt(e.target.value)}
                                autoFocus
                            />
                            <div className="flex gap-2">
                                <button
                                    onClick={() => { setEditingAgentId(null); setEditPrompt(''); }}
                                    className="flex-1 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition"
                                    disabled={isRegenerating}
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleRegenerate}
                                    disabled={isRegenerating || !editPrompt.trim()}
                                    className="flex-1 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    {isRegenerating ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
                                    Apply Changes
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                <div className="p-4 border-t bg-gray-50 rounded-b-2xl flex justify-between">
                    <button onClick={handleReset} className="flex items-center gap-2 px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors text-sm">
                        <RotateCcw size={16} /> Reset Defaults
                    </button>
                    <div className="flex gap-2">
                        <button onClick={onClose} className="px-6 py-2 text-gray-600 hover:bg-gray-200 rounded-lg transition-colors">Cancel</button>
                        <button onClick={handleSave} className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200">
                            <Save size={18} /> Save Changes
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
