import { google } from '@ai-sdk/google';
import { openai } from '@ai-sdk/openai';
import { generateObject } from 'ai';
import { z } from 'zod';

export const maxDuration = 10;

export async function POST(req: Request) {
    const { agentId, agentName, currentRelationship, recentMessages } = await req.json();

    const hasGoogleKey = !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    const hasOpenAIKey = !!process.env.OPENAI_API_KEY;

    // Use fastest model for analysis
    let model;
    if (hasGoogleKey) model = google('gemini-2.0-flash');
    else if (hasOpenAIKey) model = openai('gpt-4o-mini');
    else throw new Error("No API key found.");

    // Build conversation context - only messages involving User
    interface MessageLike { senderId: string; content: string }
    const userMessages = recentMessages
        .filter((m: MessageLike) => m.senderId.startsWith('user'))
        .slice(-3);

    if (userMessages.length === 0) {
        // No user messages to analyze
        return Response.json({
            change: 0,
            reason: 'No user messages to analyze',
            newRelationship: currentRelationship
        });
    }

    const conversationContext = recentMessages
        .slice(-5)
        .map((m: MessageLike) => {
            const isUser = m.senderId.startsWith('user');
            const isThisAgent = m.senderId === agentId;
            const sender = isUser ? 'User' : (isThisAgent ? agentName : 'Other Agent');
            return `${sender}: ${m.content}`;
        })
        .join('\n');

    const prompt = `You are analyzing a conversation to determine how the User's behavior affects their relationship with ${agentName}.

Current relationship score: ${currentRelationship} (range: -100 to +100)
- Negative = hostile/distant
- Zero = neutral/stranger  
- Positive = friendly/intimate

Recent conversation:
${conversationContext}

Analyze the User's LATEST messages specifically toward ${agentName}:

POSITIVE indicators (+1 to +5):
- Compliments, praise, gratitude
- Agreement, support, encouragement
- Jokes, playful banter, affection
- Helping, protecting, caring

NEGATIVE indicators (-1 to -5):
- Insults, rudeness, dismissiveness
- Strong disagreement, hostility
- Ignoring, ghosting, coldness
- Betrayal, lying, hurting feelings

NEUTRAL (0):
- Factual statements
- Questions without emotional context
- Normal conversation

Return the change value (between -5 and +5) and a brief reason.
Be conservative - small changes for normal interactions, larger changes for significant emotional moments.
If the User did not interact directly with ${agentName}, return 0.`;

    try {
        const { object } = await generateObject({
            model,
            schema: z.object({
                change: z.number().min(-10).max(10).describe('How much to change the relationship score'),
                reason: z.string().describe('Brief explanation of why (in Thai)')
            }),
            prompt
        });

        // Clamp to valid range
        const clampedChange = Math.max(-10, Math.min(10, object.change));
        const newRelationship = Math.max(-100, Math.min(100, currentRelationship + clampedChange));

        console.log(`[Relationship] ${agentName}: ${currentRelationship} → ${newRelationship} (${clampedChange > 0 ? '+' : ''}${clampedChange}) | ${object.reason}`);

        return Response.json({
            change: clampedChange,
            reason: object.reason,
            newRelationship
        });
    } catch (error) {
        console.error('[Relationship Analysis Error]', error);
        return Response.json({
            change: 0,
            reason: 'Analysis failed',
            newRelationship: currentRelationship
        });
    }
}
