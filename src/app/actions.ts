'use server';

import fs from 'fs/promises';
import path from 'path';
import { Message, Agent, WorldSetting, Room, UserPersona } from '@/lib/types';
import { DEFAULT_AGENTS, DEFAULT_WORLD_SETTING, INITIAL_TOPIC } from '@/lib/constants';
import { generateObject } from 'ai';
import { z } from 'zod';
import { google } from '@ai-sdk/google';
import { openai } from '@ai-sdk/openai';

const DATA_DIR = path.join(process.cwd(), 'data');
const CHAT_HISTORY_FILE = path.join(DATA_DIR, 'chat_history.json'); // Legacy
const AGENTS_FILE = path.join(DATA_DIR, 'agents.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json'); // Legacy
const ROOMS_FILE = path.join(DATA_DIR, 'rooms.json');
const ROOMS_DIR = path.join(DATA_DIR, 'rooms');
const USER_FILE = path.join(DATA_DIR, 'user.json');

const DEFAULT_USER_PERSONA: UserPersona = {
    name: 'User',
    avatar: '👤',
    description: 'ตัวละครหลักของเรื่อง - มนุษย์จริงที่เข้าร่วมในบทสนทนา',
};

// Ensure data directory exists
async function ensureDataDir() {
    try {
        await fs.access(DATA_DIR);
    } catch {
        await fs.mkdir(DATA_DIR, { recursive: true });
    }
}

// Ensure rooms directory exists
async function ensureRoomsDir() {
    try {
        await fs.access(ROOMS_DIR);
    } catch {
        await fs.mkdir(ROOMS_DIR, { recursive: true });
    }
}

// Ensure files exist with default data
export async function ensureFiles() {
    await ensureDataDir();
    try {
        await fs.access(CHAT_HISTORY_FILE);
    } catch {
        await fs.writeFile(CHAT_HISTORY_FILE, JSON.stringify([], null, 2));
    }
    try {
        await fs.access(AGENTS_FILE);
    } catch {
        await fs.writeFile(AGENTS_FILE, JSON.stringify(DEFAULT_AGENTS, null, 2));
    }
    try {
        await fs.access(CONFIG_FILE);
    } catch {
        await fs.writeFile(CONFIG_FILE, JSON.stringify({ worldSetting: DEFAULT_WORLD_SETTING }, null, 2));
    }
}

export async function getChatHistory(): Promise<Message[]> {
    await ensureFiles();
    const data = await fs.readFile(CHAT_HISTORY_FILE, 'utf-8');
    return JSON.parse(data);
}

export async function saveMessage(message: Message) {
    await ensureFiles();
    const history = await getChatHistory();
    history.push(message);
    // Keep only last 100 messages for file size sanity
    const trimmedHistory = history.slice(-100);
    await fs.writeFile(CHAT_HISTORY_FILE, JSON.stringify(trimmedHistory, null, 2));
    return trimmedHistory;
}

export async function clearChatHistory() {
    await ensureFiles();
    await fs.writeFile(CHAT_HISTORY_FILE, JSON.stringify([], null, 2));
}

// Unified Agent Management
export async function getAgents(): Promise<Agent[]> {
    await ensureFiles();
    try {
        const data = await fs.readFile(AGENTS_FILE, 'utf-8');
        return JSON.parse(data);
    } catch {
        return DEFAULT_AGENTS;
    }
}

export async function saveAgents(agents: Agent[]) {
    await ensureFiles();
    await fs.writeFile(AGENTS_FILE, JSON.stringify(agents, null, 2));
}

export async function resetAgents() {
    await saveAgents(DEFAULT_AGENTS);
    return DEFAULT_AGENTS;
}

export async function addAgentMemory(agentId: string, memory: string) {
    await ensureFiles();
    const agents = await getAgents();
    const agentIndex = agents.findIndex(a => a.id === agentId);

    if (agentIndex !== -1) {
        if (!agents[agentIndex].memories) {
            agents[agentIndex].memories = [];
        }
        // Avoid duplicates
        if (!agents[agentIndex].memories.includes(memory)) {
            agents[agentIndex].memories.push(memory);
            await saveAgents(agents);
            return { success: true, message: "Memory saved." };
        }
        return { success: true, message: "Memory already exists." };
    }
    return { success: false, message: "Agent not found." };
}

export async function updateAgentRelationship(agentId: string, newRelationship: number) {
    await ensureFiles();
    const agents = await getAgents();
    const agentIndex = agents.findIndex(a => a.id === agentId);

    if (agentIndex !== -1) {
        // Clamp to valid range
        const clampedValue = Math.max(-100, Math.min(100, newRelationship));
        agents[agentIndex].userRelationship = clampedValue;
        await saveAgents(agents);
        return { success: true, newRelationship: clampedValue };
    }
    return { success: false, newRelationship: newRelationship };
}

// ═══════════════════════════════════════════════════════════════
// USER PERSONA MANAGEMENT
// ═══════════════════════════════════════════════════════════════

export async function getUserPersona(): Promise<UserPersona> {
    await ensureDataDir();
    try {
        const data = await fs.readFile(USER_FILE, 'utf-8');
        return JSON.parse(data);
    } catch {
        return DEFAULT_USER_PERSONA;
    }
}

export async function saveUserPersona(persona: UserPersona): Promise<void> {
    await ensureDataDir();
    await fs.writeFile(USER_FILE, JSON.stringify(persona, null, 2));
}

// ═══════════════════════════════════════════════════════════════
// ROOM MANAGEMENT
// ═══════════════════════════════════════════════════════════════

// Get all rooms (with auto-migration from legacy data)
export async function getRooms(): Promise<Room[]> {
    await ensureDataDir();
    await ensureRoomsDir();

    try {
        await fs.access(ROOMS_FILE);
        const data = await fs.readFile(ROOMS_FILE, 'utf-8');
        return JSON.parse(data);
    } catch {
        // First time: Migrate from legacy data
        console.log('[Rooms] Migrating from legacy data...');

        // Get legacy world setting
        let worldSetting = DEFAULT_WORLD_SETTING;
        try {
            const configData = await fs.readFile(CONFIG_FILE, 'utf-8');
            const config = JSON.parse(configData);
            if (config.worldSetting) {
                worldSetting = config.worldSetting;
            } else if (config.topic) {
                worldSetting = { ...DEFAULT_WORLD_SETTING, topic: config.topic };
            }
        } catch { }

        // Get all agent IDs
        const agents = await getAgents();
        const agentIds = agents.map(a => a.id);

        // Create default room
        const defaultRoom: Room = {
            id: 'room-default',
            name: 'The Last Drop',
            worldSetting,
            agentIds,
            createdAt: Date.now(),
            lastMessageAt: Date.now()
        };

        // Migrate legacy chat history
        try {
            const chatData = await fs.readFile(CHAT_HISTORY_FILE, 'utf-8');
            const messages = JSON.parse(chatData);
            if (messages.length > 0) {
                const roomDir = path.join(ROOMS_DIR, defaultRoom.id);
                await fs.mkdir(roomDir, { recursive: true });
                await fs.writeFile(path.join(roomDir, 'history.json'), JSON.stringify(messages, null, 2));
            }
        } catch { }

        // Save rooms file
        await fs.writeFile(ROOMS_FILE, JSON.stringify([defaultRoom], null, 2));
        console.log('[Rooms] Migration complete!');

        return [defaultRoom];
    }
}

export async function getRoom(roomId: string): Promise<Room | null> {
    const rooms = await getRooms();
    return rooms.find(r => r.id === roomId) || null;
}

export async function createRoom(name: string, agentIds: string[], worldSetting?: WorldSetting): Promise<Room> {
    await ensureRoomsDir();
    const rooms = await getRooms();

    const newRoom: Room = {
        id: 'room-' + Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
        name,
        worldSetting: worldSetting || DEFAULT_WORLD_SETTING,
        agentIds,
        createdAt: Date.now(),
        lastMessageAt: Date.now()
    };

    // Create room directory
    const roomDir = path.join(ROOMS_DIR, newRoom.id);
    await fs.mkdir(roomDir, { recursive: true });
    await fs.writeFile(path.join(roomDir, 'history.json'), JSON.stringify([], null, 2));

    // Save to rooms list
    rooms.push(newRoom);
    await fs.writeFile(ROOMS_FILE, JSON.stringify(rooms, null, 2));

    return newRoom;
}

export async function updateRoom(roomId: string, updates: Partial<Room>): Promise<Room | null> {
    const rooms = await getRooms();
    const roomIndex = rooms.findIndex(r => r.id === roomId);

    if (roomIndex === -1) return null;

    rooms[roomIndex] = { ...rooms[roomIndex], ...updates };
    await fs.writeFile(ROOMS_FILE, JSON.stringify(rooms, null, 2));

    return rooms[roomIndex];
}

export async function deleteRoom(roomId: string): Promise<boolean> {
    const rooms = await getRooms();
    const filteredRooms = rooms.filter(r => r.id !== roomId);

    if (filteredRooms.length === rooms.length) return false;

    // Delete room directory
    try {
        const roomDir = path.join(ROOMS_DIR, roomId);
        await fs.rm(roomDir, { recursive: true, force: true });
    } catch { }

    await fs.writeFile(ROOMS_FILE, JSON.stringify(filteredRooms, null, 2));
    return true;
}

// ═══════════════════════════════════════════════════════════════
// ROOM-SPECIFIC CHAT HISTORY
// ═══════════════════════════════════════════════════════════════

export async function getRoomChatHistory(roomId: string): Promise<Message[]> {
    await ensureRoomsDir();
    const historyFile = path.join(ROOMS_DIR, roomId, 'history.json');

    try {
        const data = await fs.readFile(historyFile, 'utf-8');
        return JSON.parse(data);
    } catch {
        return [];
    }
}

export async function saveRoomMessage(roomId: string, message: Message): Promise<Message[]> {
    await ensureRoomsDir();
    const roomDir = path.join(ROOMS_DIR, roomId);
    const historyFile = path.join(roomDir, 'history.json');

    // Ensure room directory exists
    try {
        await fs.access(roomDir);
    } catch {
        await fs.mkdir(roomDir, { recursive: true });
    }

    const history = await getRoomChatHistory(roomId);
    history.push(message);
    const trimmedHistory = history.slice(-100);

    await fs.writeFile(historyFile, JSON.stringify(trimmedHistory, null, 2));

    // Update room's lastMessageAt
    await updateRoom(roomId, { lastMessageAt: Date.now() });

    return trimmedHistory;
}

export async function clearRoomChatHistory(roomId: string): Promise<void> {
    await ensureRoomsDir();
    const historyFile = path.join(ROOMS_DIR, roomId, 'history.json');

    try {
        await fs.writeFile(historyFile, JSON.stringify([], null, 2));
    } catch { }
}

// ═══════════════════════════════════════════════════════════════
// LEGACY WORLD SETTING (kept for backwards compatibility)
// ═══════════════════════════════════════════════════════════════

export async function getWorldSetting(): Promise<WorldSetting> {
    await ensureFiles();
    try {
        const data = await fs.readFile(CONFIG_FILE, 'utf-8');
        const config = JSON.parse(data);
        if (config.topic && !config.worldSetting) {
            return { ...DEFAULT_WORLD_SETTING, topic: config.topic };
        }
        return config.worldSetting || DEFAULT_WORLD_SETTING;
    } catch {
        return DEFAULT_WORLD_SETTING;
    }
}

export async function saveWorldSetting(worldSetting: WorldSetting) {
    await ensureFiles();
    let config = {};
    try {
        const data = await fs.readFile(CONFIG_FILE, 'utf-8');
        config = JSON.parse(data);
    } catch { }

    await fs.writeFile(CONFIG_FILE, JSON.stringify({ ...config, worldSetting }, null, 2));
}

export async function resetWorldSetting() {
    await saveWorldSetting(DEFAULT_WORLD_SETTING);
    return DEFAULT_WORLD_SETTING;
}


// Legacy support for getTopic
export async function getTopic(): Promise<string> {
    const worldSetting = await getWorldSetting();
    return worldSetting.topic || '';
}

export async function saveTopic(topic: string) {
    const worldSetting = await getWorldSetting();
    await saveWorldSetting({ ...worldSetting, topic });
}

export async function resetTopic() {
    const worldSetting = await getWorldSetting();
    await saveWorldSetting({ ...worldSetting, topic: '' });
    return '';
}


export async function generateAgentPersona(description: string) {
    const hasGoogleKey = !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    const hasOpenAIKey = !!process.env.OPENAI_API_KEY;

    let model;
    if (hasGoogleKey) model = google('gemini-1.5-flash');
    else if (hasOpenAIKey) model = openai('gpt-5.2');
    else throw new Error("No API key found for generation.");

    const { object } = await generateObject({
        model,
        schema: z.object({
            name: z.string(),
            avatar: z.string().describe("Emoji representing the character"),
            systemPrompt: z.string().describe("A short, 2-3 sentence personality description for the system prompt."),
            memories: z.array(z.string()).describe("3-5 short, interesting facts or backstory items."),
            dialect: z.string().describe("Description of how they speak (accent, speed, slang, tone)."),
            catchphrases: z.array(z.string()).describe("3-5 signature phrases or quotes they use."),
            likes: z.array(z.string()).describe("3-5 things they love or are enthusiastic about."),
            dislikes: z.array(z.string()).describe("3-5 things they hate or react negatively to."),
            style: z.string().describe("Tailwind CSS class for background and text color suitable for the character. e.g. 'bg-red-100 text-red-700'. Use light backgrounds (100) and dark text (700 or 800).")
        }),
        prompt: `Generate a chat agent persona based on this description: "${description}".
        The systemPrompt should be concise but expressive.
        The avatar MUST be a single emoji.
        The style MUST be valid Tailwind classes for a light theme tag (bg-color-100 text-color-700).`
    });

    return object;
}

export async function regenerateAgentPersona(existingAgent: { name: string; avatar: string; systemPrompt: string; memories: string[]; dialect?: string; catchphrases?: string[]; likes?: string[]; dislikes?: string[]; color?: string }, modificationPrompt: string) {
    const hasGoogleKey = !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    const hasOpenAIKey = !!process.env.OPENAI_API_KEY;

    let model;
    if (hasGoogleKey) model = google('gemini-1.5-flash');
    else if (hasOpenAIKey) model = openai('gpt-5.2');
    else throw new Error("No API key found for generation.");

    const { object } = await generateObject({
        model,
        schema: z.object({
            name: z.string(),
            avatar: z.string().describe("Emoji representing the character"),
            systemPrompt: z.string().describe("A short, 2-3 sentence personality description for the system prompt."),
            memories: z.array(z.string()).describe("3-5 short, interesting facts or backstory items."),
            dialect: z.string().describe("Description of how they speak (accent, speed, slang, tone)."),
            catchphrases: z.array(z.string()).describe("3-5 signature phrases or quotes they use."),
            likes: z.array(z.string()).describe("3-5 things they love or are enthusiastic about."),
            dislikes: z.array(z.string()).describe("3-5 things they hate or react negatively to."),
            style: z.string().describe("Tailwind CSS class for background and text color suitable for the character. e.g. 'bg-red-100 text-red-700'. Use light backgrounds (100) and dark text (700 or 800).")
        }),
        prompt: `You are editing an existing chat agent persona. Here is the current persona:

Name: ${existingAgent.name}
Avatar: ${existingAgent.avatar}
System Prompt: ${existingAgent.systemPrompt}
Memories:
${existingAgent.memories.map(m => `- ${m}`).join('\n')}
Dialect: ${existingAgent.dialect || 'Standard'}
Catchphrases:
${(existingAgent.catchphrases || []).map(c => `- ${c}`).join('\n')}
Likes:
${(existingAgent.likes || []).map(l => `- ${l}`).join('\n')}
Dislikes:
${(existingAgent.dislikes || []).map(d => `- ${d}`).join('\n')}
Style: ${existingAgent.color || 'bg-gray-200 text-gray-800'}

The user wants to modify this persona with the following instruction: "${modificationPrompt}"

Generate an updated persona based on this modification request. Keep elements that weren't specifically requested to change.
The systemPrompt should be concise but expressive.
The avatar MUST be a single emoji.
The style MUST be valid Tailwind classes for a light theme tag (bg-color-100 text-color-700).`
    });

    return object;
}
