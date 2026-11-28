import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/smart-entry', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chave Gemini API não configurada no servidor (GEMINI_API_KEY).',
      });
      return;
    }

    try {
      const {
        text,
        imageBase64,
        imageMimeType,
        audioBase64,
        audioMimeType,
        horseNames = [],
        todayIso,
      } = (req.body || {}) as {
        text?: string;
        imageBase64?: string;
        imageMimeType?: string;
        audioBase64?: string;
        audioMimeType?: string;
        horseNames?: string[];
        todayIso?: string;
      };

      let transcriptText = typeof text === 'string' ? text.trim() : '';

      if (!transcriptText && audioBase64 && audioMimeType) {
        const transcribeResp = await ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: audioMimeType,
                  data: audioBase64,
                },
              },
              {
                text: 'Transcreva este áudio em português do Brasil exatamente como falado, preservando valores em reais, quantidades, nomes de cavalos e termos de haras.',
              },
            ],
          },
        });
        transcriptText = (transcribeResp.text || '').trim();
      }

      if (!transcriptText && !imageBase64) {
        res.status(400).json({
          error: 'Envie uma fala/texto ou uma foto de recibo para interpretar.',
        });
        return;
      }

      const referenceDate =
        typeof todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)
          ? todayIso
          : new Date().toISOString().slice(0, 10);

      const safeHorses = Array.isArray(horseNames)
        ? horseNames.filter((n): n is string => typeof n === 'string').slice(0, 40)
        : [];

      const promptLines = [
        `Data de referência de hoje: ${referenceDate}.`,
        safeHorses.length > 0
          ? `Cavalos cadastrados no haras: ${safeHorses.join(', ')}.`
          : 'Nenhum cavalo específico informado.',
        transcriptText ? `Relato do usuário: "${transcriptText}"` : 'Analise a imagem do recibo/nota fiscal anexa.',
        'Extraia os dados para lançar no sistema de gestão do haras.',
        'Regras:',
        '- entryType: use "sanidade" se falar claramente de vacina, vermífugo, exame, ferrageamento ou atendimento veterinário de um cavalo; use "estoque" se falar de compra/entrada de quantidade em estoque (kg, fardos, frascos, sacos de ração/feno/serragem); caso contrário use "financeiro" (padrão para despesas ou receitas gerais).',
        '- txType: "Receita" (dinheiro que entrou, venda, cobertura recebida) ou "Despesa" (gasto, pagamento, compra).',
        '- category: escolha a melhor categoria em português (ex: "Nutrição & Feno", "Veterinária & Exames", "Ferrageamento", "Provas & Transporte", "Venda de Cobertura", "Venda de Animal", "Manutenção & Infraestrutura", "Outros").',
        '- dueDate: data no formato YYYY-MM-DD (se disser "hoje", use a data de referência).',
        '- horseName: retorne exatamente um nome da lista de cavalos cadastrados se houver correspondência, senão string vazia.',
        '- summaryMessage: frase curta e amigável em português confirmando o que foi entendido.',
      ].join('\n');

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (imageBase64 && imageMimeType) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }
      parts.push({ text: promptLines });

      const extractionResp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction:
            'Você é um assistente prático de gestão de haras brasileiro. Extraia informações financeiras, de estoque ou sanidade de áudios curtos ou recibos com alta precisão e linguagem humana simples.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              entryType: {
                type: Type.STRING,
                enum: ['financeiro', 'estoque', 'sanidade'],
              },
              txType: {
                type: Type.STRING,
                enum: ['Despesa', 'Receita'],
              },
              category: { type: Type.STRING },
              description: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              dueDate: { type: Type.STRING },
              paid: { type: Type.BOOLEAN },
              horseName: { type: Type.STRING },
              counterparty: { type: Type.STRING },
              inventoryName: { type: Type.STRING },
              inventoryCategory: {
                type: Type.STRING,
                enum: ['Ração', 'Volumoso/Feno', 'Serragem', 'Medicamento', 'Suplemento'],
              },
              inventoryQuantity: { type: Type.NUMBER },
              inventoryUnit: { type: Type.STRING },
              healthCategory: {
                type: Type.STRING,
                enum: ['Vacina', 'Vermífugo', 'Exame AIE/Mormo', 'Clínico', 'Ferrageamento'],
              },
              summaryMessage: { type: Type.STRING },
            },
            required: [
              'entryType',
              'txType',
              'category',
              'description',
              'amount',
              'dueDate',
              'paid',
              'summaryMessage',
            ],
          },
        },
      });

      const rawJson = (extractionResp.text || '{}').trim();
      const parsed = JSON.parse(rawJson);

      res.json({
        transcript: transcriptText,
        extracted: parsed,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Erro ao processar entrada inteligente com Gemini.';
      console.error('Gemini /api/smart-entry error:', err);
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-hmr-client-ws',
          transform(code, id) {
            if (id.replace(/\\/g, '/').includes('vite/dist/client/client.mjs')) {
              return {
                code: code
                  .replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    '/* HMR disabled: WebSocket connection skipped */'
                  )
                  .replace(
                    'else throw new SendBeforeConnectError("send was called before connect");',
                    'else return;'
                  )
                  .replace(
                    'else throw new SendBeforeConnectError("invoke was called before connect");',
                    'else return;'
                  ),
                map: null,
              };
            }
            return null;
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EquiGestor Haras server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
