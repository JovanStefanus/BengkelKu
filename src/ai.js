// Klien chat AI. Default DeepSeek, yang API-nya kompatibel OpenAI, sehingga
// penyedia lain (OpenAI, Groq, Together, Ollama) cukup diganti lewat env tanpa ubah kode.
// API key hanya dibaca di server; browser tidak pernah menerimanya.

const DEFAULTS = {
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-chat',
  timeoutMs: 30000,
  maxTokens: 700,
  temperature: 0.3,
};

function config() {
  return {
    apiKey: process.env.AI_API_KEY || '',
    baseUrl: (process.env.AI_BASE_URL || DEFAULTS.baseUrl).replace(/\/+$/, ''),
    model: process.env.AI_MODEL || DEFAULTS.model,
    timeoutMs: Number(process.env.AI_TIMEOUT_MS) > 0 ? Number(process.env.AI_TIMEOUT_MS) : DEFAULTS.timeoutMs,
  };
}

// Fitur AI menyala hanya bila API key diisi. Tanpa key, endpoint memberi 503
// dan widget chat menyembunyikan dirinya, jadi aplikasi tetap jalan seperti biasa.
const isEnabled = () => Boolean(config().apiKey);

class AiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

// Mengirim percakapan ke penyedia dan mengembalikan teks jawaban.
// `messages` memakai format OpenAI: [{ role: 'system'|'user'|'assistant', content }].
async function chat(messages, { maxTokens = DEFAULTS.maxTokens, temperature = DEFAULTS.temperature } = {}) {
  const cfg = config();
  if (!cfg.apiKey) throw new AiError('Fitur AI belum dikonfigurasi (AI_API_KEY kosong)', 503);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs);
  let res;
  try {
    res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        max_tokens: maxTokens,
        temperature,
        stream: false,
      }),
      signal: ctrl.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    if (e.name === 'AbortError') throw new AiError('Layanan AI tidak merespons tepat waktu', 504);
    throw new AiError('Tidak dapat menghubungi layanan AI', 502);
  }
  clearTimeout(timer);

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = body?.error?.message || `HTTP ${res.status}`;
    console.error('[ai] provider menolak:', detail);
    if (res.status === 401 || res.status === 403) throw new AiError('API key AI ditolak penyedia', 502);
    if (res.status === 429) throw new AiError('Kuota AI sedang penuh, coba lagi sebentar', 429);
    throw new AiError('Layanan AI sedang bermasalah', 502);
  }

  const text = body?.choices?.[0]?.message?.content;
  if (!text) throw new AiError('Layanan AI mengembalikan jawaban kosong', 502);
  return text.trim();
}

module.exports = { chat, isEnabled, config, AiError };
