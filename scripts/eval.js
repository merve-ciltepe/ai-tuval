import { readFileSync, writeFileSync, existsSync } from 'node:fs';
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

function parseArgs(argv) {
  let url = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--url' && argv[i + 1]) {
      url = argv[i + 1].trim().replace(/\/$/, '');
      i++;
    } else if (argv[i].startsWith('--url=')) {
      url = argv[i].slice('--url='.length).trim().replace(/\/$/, '');
    }
  }
  return { url };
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

async function invokeTarget(targetUrl, payload) {
  if (!targetUrl) {
    const req = { method: 'POST', body: payload };
    const res = createMockRes();
    await handler(req, res);
    return { statusCode: res.statusCode, body: res.body };
  }

  const endpoint = `${targetUrl}/api/intent`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => null);
    return { statusCode: response.status, body };
  } catch (err) {
    return { statusCode: 0, body: { error: err?.message || 'Ağ hatası' } };
  }
}

function evaluateTargetMatch(expected, body) {
  if (expected.ambiguous === true) {
    return body.ambiguous === true;
  }
  if (expected.targetId !== undefined) {
    return !body.ambiguous && (body.targetId ?? null) === (expected.targetId ?? null);
  }
  return true;
}

async function runEval() {
  const { url: targetUrl } = parseArgs(process.argv.slice(2));

  if (!targetUrl && !process.env.GEMINI_API_KEY) {
    console.error('HATA: GEMINI_API_KEY ortam değişkeni bulunamadı. `node --env-file=.env scripts/eval.js` veya `--url <canli-adres>` ile çalıştırın.');
    process.exit(1);
  }

  const goldenPath = resolve('tests/golden.json');
  const cases = JSON.parse(readFileSync(goldenPath, 'utf8'));
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  const results = [];

  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    const payload = {
      prompt: c.prompt,
      today: c.today,
      existingWidget: c.existingWidget ?? null,
      widgets: c.widgets ?? [],
    };

    const start = performance.now();
    const res = await invokeTarget(targetUrl, payload);
    const elapsedMs = Math.round(performance.now() - start);

    let schemaValid = false;
    let actionMatch = false;
    let targetMatch = false;
    let typeMatch = false;
    let propsOk = false;
    let actualAction = null;
    let actualTargetId = null;
    let actualType = null;
    let actualSupported = null;
    let note = '';

    const allowedWidgetIds = Array.isArray(c.widgets) && c.widgets.length > 0
      ? c.widgets.map((w) => w.id)
      : undefined;

    if (res.statusCode === 200 && res.body) {
      const check = validateIntentResponse(
        res.body,
        allowedWidgetIds ? { allowedWidgetIds } : {}
      );
      schemaValid = check.valid;
      actualSupported = res.body.supported;
      actualAction = res.body.action || (res.body.supported ? 'create' : 'unsupported');
      actualTargetId = res.body.ambiguous ? 'ambiguous' : (res.body.targetId ?? null);
      actualType = res.body.widget?.type ?? null;

      const expectedAction = c.expected.action || (c.expected.supported ? 'create' : 'unsupported');
      actionMatch = actualAction === expectedAction;
      targetMatch = evaluateTargetMatch(c.expected, res.body);

      if (expectedAction === 'unsupported' || c.expected.supported === false) {
        typeMatch = res.body.supported === false;
        propsOk = true;
      } else if (expectedAction === 'create' || expectedAction === 'edit') {
        if (res.body.supported === true && res.body.widget) {
          typeMatch = res.body.widget.type === c.expected.type;
          const props = res.body.widget.props || {};
          propsOk = (c.expected.requiredProps || []).every((k) => props[k] !== undefined && props[k] !== null);
        }
      } else if (expectedAction === 'move') {
        typeMatch = !c.expected.position || res.body.position === c.expected.position;
        propsOk = true;
      } else if (expectedAction === 'resize') {
        typeMatch = !c.expected.resizeDirection || res.body.resizeDirection === c.expected.resizeDirection;
        propsOk = true;
      } else if (expectedAction === 'theme') {
        typeMatch = !c.expected.theme || res.body.theme === c.expected.theme;
        propsOk = true;
      } else if (expectedAction === 'delete') {
        typeMatch = res.body.supported === true;
        propsOk = true;
      }
    } else {
      note = `HTTP ${res.statusCode}: ${res.body?.error || 'Hata'}`;
    }

    const inputTokens = estimateTokens(c.prompt) + 360;
    const outputTokens = estimateTokens(JSON.stringify(res.body || {}));
    const costUsd = (inputTokens / 1e6) * INPUT_COST_PER_M + (outputTokens / 1e6) * OUTPUT_COST_PER_M;

    results.push({
      id: c.id,
      prompt: c.prompt,
      expectedSupported: c.expected.supported,
      expectedAction: c.expected.action || (c.expected.supported ? 'create' : 'unsupported'),
      expectedTargetId: c.expected.ambiguous ? 'ambiguous' : (c.expected.targetId ?? null),
      expectedType: c.expected.type ?? null,
      actualSupported,
      actualAction,
      actualTargetId,
      actualType,
      schemaValid,
      actionMatch,
      targetMatch,
      typeMatch,
      propsOk,
      elapsedMs,
      costUsd,
      note,
    });

    console.log(
      `[${i + 1}/${cases.length}] ${c.id}: schema=${schemaValid}, action=${actionMatch} (${actualAction}), target=${targetMatch} (${actualTargetId}), ${elapsedMs}ms`
    );

    if (i < cases.length - 1) {
      await sleep(DELAY_MS);
    }
  }

  const total = results.length;
  const schemaPass = results.filter((r) => r.schemaValid).length;
  const actionPass = results.filter((r) => r.actionMatch).length;
  const targetPass = results.filter((r) => r.targetMatch).length;
  const overallPass = results.filter((r) => r.actionMatch && r.targetMatch && r.typeMatch && r.propsOk).length;
  const avgMs = Math.round(results.reduce((acc, r) => acc + r.elapsedMs, 0) / total);
  const avgCostUsd = results.reduce((acc, r) => acc + r.costUsd, 0) / total;

  const sectionTitle = targetUrl
    ? `## Canlı Ölçüm (${targetUrl})`
    : '# AI-Native Tuval — Golden Set Değerlendirme Raporu';

  const lines = [
    sectionTitle,
    '',
    `- **Tarih:** ${new Date().toISOString().slice(0, 10)}`,
    `- **Hedef:** ${targetUrl ? `\`${targetUrl}/api/intent\`` : 'Yerel (`api/intent.js`)'}`,
    `- **Model:** \`${model}\``,
    `- **Toplam Örnek:** ${total}`,
    `- **Şema Geçerliliği:** ${schemaPass}/${total} (%${Math.round((schemaPass / total) * 100)})`,
    `- **Action Doğruluğu:** ${actionPass}/${total} (%${Math.round((actionPass / total) * 100)})`,
    `- **Hedef (targetId / ambiguous) Doğruluğu:** ${targetPass}/${total} (%${Math.round((targetPass / total) * 100)})`,
    `- **Genel Niyet + Parametre Doğruluğu:** ${overallPass}/${total} (%${Math.round((overallPass / total) * 100)})`,
    `- **Ortalama Yanıt Süresi:** ${avgMs} ms`,
    `- **Sorgu Başı Yaklaşık Maliyet:** ~$${avgCostUsd.toFixed(6)} (tahmini ~440 token/sorgu)`,
    '',
    '| ID | Beklenen Action / Hedef | Üretilen | Şema | Action | Hedef | Genel | Süre (ms) | Not |',
    '| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |',
  ];

  for (const r of results) {
    const expLabel = r.expectedType ? `${r.expectedAction}:${r.expectedType}` : `${r.expectedAction}(${r.expectedTargetId ?? '-'})`;
    const actLabel = r.actualType ? `${r.actualAction}:${r.actualType}` : `${r.actualAction || 'hata'}(${r.actualTargetId ?? '-'})`;
    const overall = r.actionMatch && r.targetMatch && r.typeMatch && r.propsOk;
    lines.push(
      `| ${r.id} | \`${expLabel}\` | \`${actLabel}\` | ${r.schemaValid ? '✅' : '❌'} | ${r.actionMatch ? '✅' : '❌'} | ${r.targetMatch ? '✅' : '❌'} | ${overall ? '✅' : '❌'} | ${r.elapsedMs} | ${r.note || '-'} |`
    );
  }

  const reportPath = resolve('eval_report.md');
  if (targetUrl && existsSync(reportPath)) {
    const existing = readFileSync(reportPath, 'utf8');
    const basePart = existing.split('\n## Canlı Ölçüm')[0].trimEnd();
    writeFileSync(reportPath, `${basePart}\n\n---\n\n${lines.join('\n')}\n`, 'utf8');
  } else {
    writeFileSync(reportPath, lines.join('\n') + '\n', 'utf8');
  }

  console.log(`\nRapor yazıldı: eval_report.md (Şema: ${schemaPass}/${total}, Action: ${actionPass}/${total}, Hedef: ${targetPass}/${total}, Genel: ${overallPass}/${total}, Ort: ${avgMs}ms)`);
}

runEval();
