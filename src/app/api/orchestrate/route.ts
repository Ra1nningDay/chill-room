import { google } from '@ai-sdk/google';
import { openai } from '@ai-sdk/openai';
import { generateObject } from 'ai';
import { z } from 'zod';
import { Agent, WorldSetting, Message } from '@/lib/types';

export const maxDuration = 15;

export async function POST(req: Request) {
    const { messages, agents, worldSetting }: { messages: Message[]; agents: Agent[]; worldSetting: WorldSetting } = await req.json();

    const hasGoogleKey = !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    const hasOpenAIKey = !!process.env.OPENAI_API_KEY;

    // Use a fast, cheap model for orchestration
    let model;
    if (hasGoogleKey) model = google('gemini-2.0-flash');
    else if (hasOpenAIKey) model = openai('gpt-5.2');
    else throw new Error("No API key found.");

    // Get last 10 messages for context
    const recentMessages = messages.slice(-10);

    // Build context string
    const conversationContext = recentMessages.map(m => {
        const sender = agents.find(a => a.id === m.senderId);
        const name = sender?.name || (m.senderId.startsWith('user') ? 'User' : 'Unknown');
        return `${name}: ${m.content}`;
    }).join('\n');

    // Find the last speaker (for context)
    const lastAgentMessage = [...recentMessages].reverse().find(m => agents.some(a => a.id === m.senderId));
    const lastSpeakerId = lastAgentMessage?.senderId || null;
    const lastSpeakerName = lastSpeakerId ? agents.find(a => a.id === lastSpeakerId)?.name : null;

    const agentNames = agents.map(a => a.name).join(', ');
    const agentIds = agents.map(a => ({ id: a.id, name: a.name }));

    // Build world setting context
    const settingContext = [
        worldSetting.world && `World: ${worldSetting.world}`,
        worldSetting.location && `Location: ${worldSetting.location}`,
        worldSetting.event && `Situation: ${worldSetting.event}`,
        worldSetting.topic && `Topic: ${worldSetting.topic}`
    ].filter(Boolean).join(' | ');

    const prompt = `You are a conversation orchestrator for a roleplay group chat.

SETTING: ${settingContext || 'General conversation'}

Participants (AI Agents): ${agentNames}
There is also a real human "User" in this chat.

Recent conversation:
${conversationContext || '(No messages yet)'}

LAST AGENT WHO SPOKE: ${lastSpeakerName || 'None'}

RULES:
1. If someone was directly addressed by name (e.g., "Jinx ว่าไง"), that person should respond.
2. If the conversation has a natural pause or is waiting for user input, return "none".
3. If agents have been talking for 3+ messages without User input, return "none" to pause.
4. If the User just spoke, pick the most relevant agent to respond.
5. The same agent CAN speak twice if it makes sense (e.g., continuing their thought, responding to someone).
6. Prefer variety - if possible, let someone else speak to keep the conversation dynamic.
7. Consider the setting/situation - who would naturally speak or react in this context?

Return the agent ID or "none". Be decisive, pick only ONE.

Available agent IDs: ${JSON.stringify(agentIds)}`;

    try {
        const { object } = await generateObject({
            model,
            schema: z.object({
                nextSpeakerId: z.string().describe('The agent ID who should speak next, or "none" if no one should speak'),
                reason: z.string().describe('Brief reason for this choice (for debugging)')
            }),
            prompt
        });

        console.log(`[Orchestrator] Next: ${object.nextSpeakerId} | Reason: ${object.reason}`);
        return Response.json(object);
    } catch (error) {
        console.error('[Orchestrator Error]', error);
        // Fallback to random agent
        const randomAgent = agents[Math.floor(Math.random() * agents.length)];
        return Response.json({ nextSpeakerId: randomAgent.id, reason: 'Fallback random' });
    }
}

