// The only file that knows which AI providers we use.
// It tries them one after another, so one provider running out of free quota does not stop the app.
// Order: Gemini main model, Gemini backup model, then a backup provider (Groq, OpenAI-compatible).

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const BACKUP_URL = process.env.BACKUP_BASE_URL || 'https://api.groq.com/openai/v1';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Errors that come from an AI provider (as opposed to our own validation)
const providerError = (message) => Object.assign(new Error(message), { fromProvider: true });

const OVERLOADED = [500, 502, 503, 504]; // temporary, a second try on the same model can work
const SWITCH = [429, 404, ...OVERLOADED]; // run out of quota, retired model, or down: move on

// Shows why a provider said no, without ever printing a key
async function logFailure(label, res) {
  const text = await res.text().catch(() => '');
  console.error(`${label} returned ${res.status}:`, text.slice(0, 600));
}

// ---------- One call to a provider. Returns the Response ----------
async function callGemini(model, prompt, { json, temperature }) {
  return fetch(`${GEMINI_URL}/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.AI_API_KEY },
    signal: AbortSignal.timeout(60000),
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature,
        ...(json ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  });
}

async function callBackup(prompt, { json, temperature }) {
  return fetch(`${BACKUP_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.BACKUP_API_KEY}` },
    signal: AbortSignal.timeout(60000),
    body: JSON.stringify({
      model: process.env.BACKUP_MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature,
      max_tokens: 8000,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
}

// ---------- Reading the answer ----------
const geminiText = (data) =>
  (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
const backupText = (data) => data.choices?.[0]?.message?.content || '';

// The list of providers that are set up in .env
function buildChain() {
  const chain = [];
  if (process.env.AI_API_KEY) {
    [process.env.AI_MODEL, process.env.AI_FALLBACK_MODEL].filter(Boolean).forEach((model) => {
      chain.push({ label: `gemini:${model}`, call: (p, o) => callGemini(model, p, o), read: geminiText });
    });
  }
  if (process.env.BACKUP_API_KEY && process.env.BACKUP_MODEL) {
    chain.push({ label: `backup:${process.env.BACKUP_MODEL}`, call: callBackup, read: backupText });
  }
  return chain;
}

export async function askAI(prompt, { json = false, temperature = 0.7 } = {}) {
  const chain = buildChain();
  if (chain.length === 0) throw providerError('AI is not configured on the server.');

  const options = { json, temperature };
  let lastStatus = 0;

  for (const provider of chain) {
    // A busy server gets one more try. Out of quota (429) or a retired model moves on right away.
    for (let attempt = 1; attempt <= 2; attempt++) {
      let res;
      try {
        res = await provider.call(prompt, options);
      } catch (err) {
        console.error(`${provider.label} request failed:`, err.name, err.message);
        lastStatus = err.name === 'TimeoutError' ? 504 : 503;
        break; // go to the next provider
      }

      if (res.ok) {
        const text = provider.read(await res.json());
        if (text) return text;
        console.error(`${provider.label} returned an empty answer.`);
        break;
      }

      lastStatus = res.status;
      await logFailure(provider.label, res);

      if (OVERLOADED.includes(res.status) && attempt === 1) {
        await sleep(1500);
        continue; // one more try on the same provider
      }
      if (!SWITCH.includes(res.status)) {
        // A problem with our own request or key (400, 401, 403). Another provider will not fix it.
        throw providerError('The AI service could not complete this request.');
      }
      break;
    }
  }

  // Nothing worked
  throw providerError(
    lastStatus === 429
      ? 'The AI service has reached its free limit for now. Please try again a little later.'
      : 'The AI service is busy right now. Please try again in a moment.'
  );
}