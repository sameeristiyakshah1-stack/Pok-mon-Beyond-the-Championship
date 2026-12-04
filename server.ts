import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAi(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTtsAi(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VOICE_MAP: Record<string, { voiceName: string; defaultStyle: string }> = {
  kael: {
    voiceName: 'Puck',
    defaultStyle: 'Energetic, warm, inspiring Grand Master mentor',
  },
  tarrin: {
    voiceName: 'Fenrir',
    defaultStyle: 'Steady, seasoned Basalt Stadium Leader',
  },
  marina: {
    voiceName: 'Kore',
    defaultStyle: 'Spirited, sharp-witted Tidecrest Stadium Leader',
  },
  zephyr: {
    voiceName: 'Charon',
    defaultStyle: 'Commanding, bold Skycrown Stadium Leader',
  },
  alder: {
    voiceName: 'Fenrir',
    defaultStyle: 'Wise, welcoming Aurelia creature researcher',
  },
  narrator: {
    voiceName: 'Zephyr',
    defaultStyle: 'Clear, expressive 3D RPG adventure narrator',
  },
};

const LANG_NAME: Record<string, string> = {
  en: 'English',
  ja: 'Japanese',
  es: 'Spanish',
  fr: 'French',
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
        return;
      }

      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const speakerRole = typeof req.body?.speakerRole === 'string' ? req.body.speakerRole : 'kael';
      const styleOverride = typeof req.body?.style === 'string' ? req.body.style.trim() : '';

      if (!rawText || rawText.length > 600) {
        res.status(400).json({ error: 'Text must be between 1 and 600 characters.' });
        return;
      }

      const voiceSpec = VOICE_MAP[speakerRole] ?? VOICE_MAP.narrator;
      const response = await getTtsAi().models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: rawText,
                speechMetadata: {
                  style: styleOverride || voiceSpec.defaultStyle,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voiceSpec.voiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'No audio data returned by TTS model.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voiceName: voiceSpec.voiceName,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'TTS generation failed';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/mentor-dialogue', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
        return;
      }

      const trainerName = String(req.body?.trainerName || 'Challenger').slice(0, 40);
      const zoneName = String(req.body?.zoneName || 'Dawnleaf Village').slice(0, 60);
      const mentorStyle = String(req.body?.mentorStyle || 'harmony').slice(0, 20);
      const badgesCount = Math.max(0, Math.min(4, Number(req.body?.badgesCount || 0)));
      const activeCreature = String(req.body?.activeCreature || 'Sparkit').slice(0, 40);
      const enemyCreature = String(req.body?.enemyCreature || '').slice(0, 40);
      const playerChoice = String(req.body?.playerChoice || '').slice(0, 120);
      const langCode = String(req.body?.language || 'en');
      const languageName = LANG_NAME[langCode] ?? 'English';

      const prompt = [
        `You are Grand Master Kael, reigning Aurelia World Champion, mentoring ${trainerName} across the open-world Aurelia Region.`,
        `Current location: ${zoneName}.`,
        `Apprentice active partner creature: ${activeCreature}.`,
        enemyCreature ? `Opponent creature in battle: ${enemyCreature}.` : '',
        `Apprentice philosophy: ${mentorStyle}. Stadium Badges earned: ${badgesCount}/4.`,
        playerChoice ? `The apprentice just chose: "${playerChoice}". Respond directly to this decision.` : '',
        `Respond strictly in ${languageName}. Keep Kael's voice line punchy, original (never use Nintendo/Pokémon trademarks), and under 32 words.`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await getAi().models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              kaelLine: { type: Type.STRING, description: 'Spoken mentor quote from Grand Master Kael.' },
              tacticalAdvice: { type: Type.STRING, description: 'Short tactical combat tip for the apprentice.' },
              choices: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    style: { type: Type.STRING, description: 'One of instinct, tactics, or harmony.' },
                    outcomeHint: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const text = (response.text ?? '{}').trim();
      const parsed = JSON.parse(text);
      res.json(parsed);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Mentor dialogue generation failed';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pokémon Grand Master Journey server listening on http://localhost:${PORT}`);
  });
}

startServer();
