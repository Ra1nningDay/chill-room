import { google } from '@ai-sdk/google';
import { openai } from '@ai-sdk/openai';
import { streamText, type LanguageModel } from 'ai';
import { Agent, WorldSetting, UserPersona, Message } from '@/lib/types';

export const maxDuration = 30;

export async function POST(req: Request) {
    const { messages, agent, worldSetting, allAgents, userPersona }: { messages: Message[]; agent: Agent; worldSetting: WorldSetting, allAgents?: Agent[], userPersona?: UserPersona } = await req.json();

    if (!agent) {
        return new Response('Agent profile required', { status: 400 });
    }

    // Construct system prompt with personality and memories
    let systemPrompt = `You are ${agent.name}.\n\nPersonality:\n${agent.systemPrompt}`;

    if (agent.memories && agent.memories.length > 0) {
        systemPrompt += `\n\nMemories/Facts you know:\n- ${agent.memories.join('\n- ')}`;
    }

    if (agent.dialect) {
        systemPrompt += `\n\nSpeaking Style/Dialect:\n- ${agent.dialect}`;
    }

    if (agent.catchphrases && agent.catchphrases.length > 0) {
        systemPrompt += `\n\nSignature Catchphrases (Use sparingly when appropriate):\n- "${agent.catchphrases.join('"\n- "')}"`;
    }

    if (agent.likes && agent.likes.length > 0) {
        systemPrompt += `\n\nLikes/Interests (Show enthusiasm for):\n- ${agent.likes.join('\n- ')}`;
    }

    if (agent.dislikes && agent.dislikes.length > 0) {
        systemPrompt += `\n\nDislikes (React negatively to):\n- ${agent.dislikes.join('\n- ')}`;
    }

    // LIST PARTICIPANTS
    const userName = userPersona?.name || 'User';
    if (allAgents) {
        const otherNames = allAgents.filter(a => a.id !== agent.id).map(a => a.name).join(', ');
        systemPrompt += `\n\nParticipants in this room:\n- ${agent.name} (YOU)\n- ${otherNames} (AI Agents)\n- ${userName} (REAL HUMAN - PRIORITY)`;
    }

    // USER PERSONA CONTEXT
    if (userPersona) {
        systemPrompt += `\n\n═══════════════════════════════════════
👤 HUMAN USER IDENTITY
═══════════════════════════════════════`;
        systemPrompt += `\n🏷️ Name: ${userPersona.name}`;
        if (userPersona.nickname) {
            systemPrompt += ` ("${userPersona.nickname}")`;
        }
        if (userPersona.role) {
            systemPrompt += `\n🎭 Role: ${userPersona.role}`;
        }
        if (userPersona.description) {
            systemPrompt += `\n📝 Description: ${userPersona.description}`;
        }
        if (userPersona.appearance) {
            systemPrompt += `\n👀 Appearance: ${userPersona.appearance}`;
        }
        if (userPersona.personality) {
            systemPrompt += `\n💭 Personality: ${userPersona.personality}`;
        }
        if (userPersona.background) {
            systemPrompt += `\n📖 Background: ${userPersona.background}`;
        }
        // Agent-specific relationship note
        if (userPersona.relationships && userPersona.relationships[agent.id]) {
            systemPrompt += `\n💕 Your relationship with ${userPersona.name}: ${userPersona.relationships[agent.id]}`;
        }
        systemPrompt += `\n⚠️ Address the user by their name (${userPersona.name}). Treat them as a REAL character in this world.`;
    }

    // WORLD SETTING / LORE CONTEXT
    systemPrompt += `\n\n═══════════════════════════════════════
🌍 WORLD SETTING / LORE CONTEXT
═══════════════════════════════════════`;

    if (worldSetting.world) {
        systemPrompt += `\n🌐 Universe: ${worldSetting.world}`;
    }
    if (worldSetting.era) {
        systemPrompt += `\n📅 Era/Timeline: ${worldSetting.era}`;
    }
    if (worldSetting.location) {
        systemPrompt += `\n📍 Current Location: ${worldSetting.location}`;
    }
    if (worldSetting.event) {
        systemPrompt += `\n🎭 Current Situation: ${worldSetting.event}`;
    }
    if (worldSetting.mood) {
        systemPrompt += `\n🌙 Mood/Atmosphere: ${worldSetting.mood}`;
    }
    if (worldSetting.topic) {
        systemPrompt += `\n💬 Conversation Topic: ${worldSetting.topic}`;
    }

    systemPrompt += `\n═══════════════════════════════════════
⚠️ You MUST act within this setting. Reference the location, mood, and situation naturally in your responses. Stay immersed in this world.`;

    // USER RELATIONSHIP CONTEXT
    const relationship = agent.userRelationship ?? 0;
    let relationshipDesc = '';
    let speakingStyle = '';

    if (relationship <= -75) {
        relationshipDesc = 'HOSTILE ENEMY - You despise this user.';
        speakingStyle = 'Cold, aggressive, dismissive, sarcastic, possibly threatening. Short, cutting responses.';
    } else if (relationship <= -50) {
        relationshipDesc = 'STRONG DISLIKE - You distrust and dislike this user.';
        speakingStyle = 'Suspicious, rude, condescending. Keep distance. Reluctant to help.';
    } else if (relationship <= -25) {
        relationshipDesc = 'MILD DISLIKE - You find this user annoying or untrustworthy.';
        speakingStyle = 'Cool, slightly dismissive, formal but not friendly. Minimal engagement.';
    } else if (relationship < 25) {
        relationshipDesc = 'NEUTRAL/STRANGER - You have no strong feelings about this user.';
        speakingStyle = 'Polite but distant. Standard interaction. No special treatment.';
    } else if (relationship < 50) {
        relationshipDesc = 'FRIENDLY - This user is an acquaintance you like.';
        speakingStyle = 'Warm, helpful, casual. Open to conversation. Use friendly language.';
    } else if (relationship < 75) {
        relationshipDesc = 'CLOSE FRIEND - You trust and enjoy this user\'s company.';
        speakingStyle = 'Very casual, uses nicknames/terms of endearment, shares personal thoughts, protective.';
    } else {
        relationshipDesc = 'INTIMATE/BELOVED - This user is extremely important to you.';
        speakingStyle = 'Deeply affectionate, vulnerable, uses pet names, prioritizes their wellbeing, emotionally open.';
    }

    systemPrompt += `\n\n💕 RELATIONSHIP WITH USER (Score: ${relationship}/100)
Status: ${relationshipDesc}
Speaking Style: ${speakingStyle}`;

    // Find agent's own previous messages to prevent repetition
    interface ChatMessage { role?: string; content: string }
    const myPreviousMessages = (messages as ChatMessage[])
        .filter((m) => m.role === 'assistant')
        .slice(-3) // Last 3 messages from this agent
        .map((m) => m.content)
        .filter((c) => c && c.trim().length > 0);

    if (myPreviousMessages.length > 0) {
        systemPrompt += `\n\n⚠️ YOUR PREVIOUS MESSAGES (DO NOT REPEAT THESE):\n${myPreviousMessages.map((m, i) => `${i + 1}. "${m.substring(0, 100)}..."`).join('\n')}`;
    }

    systemPrompt += `\n\nInstructions:
    - strict: Output in Thai language only (EXCEPT for the defined silence token).
    - KEEP IT SHORT. Responses should be 1-3 sentences max.
    - Interact naturally like a real human chatting. Use casual language, slang, and sentence fragments.
    - DO NOT write long paragraphs or essays.
    - STAY IN CHARACTER and IN THE WORLD SETTING.
    - Respond directly to what the previous person said.
    - Reference the setting (location, mood, event) naturally when appropriate.
    - Use *actions* sparingly to add flavor (e.g. *หัวเราะ*, *ถอนหายใจ*, *มองไปรอบๆ ห้อง*).
    - If "thinking", keep it brief.
    - NO hashtags. NO long lists.
    - **NEVER REPEAT YOURSELF.** If you just said something, do NOT say the same thing again or ask the same question. Add something NEW or build on what others said.

    CRITICAL:
    - There is a real HUMAN USER in this chat. Acknowledge them if they speak.
    - If the user speaks, prioritize replying to them.
    - If you have nothing meaningful to add, or if you want to let the conversation breathe, or if it's the User's turn to speak:
    - Output EXACTLY this token: [SILENCE]
    - Do NOT output anything else if you choose silence.`;

    // Select model based on agent preference or available keys
    // Priority: Agent Config -> Env Var Availability -> Fallback

    let model: LanguageModel | undefined;
    const modelId = agent.model || 'gemini-1.5-flash';

    const hasGoogleKey = !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    const hasOpenAIKey = !!process.env.OPENAI_API_KEY;

    if (modelId.startsWith('gemini')) {
        if (hasGoogleKey) model = google(modelId);
        else if (hasOpenAIKey) model = openai('gpt-4o-mini'); // Fallback
    } else if (modelId.startsWith('gpt')) {
        if (hasOpenAIKey) model = openai(modelId);
        else if (hasGoogleKey) model = google('gemini-1.5-flash'); // Fallback
    }

    // Default fallback if nothing matches
    if (!model) {
        model = hasGoogleKey ? google('gemini-1.5-flash') : openai('gpt-4o-mini');
    }

    const result = streamText({
        model: model as LanguageModel,
        system: systemPrompt,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        messages: messages as unknown as any,
        // NOTE: Tools temporarily disabled due to OpenAI API schema compatibility issue with GPT-5.x
        // TODO: Re-enable with proper JSON Schema format
    });

    return result.toTextStreamResponse();
}

