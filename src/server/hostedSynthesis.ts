// Future edition integration only. The Lite server never imports this module.
import type { Express } from 'express';
import { GoogleGenAI, Type } from '@google/genai';

const HOSTED_SYNTHESIS_ENABLED = process.env.ENZIME_ENABLE_HOSTED_SYNTHESIS === 'true';
const HOSTED_MODEL = process.env.ENZIME_HOSTED_MODEL || 'gemini-4-hydrogen';
const HOSTED_COST_PLUS_MULTIPLIER = Math.max(
  1.15,
  Number(process.env.ENZIME_HOSTED_COST_PLUS_MULTIPLIER || 1.35)
);

// Upstream provider rates (USD per 1M tokens) used for transparent full cost-plus billing
const MODEL_TOKEN_RATES_USD_PER_1M: Record<string, { input: number; output: number }> = {
  'gemini-4-hydrogen': { input: 0.3, output: 2.5 },
  'gemini-3.1-flash-lite': { input: 0.1, output: 0.4 },
};

export function registerHostedSynthesis(app: Express) {
  const ai = process.env.GEMINI_API_KEY
    ? new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;
  // Hosted Gemini Synthesis Proxy (roughed in; disconnected by default for v1.0 GA)
  app.post('/api/synthesis', async (req, res) => {
    const startedAt = Date.now();
    try {
      if (!HOSTED_SYNTHESIS_ENABLED) {
        res.status(503).json({
          error:
            'Synthesis chatbot is disconnected for v1.0 GA (roughed in behind ENZIME_ENABLE_HOSTED_SYNTHESIS=true for post-v1.0 metered release).',
          disabledForV1: true,
          modelId: HOSTED_MODEL,
        });
        return;
      }

      if (!ai || !process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'Hosted synthesis is not configured: GEMINI_API_KEY is missing in Settings > Secrets.',
          modelId: HOSTED_MODEL,
        });
        return;
      }

      const body = req.body as {
        question?: string;
        requestedModel?: string;
        entitlementTier?: string;
        prepaidCreditsCents?: number;
        passages?: Array<{
          citeId: string;
          zimId: string;
          articleId: string;
          articleTitle: string;
          semanticAnchor: string;
          semanticLabel: string;
          text: string;
        }>;
        personalNotes?: Array<{
          noteId: string;
          zimId: string;
          articleId: string;
          articleTitle: string;
          semanticAnchor: string;
          semanticLabel: string;
          content: string;
        }>;
      };

      const prepaidCreditsCents = Number(body.prepaidCreditsCents ?? 0);
      if (!Number.isFinite(prepaidCreditsCents) || prepaidCreditsCents <= 0) {
        res.status(402).json({
          error:
            'Hosted inference requires prepaid full cost-plus AI credits (zero subsidized tokens on Free or Pro Lite). Top up Hosted AI Credits or use Offline Extractive Index.',
          modelId: HOSTED_MODEL,
        });
        return;
      }

      const question = String(body.question ?? '').trim();
      if (!question || question.length > 800) {
        res.status(400).json({ error: 'Please provide a question between 1 and 800 characters.' });
        return;
      }

      const passages = Array.isArray(body.passages) ? body.passages.slice(0, 12) : [];
      const personalNotes = Array.isArray(body.personalNotes) ? body.personalNotes.slice(0, 12) : [];

      if (passages.length === 0 && personalNotes.length === 0) {
        res.status(400).json({
          error: 'No mounted ZIM passages or personal notes were supplied for grounded synthesis.',
        });
        return;
      }

      const allowedModels = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
      const modelToUse =
        body.requestedModel && allowedModels.has(body.requestedModel)
          ? body.requestedModel
          : HOSTED_MODEL;

      const contextLines: string[] = [
        '### ZIM ARCHIVE PASSAGES',
        ...passages.map(
          (p) =>
            `- [PASSAGE id="${p.citeId}" zim="${p.zimId}" articleId="${p.articleId}" anchor="${p.semanticAnchor}" title="${p.articleTitle}" label="${p.semanticLabel}"]: ${p.text.slice(0, 700)}`
        ),
        '',
        '### USER PERSONAL ANCHORED NOTES',
        ...personalNotes.map(
          (n) =>
            `- [NOTE id="${n.noteId}" zim="${n.zimId}" articleId="${n.articleId}" anchor="${n.semanticAnchor}" article="${n.articleTitle}" label="${n.semanticLabel}"]: ${n.content.slice(0, 500)}`
        ),
      ];

      const prompt = [
        `User Question: ${question}`,
        '',
        'Grounded Sources:',
        ...contextLines,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: modelToUse,
        contents: prompt,
        config: {
          systemInstruction:
            'You are EnZIME Field Synthesis. Answer strictly from the provided ZIM ARCHIVE PASSAGES and USER PERSONAL ANCHORED NOTES. Never invent facts not in the sources. When both a ZIM passage and a personal note are relevant, explicitly synthesize and cite BOTH. Return concise field-ready guidance in JSON matching the schema. Each station must reference an exact sourceId from the provided PASSAGE id or NOTE id.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: {
                type: Type.STRING,
                description: 'Concise field answer with bracketed [1], [2] citation markers matching stations order.',
              },
              stations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sourceKind: {
                      type: Type.STRING,
                      description: 'Must be exactly "zim_passage" or "personal_note".',
                    },
                    sourceId: {
                      type: Type.STRING,
                      description: 'Exact PASSAGE id or NOTE id from the provided context.',
                    },
                    articleId: {
                      type: Type.STRING,
                      description: 'Exact articleId of the cited source.',
                    },
                    semanticAnchor: {
                      type: Type.STRING,
                      description: 'Exact semanticAnchor of the cited source.',
                    },
                    title: {
                      type: Type.STRING,
                      description: 'Short citation label (4-8 words).',
                    },
                    sourceRef: {
                      type: Type.STRING,
                      description: 'Compact citation reference (e.g. "en_med · Field wound irrigation" or "Personal note · Field kit").',
                    },
                    aiNoteText: {
                      type: Type.STRING,
                      description: 'One concise takeaway sentence suitable for anchoring back as a note.',
                    },
                  },
                },
              },
            },
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      let parsed: {
        answer: string;
        stations: Array<{
          sourceKind: string;
          sourceId: string;
          articleId: string;
          semanticAnchor: string;
          title: string;
          sourceRef: string;
          aiNoteText: string;
        }>;
      };

      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({
          error: 'Model returned malformed JSON synthesis response.',
          modelId: modelToUse,
        });
        return;
      }

      const latencyMs = Date.now() - startedAt;
      const stations = (parsed.stations ?? []).slice(0, 6).map((st, idx) => {
        const isNote = st.sourceKind === 'personal_note';
        const matchedNote = personalNotes.find((n) => n.noteId === st.sourceId);
        const matchedPassage = passages.find((p) => p.citeId === st.sourceId);
        return {
          stepIndex: idx,
          citeId: isNote ? `note-${matchedNote?.noteId ?? st.sourceId}` : matchedPassage?.citeId ?? st.sourceId,
          sourceKind: isNote ? ('personal_note' as const) : ('zim_passage' as const),
          sourceId: isNote ? matchedNote?.noteId ?? st.sourceId : matchedPassage?.citeId ?? st.sourceId,
          articleId: isNote
            ? matchedNote?.articleId ?? st.articleId
            : matchedPassage?.articleId ?? st.articleId,
          semanticAnchor: isNote
            ? matchedNote?.semanticAnchor ?? st.semanticAnchor
            : matchedPassage?.semanticAnchor ?? st.semanticAnchor,
          title: st.title || (isNote ? 'Personal Field Note' : 'ZIM Reference Passage'),
          sourceRef:
            st.sourceRef ||
            (isNote
              ? `Personal Note · ${matchedNote?.semanticLabel ?? 'Saved annotation'}`
              : `${matchedPassage?.zimId ?? 'ZIM'} · ${matchedPassage?.semanticLabel ?? 'Passage'}`),
          colorToken: isNote
            ? ('tertiary' as const)
            : idx % 2 === 0
            ? ('primary' as const)
            : ('secondary' as const),
          aiNoteText: st.aiNoteText || parsed.answer,
        };
      });

      const usage = response.usageMetadata;
      const inputTokens = usage?.promptTokenCount ?? Math.ceil(prompt.length / 4);
      const outputTokens = usage?.candidatesTokenCount ?? Math.ceil(rawText.length / 4);
      const totalTokens = usage?.totalTokenCount ?? inputTokens + outputTokens;
      const rate = MODEL_TOKEN_RATES_USD_PER_1M[modelToUse] ?? { input: 0.3, output: 2.5 };
      const upstreamCostUsd =
        (inputTokens * rate.input + outputTokens * rate.output) / 1_000_000;
      // Full cost-plus billing (upstream tokens * multiplier + $0.001 gateway/payment floor)
      const billedCostUsd = Math.max(0.001, upstreamCostUsd * HOSTED_COST_PLUS_MULTIPLIER);
      const billedCents = Number((billedCostUsd * 100).toFixed(4));

      res.json({
        modelId: modelToUse,
        latencyMs,
        provider: 'hosted_gemini',
        answer: parsed.answer || 'No grounded answer could be synthesized from the supplied sources.',
        stations,
        billing: {
          inputTokens,
          outputTokens,
          totalTokens,
          upstreamCostUsd: Number(upstreamCostUsd.toFixed(6)),
          costPlusMultiplier: HOSTED_COST_PLUS_MULTIPLIER,
          billedCostUsd: Number(billedCostUsd.toFixed(6)),
          billedCents,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Hosted synthesis request failed';
      res.status(500).json({ error: message, modelId: HOSTED_MODEL });
    }
  });
}
