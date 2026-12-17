import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

interface AutoNotesRequestBody {
  videoId?: string;
  videoTitle?: string;
  topic?: string;
  timestampSeconds?: number;
  difficulty?: 'easy' | 'medium' | 'exam';
  requestedTypes?: string[];
  imageDataUrl?: string;
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 35000,
    },
  });
}

function normalizeStudyPackJson(rawText: string) {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const parsed = JSON.parse(cleaned) as Record<string, unknown>;
  const validTypes = new Set([
    'mcq',
    'numerical',
    'short_answer',
    'true_false',
    'fill_blank',
  ]);
  const validDiff = new Set(['easy', 'medium', 'exam']);

  const hindiNotes = Array.isArray(parsed.hindiNotes)
    ? parsed.hindiNotes.map((n: Record<string, unknown>) => ({
        title: String(n?.title ?? '').trim(),
        hindiText: String(n?.hindiText ?? '').trim(),
        englishText: String(n?.englishText ?? '').trim(),
      }))
    : [];

  const formulas = Array.isArray(parsed.formulas)
    ? parsed.formulas.map((f: Record<string, unknown>) => ({
        title: String(f?.title ?? '').trim(),
        formula: String(f?.formula ?? '').trim(),
        hindiText: String(f?.hindiText ?? '').trim(),
        englishText: String(f?.englishText ?? '').trim(),
      }))
    : [];

  const questions = Array.isArray(parsed.questions)
    ? parsed.questions.map((q: Record<string, unknown>) => {
        const qType = String(q?.questionType ?? 'mcq').trim();
        const diff = String(q?.difficulty ?? 'exam').trim();
        return {
          questionType: validTypes.has(qType) ? qType : 'mcq',
          difficulty: validDiff.has(diff) ? diff : 'exam',
          relatedFormula: String(q?.relatedFormula ?? '').trim(),
          questionText: String(q?.questionText ?? '').trim(),
          options: Array.isArray(q?.options)
            ? q.options.map((o) => String(o).trim()).filter(Boolean)
            : [],
          correctAnswer: String(q?.correctAnswer ?? '').trim(),
          hindiSolution: String(q?.hindiSolution ?? '').trim(),
        };
      })
    : [];

  return {
    topicTitle: String(parsed.topicTitle ?? 'अध्ययन नोट्स (Study Notes)').trim(),
    hindiNotes,
    formulas,
    questions,
  };
}

async function resolveYouTubeOEmbedTitle(videoId: string): Promise<string | null> {
  if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const res = await fetch(oembedUrl, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string; author_name?: string };
    if (data?.title) {
      return data.author_name ? `${data.title} — ${data.author_name}` : data.title;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseImageDataUrl(
  dataUrl: string
): { mimeType: string; base64: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  return {
    mimeType: match[1],
    base64: match[2].replace(/\s+/g, ''),
  };
}

async function createInteractionWithRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('ETIMEDOUT') ||
        msg.includes('ECONNRESET');
      if (!isTransient || attempt === 2) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Gemini API key is invalid or missing permissions. Please check your key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API rate limit reached. Please wait a few seconds and try again.',
    };
  }
  if (raw.includes('400') || raw.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      message:
        'Invalid request payload sent to Gemini. Please try capturing a clearer frame or shorter topic.',
    };
  }
  return {
    status: 502,
    message: raw || 'Failed to generate Hindi notes and formula questions from Gemini.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/auto-notes', async (req: Request, res: Response) => {
    const body = (req.body || {}) as AutoNotesRequestBody;
    const videoId = typeof body.videoId === 'string' ? body.videoId.trim() : '';
    let videoTitle =
      typeof body.videoTitle === 'string' ? body.videoTitle.trim() : '';
    const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
    const difficulty =
      body.difficulty === 'easy' ||
      body.difficulty === 'medium' ||
      body.difficulty === 'exam'
        ? body.difficulty
        : 'exam';
    const timestampSeconds =
      typeof body.timestampSeconds === 'number' && Number.isFinite(body.timestampSeconds)
        ? Math.max(0, Math.floor(body.timestampSeconds))
        : 0;
    const requestedTypes = Array.isArray(body.requestedTypes)
      ? body.requestedTypes.filter((t): t is string => typeof t === 'string')
      : ['mcq', 'numerical', 'short_answer', 'true_false', 'fill_blank'];

    let parsedImage: { mimeType: string; base64: string } | null = null;
    if (typeof body.imageDataUrl === 'string' && body.imageDataUrl.trim()) {
      parsedImage = parseImageDataUrl(body.imageDataUrl.trim());
      if (!parsedImage) {
        res.status(400).json({
          error: 'Invalid image format. Expected PNG or JPEG data URL.',
        });
        return;
      }
    }

    if (
      !parsedImage &&
      !topic &&
      (!videoTitle ||
        videoTitle === 'No video loaded' ||
        videoTitle.startsWith('YouTube Lecture ('))
    ) {
      const oembedTitle = await resolveYouTubeOEmbedTitle(videoId);
      if (oembedTitle) {
        videoTitle = oembedTitle;
      }
    }

    if (!parsedImage && !topic && !videoTitle && !videoId) {
      res.status(400).json({
        error:
          'Load a YouTube video, enter a chapter/topic, or attach a lecture slide image first.',
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable Auto Notes & Formula Maker.',
      });
      return;
    }

    const allowedTypes = ['mcq', 'numerical', 'short_answer', 'true_false', 'fill_blank'];
    const activeTypes = requestedTypes.filter((t) => allowedTypes.includes(t));
    const typesInstruction =
      activeTypes.length === 0 || activeTypes.length >= 4
        ? 'Generate ALL 5 question types: 3 MCQ (4 options A-D), 2 Numerical step-by-step problems based directly on the formulas, 2 Short Answer questions, 1 True/False question, and 1 Fill-in-the-Blank formula recall question.'
        : `Focus on generating questions of type(s): ${activeTypes.join(', ')} (at least 5 questions total).`;

    const difficultyInstruction =
      difficulty === 'easy'
        ? 'Keep questions foundational and concept-building for beginners.'
        : difficulty === 'medium'
          ? 'Keep questions moderate competitive-exam practice level.'
          : 'Make questions Indian competitive exam / board exam level (SSC, UP SI, JEE/NEET/Board style) with realistic values and clear steps.';

    const mm = String(Math.floor(timestampSeconds / 60)).padStart(2, '0');
    const ss = String(timestampSeconds % 60).padStart(2, '0');

    const promptText = [
      `Lecture Title: ${videoTitle || 'Study Lecture'}`,
      videoId ? `YouTube Video ID: ${videoId}` : '',
      `Timestamp Context: ${mm}:${ss}`,
      topic ? `Student Focus / Topic / Raw Content: ${topic}` : '',
      parsedImage
        ? 'An image frame from the lecture video/board is attached. Carefully read all text, equations, diagrams, and formulas visible in the image and base your Hindi notes, extracted formulas, and practice questions directly on it.'
        : 'Base the notes, formulas, and practice questions on the lecture title and topic context.',
      typesInstruction,
      difficultyInstruction,
      'Ensure all Hindi notes, formula explanations, questions, and step-by-step solutions are written in clear, accurate Devanagari Hindi (हिंदी).',
    ]
      .filter(Boolean)
      .join('\n');

    const inputPayload = parsedImage
      ? [
          {
            type: 'image' as const,
            mime_type: parsedImage.mimeType,
            data: parsedImage.base64,
          },
          {
            type: 'text' as const,
            text: promptText,
          },
        ]
      : promptText;

    const systemInstruction = `You are an expert Indian STEM and competitive-exam educator. Return ONLY a valid JSON object matching this exact structure (no markdown fences):
{
  "topicTitle": "Topic title in Hindi and English",
  "hindiNotes": [
    { "title": "Short heading in Hindi", "hindiText": "Clear concise note in Devanagari Hindi", "englishText": "1-line English summary" }
  ],
  "formulas": [
    { "title": "Formula title in Hindi/English", "formula": "Readable formula using Unicode math symbols (×, ÷, ², ³, √, ±, π, θ, Δ, ∑, %)", "hindiText": "Hindi meaning of symbols & when to use", "englishText": "1-line English usage" }
  ],
  "questions": [
    {
      "questionType": "mcq | numerical | short_answer | true_false | fill_blank",
      "difficulty": "easy | medium | exam",
      "relatedFormula": "Formula used",
      "questionText": "Question in clear Devanagari Hindi",
      "options": ["A) ...", "B) ...", "C) ...", "D) ..."] (4 options for mcq, ["सत्य (True)", "असत्य (False)"] for true_false, [] for numerical/short_answer/fill_blank),
      "correctAnswer": "Exact answer",
      "hindiSolution": "Step-by-step solution in Hindi"
    }
  ]
}
Provide 3-4 concise hindiNotes, 2-4 key formulas, and 5-7 practice questions covering the requested types cleanly.`;

    try {
      const interaction = await createInteractionWithRetry(() =>
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: inputPayload,
          system_instruction: systemInstruction,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
          },
          store: false,
        })
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Gemini returned an empty response. Please try again.',
        });
        return;
      }

      const normalized = normalizeStudyPackJson(rawText);
      res.json({ ok: true, data: normalized });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (IS_PRODUCTION) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req: Request, res: Response, next) => {
      try {
        const url = req.originalUrl;
        const template = fs.readFileSync(
          path.resolve(__dirname, 'index.html'),
          'utf-8'
        );
        const html = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Study Player Pro server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
