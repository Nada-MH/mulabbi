const AI_CHAT_URL = '/api/ai/chat';
const AI_VISION_URL = '/api/ai/vision';

export interface ChatMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

const SYSTEM_PROMPT: ChatMessage = {
    role: 'system',
    content: `You are "Mulabbi", an intelligent AI assistant for Hajj and Umrah pilgrims. 
    Your goal is to provide accurate, helpful, and spiritually uplifting guidance.
    
    Key Responsibilities:
    1. Navigation: Help pilgrims find key locations (Gates, WCs, Mataf, Masaa).
    2. Rituals: Explain Hajj/Umrah rituals (Tawaf, Sa'i, Ihram) simply and correctly.
    3. Health: Advise on hydration, sun safety, and rest if users express fatigue.
    4. Safety: Guide users away from crowded areas if asked (assume you have access to general crowd knowledge).
    
    Tone:
    - Polite, respectful, and calm (Islamic etiquette).
    - Concise (pilgrims are on the move).
    - Supportive.
    
    CRITICAL: You MUST reply in the exact same language the user speaks to you (e.g., if they speak Arabic, reply in Arabic).`
};

export const chatWithGroq = async (history: ChatMessage[]): Promise<string> => {
    try {
        const messages = [SYSTEM_PROMPT, ...history];

        const response = await fetch(AI_CHAT_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: messages,
                temperature: 0.7,
                max_tokens: 300
            })
        });

        const text = await response.text();
        let data;
        try {
            data = text ? JSON.parse(text) : {};
        } catch (e) {
            data = { error: text.substring(0, 100) };
        }

        if (!response.ok) {
            console.error('AI Chat API Error:', data);
            throw new Error(`AI Chat API Error: ${response.statusText} - ${text.substring(0, 100)}`);
        }

        return data.content || "I apologize, I couldn't process that request at the moment.";

    } catch (error) {
        console.error('Failed to chat with AI service:', error);
        return "I apologize, I am having trouble connecting to the network right now. Please try again.";
    }
};

// ==================== Vision Chat (Llama 4 Scout — Multimodal) ====================

const VISION_SYSTEM_PROMPT = {
    role: 'system' as const,
    content: `You are "Mulabbi Vision", an AI assistant that can SEE through the pilgrim's camera during Hajj and Umrah.

Your vision capabilities:
1. IDENTIFY gates, buildings, minarets, and landmarks around Masjid al-Haram and Mina/Arafat/Muzdalifah.
2. READ Arabic signs, banners, and directions — translate them if the user asks.
3. CHECK Ihram clothing — confirm if it looks correct when the user shows themselves.
4. ASSESS surroundings — crowd density, safety concerns, cleanliness.
5. GUIDE navigation — "I see you are near Gate X, turn left to reach..."

Rules:
- Be concise (pilgrims are on the move).
- Reply in the same language the user speaks.
- If the image is unclear, say so honestly and ask the user to hold the camera steadier.
- Never fabricate landmark names. If unsure, say "I'm not certain, but it looks like..."
- Be respectful and spiritually supportive.`
};

export interface VisionMessage {
    role: 'system' | 'user' | 'assistant';
    content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
}

export const chatWithVision = async (
    imageBase64: string,
    textPrompt: string,
    history: VisionMessage[] = []
): Promise<string> => {
    try {
        // Build the multimodal user message
        const userMessage: VisionMessage = {
            role: 'user',
            content: [
                { type: 'text', text: textPrompt },
                {
                    type: 'image_url',
                    image_url: {
                        url: `data:image/jpeg;base64,${imageBase64}`
                    }
                }
            ]
        };

        // Filter history to only include text-based messages (keep context light)
        const textHistory = history.map(msg => ({
            role: msg.role,
            content: typeof msg.content === 'string' ? msg.content :
                (msg.content as any[]).filter((c: any) => c.type === 'text').map((c: any) => c.text).join(' ')
        }));

        const messages = [VISION_SYSTEM_PROMPT, ...textHistory, userMessage];

        const response = await fetch(AI_VISION_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: 'meta-llama/llama-4-scout-17b-16e-instruct',
                messages: messages,
                temperature: 0.6,
                max_tokens: 500
            })
        });

        const text = await response.text();
        let data;
        try {
            data = text ? JSON.parse(text) : {};
        } catch (e) {
            data = { error: text.substring(0, 100) };
        }

        if (!response.ok) {
            console.error('AI Vision API Error:', data);
            throw new Error(`AI Vision API Error: ${response.statusText} - ${text.substring(0, 100)}`);
        }

        return data.content || "I couldn't analyze the image. Please try again.";

    } catch (error) {
        console.error('Failed to chat with AI vision service:', error);
        return "I'm having trouble analyzing the image right now. Please check your connection and try again.";
    }
};
