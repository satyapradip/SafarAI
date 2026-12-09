import { z } from 'zod';
import { config } from '../config/index.js';

/** Only approved travel explanations can leave this boundary. Numbers and claims come from the application. */
const guidance = {
  reach: [
    [
      'Allow for the drive from the route to the charger.',
      'रास्ते से चार्जर तक की दूरी भी ध्यान में रखें।',
    ],
    [
      'Enter your current charge when you replan.',
      'फिर से योजना बनाते समय अभी का बैटरी स्तर भरें।',
    ],
  ],
  bay: [
    [
      'Confirm with the operator before making a detour.',
      'दूसरा रास्ता लेने से पहले ऑपरेटर से पुष्टि करें।',
    ],
    [
      'Check when the operator last reported availability.',
      'देखें कि ऑपरेटर ने आखिरी बार उपलब्धता कब बताई।',
    ],
  ],
  cost: [
    [
      'Use the tariff for the connector you intend to use.',
      'जिस कनेक्टर का उपयोग करेंगे, उसकी दर देखें।',
    ],
    [
      'Enter your own rate in the trip cost calculator.',
      'यात्रा लागत कैलकुलेटर में अपनी दर दर्ज करें।',
    ],
  ],
} as const;
export type GuidanceTopic = keyof typeof guidance;
const selection = z.object({ choice: z.union([z.literal(0), z.literal(1)]) }).strict();

export async function travelGuidance(topic: GuidanceTopic, language: 'en' | 'hi'): Promise<string> {
  const phrases = guidance[topic].map((pair) => pair[language === 'hi' ? 1 : 0]);
  if (config.COPILOT_PROVIDER !== 'mistral' || !config.MISTRAL_API_KEY) return phrases[0];
  try {
    const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
      headers: {
        Authorization: 'Bearer ' + config.MISTRAL_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'mistral-small-latest',
        temperature: 0,
        max_tokens: 20,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Select the clearest next step for a road traveler. Return JSON with a single numeric choice, 0 or 1.',
          },
          { role: 'user', content: JSON.stringify({ topic, language, phrases }) },
        ],
      }),
    });
    if (!response.ok) return phrases[0];
    const envelope = z.object({
      choices: z.array(z.object({ message: z.object({ content: z.string().max(160) }) })).min(1),
    });
    const result = envelope.safeParse(await response.json());
    if (!result.success) return phrases[0];
    const picked = selection.safeParse(JSON.parse(result.data.choices[0].message.content));
    return phrases[picked.success ? picked.data.choice : 0];
  } catch {
    return phrases[0];
  }
}
