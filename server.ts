import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/generate-template', async (req, res) => {
    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!rawPrompt) {
      res.status(400).json({ error: 'Please enter a video topic prompt.' });
      return;
    }
    if (rawPrompt.length > 400) {
      res.status(400).json({ error: 'Topic prompt must be 400 characters or fewer.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate AI templates.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate a complete 3D comparison video template configuration modeled after Real Data Comparison videos for the topic: "${rawPrompt}".
Rules:
1. Choose the best theme ("cash" for net worth/wealth/salaries, "mosaic" for social media followers/views/subscribers with distinct vivid accentColor hex per item, "marble" for historical figures/empires, "trophy" for sports championships/World Cups/awards, "skyscraper" for buildings/heights/cities, "cyber" for gaming/AI/tech, "gold" for luxury/box office), cameraLayout ("linear" | "singleRow" | "zigzag" | "serpentine" | "arc" — use "linear" for 10-per-row columns or "singleRow" for all pillars in one line), and scaleCurve ("linear" for realistic proportional height on cash/wealth/heights, or "power" | "log").
2. Provide 10 to 18 items sorted strictly from SMALLEST value to LARGEST value. Include trophyCount (1 to 5) on items when theme is "trophy".
3. Add punchy uppercase 1-line callouts on 3 to 4 standout entries and optional subBadge (e.g. "158M FOLLOWERS") on 2 entries.
4. Provide realistic scaleIntro comparison labels (smallValue/smallLabel vs largeValue/largeLabel) and a spotlight trivia card.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              watermark: { type: Type.STRING },
              theme: { type: Type.STRING },
              cameraLayout: { type: Type.STRING },
              scaleCurve: { type: Type.STRING },
              secondsPerItem: { type: Type.NUMBER },
              unitPrefix: { type: Type.STRING },
              unitSuffix: { type: Type.STRING },
              ctaPrompt: { type: Type.STRING },
              scaleIntro: {
                type: Type.OBJECT,
                properties: {
                  enabled: { type: Type.BOOLEAN },
                  smallValue: { type: Type.STRING },
                  smallLabel: { type: Type.STRING },
                  smallDimLength: { type: Type.STRING },
                  smallDimWidth: { type: Type.STRING },
                  largeValue: { type: Type.STRING },
                  largeLabel: { type: Type.STRING },
                  largeDimLength: { type: Type.STRING },
                  largeDimHeight: { type: Type.STRING },
                },
                required: [
                  'enabled',
                  'smallValue',
                  'smallLabel',
                  'smallDimLength',
                  'smallDimWidth',
                  'largeValue',
                  'largeLabel',
                  'largeDimLength',
                  'largeDimHeight',
                ],
              },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    country: { type: Type.STRING },
                    value: { type: Type.NUMBER },
                    accentColor: { type: Type.STRING },
                    callout: { type: Type.STRING },
                    subBadge: { type: Type.STRING },
                    trophyCount: { type: Type.INTEGER },
                  },
                  required: ['name', 'country', 'value', 'accentColor'],
                },
              },
              spotlight: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  fact: { type: Type.STRING },
                  meta: { type: Type.STRING },
                  statLabel: { type: Type.STRING },
                  statStart: { type: Type.NUMBER },
                  statEnd: { type: Type.NUMBER },
                  statSuffix: { type: Type.STRING },
                },
                required: ['name', 'fact', 'meta', 'statLabel', 'statStart', 'statEnd', 'statSuffix'],
              },
            },
            required: [
              'title',
              'watermark',
              'theme',
              'cameraLayout',
              'scaleCurve',
              'secondsPerItem',
              'unitPrefix',
              'unitSuffix',
              'ctaPrompt',
              'scaleIntro',
              'items',
              'spotlight',
            ],
          },
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Model returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const validThemes = new Set([
        'cash',
        'mosaic',
        'marble',
        'trophy',
        'skyscraper',
        'cyber',
        'gold',
      ]);
      const validLayouts = new Set(['linear', 'singleRow', 'zigzag', 'arc', 'serpentine']);
      const validCurves = new Set(['power', 'linear', 'log']);

      parsed.watermark = 'Pixel AniStudio';
      parsed.theme = validThemes.has(parsed.theme) ? parsed.theme : 'cash';
      parsed.cameraLayout = validLayouts.has(parsed.cameraLayout) ? parsed.cameraLayout : 'linear';
      parsed.scaleCurve = validCurves.has(parsed.scaleCurve) ? parsed.scaleCurve : 'power';
      parsed.secondsPerItem = Math.max(1.2, Math.min(8.0, Number(parsed.secondsPerItem) || 3.2));

      if (Array.isArray(parsed.items)) {
        parsed.items.sort((a: { value: number }, b: { value: number }) => a.value - b.value);
      }

      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate template.';
      res.status(500).json({ error: message });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: 'custom',
    });

    if (disableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res
          .status(200)
          .set({ 'Content-Type': 'application/javascript; charset=utf-8' })
          .end(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  if (typeof document === 'undefined') return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }

    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(indexPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        if (disableHmr) {
          html = html.replace(
            /<script\s+type="module"\s+src="\/@vite\/client"><\/script>\s*/gi,
            ''
          );
        }
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
