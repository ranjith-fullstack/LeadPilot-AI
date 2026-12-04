/**
 * Local Ollama provider.
 *
 * This is the only AI integration in the module and it runs against a local
 * Ollama server. It is optional: when the server is missing, slow or returns
 * malformed output, the caller falls back to the deterministic analysis.
 *
 * No paid API is used. The provider never logs prompts or lead data.
 */

const DEFAULTS = {
  baseUrl: process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434",
  model: process.env.OLLAMA_MODEL || "llama3.2",
  timeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS || 12000),
  availabilityTtlMs: 30000,
};

let runtime = { ...DEFAULTS };
let availabilityCache = { checkedAt: 0, available: false };
let fetchOverride;

function setFetchForTests(fetcher) {
  fetchOverride = fetcher || undefined;
}

function setOllamaOptionsForTests(options = {}) {
  runtime = { ...DEFAULTS, ...options };
  availabilityCache = { checkedAt: 0, available: false };
}

function resetOllamaForTests() {
  runtime = { ...DEFAULTS };
  availabilityCache = { checkedAt: 0, available: false };
  fetchOverride = undefined;
}

function getRuntime() {
  return { ...runtime };
}

function getFetch() {
  return fetchOverride || global.fetch;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const fetcher = getFetch();
  if (typeof fetcher !== "function") {
    throw new Error("fetch is unavailable in this Node runtime");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetcher(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function isAvailable({ force = false } = {}) {
  const now = Date.now();
  if (!force && now - availabilityCache.checkedAt < runtime.availabilityTtlMs) {
    return availabilityCache.available;
  }

  try {
    const response = await fetchWithTimeout(
      `${runtime.baseUrl.replace(/\/+$/, "")}/api/tags`,
      { method: "GET", headers: { Accept: "application/json" } },
      Math.min(runtime.timeoutMs, 2500),
    );
    const available = Boolean(response && response.ok);
    availabilityCache = { checkedAt: Date.now(), available };
    return available;
  } catch {
    availabilityCache = { checkedAt: Date.now(), available: false };
    return false;
  }
}

function parseJsonResponse(body) {
  const raw = body && typeof body === "object" ? body.response : null;
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error("Ollama returned an empty response");
  }
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const parsed = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Ollama returned a non-object analysis");
  }
  return parsed;
}

async function generateAnalysis(prompt, { model, temperature = 0.1, numPredict = 700, timeoutMs } = {}) {
  const selectedModel = model || runtime.model;
  const response = await fetchWithTimeout(
    `${runtime.baseUrl.replace(/\/+$/, "")}/api/generate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        model: selectedModel,
        prompt,
        stream: false,
        format: "json",
        options: { temperature, num_predict: numPredict },
      }),
    },
    timeoutMs || runtime.timeoutMs,
  );

  if (!response || !response.ok) {
    throw new Error(`Ollama generate failed with HTTP ${response ? response.status : "unknown"}`);
  }

  const body = await response.json();
  return { analysis: parseJsonResponse(body), model: selectedModel };
}

module.exports = {
  PROVIDER: "ollama",
  isAvailable,
  generateAnalysis,
  getRuntime,
  setFetchForTests,
  setOllamaOptionsForTests,
  resetOllamaForTests,
  parseJsonResponse,
};
