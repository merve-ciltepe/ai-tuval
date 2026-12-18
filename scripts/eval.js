import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import handler from '../api/intent.js';
import { validateIntentResponse } from '../src/schema.js';

const DELAY_MS = 4000;

// Yaklaşık Gemini Flash-Lite maliyeti ($0.10 / 1M input token, $0.40 / 1M output token)
const INPUT_COST_PER_M = 0.1;
const OUTPUT_COST_PER_M = 0.4;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function estimateTokens(text) {
  return Math.max(1, Math.ceil((text || '').length / 4));
}

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
}

async function runEval() {
  if (!process.env.GEMINI_API_KEY) {
    console.error('HATA: GEMINI_API_KEY ortam değişkeni bulunamadı. `node --env-file=.env scripts/eval.js` ile çalıştırın.');
    process.exit(1);
  }

  const goldenPath = resolve('tests/golden.json');
  const cases = JSON.parse(readFileSync(goldenPath, 'utf8'));
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  const results = [];

  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    const req = {
      method: 'POST',
      body: {
        prompt: c.prompt,
        today: c.today,
        existingWidget: c.existingWidget ?? null,
      },
    };
    const res = createMockRes();

    const start = performance.now();
    await handler(req, res);
    const elapsedMs = Math.round(performance.now() - start);

    let schemaValid = false;
    let typeMatch = false;
    let propsOk = false;
    let actualType = null;
    let actualSupported = null;
    let note = '';

    if (res.statusCode === 200 && res.body) {
      const check = validateIntentResponse(res.body);
      schemaValid = check.valid;
      actualSupported = res.body.supported;
      actualType = res.body.widget?.type ?? null;

      if (c.expected.supported === false) {
        typeMatch = res.body.supported === false;
        propsOk = true;
      } else if (res.body.supported === true && res.body.widget) {
        typeMatch = res.body.widget.type === c.expected.type;
        const props = res.body.widget.props || {};
        propsOk = (c.expected.requiredProps || []).every((k) => props[k] !== undefined && props[k] !== null);
      }
    } else {
      note = `HTTP ${res.statusCode}: ${res.body?.error || 'Hata'}`;
    }

    const inputTokens = estimateTokens(c.prompt) + 320;
    const outputTokens = estimateTokens(JSON.stringify(res.body || {}));
    const costUsd = (inputTokens / 1e6) * INPUT_COST_PER_M + (outputTokens / 1e6) * OUTPUT_COST_PER_M;

    results.push({
      id: c.id,
      prompt: c.prompt,
      expectedSupported: c.expected.supported,
      expectedType: c.expected.type,
      actualSupported,
      actualType,
      schemaValid,
      typeMatch,
      propsOk,
      elapsedMs,
      costUsd,
      note,
    });

    console.log(
      `[${i + 1}/${cases.length}] ${c.id}: schema=${schemaValid}, type=${typeMatch} (${actualType}), ${elapsedMs}ms`
    );

    if (i < cases.length - 1) {
      await sleep(DELAY_MS);
    }
  }

  const total = results.length;
  const schemaPass = results.filter((r) => r.schemaValid).length;
  const typePass = results.filter((r) => r.typeMatch && r.propsOk).length;
  const avgMs = Math.round(results.reduce((acc, r) => acc + r.elapsedMs, 0) / total);
  const avgCostUsd = results.reduce((acc, r) => acc + r.costUsd, 0) / total;

  const lines = [
    '# AI-Native Tuval — Golden Set Değerlendirme Raporu',
    '',
    `- **Tarih:** ${new Date().toISOString().slice(0, 10)}`,
    `- **Model:** \`${model}\``,
    `- **Toplam Örnek:** ${total}`,
    `- **Şema Geçerliliği:** ${schemaPass}/${total} (%${Math.round((schemaPass / total) * 100)})`,
    `- **Niyet / Type + Props Doğruluğu:** ${typePass}/${total} (%${Math.round((typePass / total) * 100)})`,
    `- **Ortalama Yanıt Süresi:** ${avgMs} ms`,
    `- **Sorgu Başı Yaklaşık Maliyet:** ~$${avgCostUsd.toFixed(6)} (tahmini ~400 token/sorgu)`,
    '',
    '| ID | Beklenen | Üretilen | Şema | Doğruluk | Süre (ms) | Not |',
    '| :--- | :--- | :--- | :---: | :---: | :---: | :--- |',
  ];

  for (const r of results) {
    const exp = r.expectedSupported ? r.expectedType : 'unsupported';
    const act = r.actualSupported === false ? 'unsupported' : r.actualType || 'hata';
    lines.push(
      `| ${r.id} | \`${exp}\` | \`${act}\` | ${r.schemaValid ? '✅' : '❌'} | ${r.typeMatch && r.propsOk ? '✅' : '❌'} | ${r.elapsedMs} | ${r.note || '-'} |`
    );
  }

  writeFileSync(resolve('eval_report.md'), lines.join('\n') + '\n', 'utf8');
  console.log(`\nRapor yazıldı: eval_report.md (Şema: ${schemaPass}/${total}, Doğruluk: ${typePass}/${total}, Ort: ${avgMs}ms)`);
}

runEval();
