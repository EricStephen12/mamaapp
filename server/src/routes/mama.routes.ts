import { Router, Request, Response } from 'express';
import { GroqService } from '../services/groq.service.js';

export const mamaRouter = Router();

function safeParseJson<T = any>(raw: string): T | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * POST /api/mama/turn
 * Single unified Living Mama turn endpoint — executes rebuilt character + memory + live-screen prompt
 * and returns structured JSON (spokenReply, mood, actions[], plateCheck, newMemories, styleNoteUpdate).
 */
mamaRouter.post('/turn', async (req: Request, res: Response) => {
  try {
    const { systemPrompt, userPrompt, maxTokens = 360 } = req.body || {};
    if (!systemPrompt || !userPrompt) {
      res.status(400).json({ error: 'systemPrompt and userPrompt are required' });
      return;
    }

    const completion = await GroqService.proxyChatCompletion({
      messages: [
        { role: 'system', content: String(systemPrompt) },
        { role: 'user', content: String(userPrompt) },
      ],
      jsonMode: true,
      temperature: 0.68,
      maxTokens: Math.min(Number(maxTokens) || 360, 600),
      tier: 'fast',
    });

    const content = completion?.choices?.[0]?.message?.content;
    const parsed = typeof content === 'string' ? safeParseJson(content) : null;
    if (!parsed) {
      res.status(502).json({ error: 'Invalid structured Mama turn response' });
      return;
    }

    res.json({ success: true, result: parsed });
  } catch (error) {
    console.error('[API] /api/mama/turn error:', error);
    res.status(500).json({ error: 'Failed to execute Mama turn' });
  }
});

/**
 * POST /api/mama/scan
 * Multimodal Vision Scanner for Plates & Kitchen Ingredients
 */
mamaRouter.post('/scan', async (req: Request, res: Response) => {
  try {
    const { imageBase64, systemPrompt, userPrompt } = req.body || {};
    if (!imageBase64 || !systemPrompt) {
      res.status(400).json({ error: 'imageBase64 and systemPrompt are required' });
      return;
    }
    const dataUrl = String(imageBase64).startsWith('data:')
      ? String(imageBase64)
      : `data:image/jpeg;base64,${imageBase64}`;

    const completion = await GroqService.proxyChatCompletion({
      messages: [
        { role: 'system', content: String(systemPrompt) },
        {
          role: 'user',
          content: [
            { type: 'text', text: String(userPrompt || 'Analyze this food photo.') },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
      jsonMode: true,
      temperature: 0.4,
      maxTokens: 420,
    });

    const content = completion?.choices?.[0]?.message?.content;
    const parsed = typeof content === 'string' ? safeParseJson(content) : null;
    if (!parsed) {
      res.status(502).json({ error: 'Invalid vision scan response' });
      return;
    }

    res.json({ success: true, result: parsed });
  } catch (error) {
    console.error('[API] /api/mama/scan error:', error);
    res.status(500).json({ error: 'Failed to scan food image' });
  }
});
