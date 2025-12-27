export type Agent = {
  id: string;
  name: string;
  avatar: string; // URL or emoji
  systemPrompt: string;
  memories: string[]; // List of facts/memories specific to this agent
  color?: string; // Optional accent color for UI
  model?: 'gemini-1.5-flash' | 'gemini-1.5-pro' | 'gpt-4o-mini' | 'gpt-4o' | 'gpt-5.1' | 'gpt-5.2' | 'gemini-3-flash' | 'gemini-3-pro';
  dialect?: string; // Speaking style/accent
  catchphrases?: string[]; // Signature phrases
  likes?: string[]; // Things the agent loves
  dislikes?: string[]; // Things the agent hates
  userRelationship?: number; // -100 (enemy) to +100 (intimate) - affects speaking style
};

export type Message = {
  id: string;
  senderId: string; // 'user' | agent.id
  content: string;
  timestamp: number;
};

export type WorldSetting = {
  world: string;      // Universe/World (e.g., "Arcane / Runeterra")
  era: string;        // Timeline (e.g., "หลัง Season 1 - 5 ปีต่อมา")
  location: string;   // Place (e.g., "The Last Drop - Zaun")
  event: string;      // Situation (e.g., "ซ่อนตัวจาก Enforcers")
  mood: string;       // Atmosphere (e.g., "ตึงเครียด มืดมน")
  topic: string;      // Conversation topic (optional)
};

export type UserPersona = {
  name: string;           // User's display name
  nickname?: string;      // Nickname/alias
  avatar?: string;        // Emoji or avatar
  description: string;    // Brief character description
  appearance?: string;    // Physical appearance
  personality?: string;   // Personality traits
  background?: string;    // Character backstory
  role?: string;          // Role in the world (e.g., "Zaun urchin", "S.T.A.R.S. consultant")
  secrets?: string[];     // Things only the user knows
  relationships?: { [agentId: string]: string }; // Custom relationship notes per agent
};

export type Room = {
  id: string;
  name: string;
  worldSetting: WorldSetting;
  agentIds: string[];          // Which agents are in this room
  createdAt: number;
  lastMessageAt: number;
};

export type ChatState = {
  isPlaying: boolean;
  worldSetting: WorldSetting;
  turnCount: number;
  maxTurns: number;
};

export type AgentConfig = {
  agents: Agent[];
  worldSetting: WorldSetting;
};

