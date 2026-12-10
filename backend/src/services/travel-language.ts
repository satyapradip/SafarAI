import { textProviderAttempts, requestModelJson } from '../providers/text-model.js';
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
  if (config.COPILOT_PROVIDER === 'local') return phrases[0];
  for (const { provider, timeoutMs } of textProviderAttempts(3000)) {
    try {
      const result = await requestModelJson(provider,
        'Select the clearest next step for a road traveler. Return JSON with a single numeric choice, 0 or 1.',
        JSON.stringify({ topic, language, phrases }), { temperature: 0, maxTokens: 20, timeoutMs });
      const picked = selection.safeParse(result.json);
      if (picked.success) return phrases[picked.data.choice];
    } catch {
      // An unavailable provider or invalid envelope cannot change the travel facts.
    }
  }
  return phrases[0];
}
