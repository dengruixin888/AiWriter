export type ProviderIconSource = {
  id?: string;
  name?: string;
  label?: string;
  providerId?: string;
  categoryKey?: string;
  model?: string;
  baseUrl?: string;
  modelsUrl?: string;
  iconKey?: string;
  categoryIconKey?: string;
  iconUrl?: string;
  categoryIconUrl?: string;
};

const MODEL_DISPLAY_NAMES: Record<string, string> = {
  "gemini-3.8-flash-thinking": "Gemini 3.8 Flash (thinking)",
  "gemini-3.1-pro": "Gemini 3.1 Pro",
  "gpt-6.1-sol": "GPT 6.1 Sol",
};

const wordCase = (value: string) => value
  .split(/[-_]+/)
  .filter(Boolean)
  .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
  .join(" ");

/** Human-readable labels stay presentation-only; request and storage values remain model IDs. */
export function displayModelName(modelId: string): string {
  const id = String(modelId || "").trim();
  if (!id) return "";
  const explicit = MODEL_DISPLAY_NAMES[id.toLowerCase()];
  if (explicit) return explicit;
  const gemini = id.match(/^gemini-(\d+(?:\.\d+)?)-(.+)$/i);
  if (gemini) return `Gemini ${gemini[1]} ${wordCase(gemini[2])}`;
  const gpt = id.match(/^gpt-(\d+(?:\.\d+)?)-(.+)$/i);
  if (gpt) return `GPT ${gpt[1]} ${wordCase(gpt[2])}`;
  return id;
}

const aliases: Record<string, string> = {
  google: "gemini", anthropic: "claude", grok: "xai", moonshot: "kimi",
  volcengine: "doubao", glm: "zhipu",
};
const groups: readonly (readonly [string, readonly string[]])[] = [
  ["deepseek", ["deepseek"]], ["claude", ["claude", "anthropic"]],
  ["gemini", ["gemini", "google"]],
  ["openai", ["openai", "gpt-", "gpt4", "gpt5", "gpt6", "o1", "o3", "o4"]],
  ["xai", ["xai", "grok"]], ["qwen", ["qwen", "tongyi"]],
  ["zhipu", ["zhipu", "glm", "chatglm"]], ["doubao", ["doubao", "volcengine", "字节"]],
  ["kimi", ["kimi", "moonshot"]], ["minimax", ["minimax"]],
  ["kling", ["kling"]], ["vidu", ["vidu"]], ["stepfun", ["stepfun", "阶跃"]],
  ["tencent", ["tencent", "hunyuan", "混元"]], ["meta", ["meta", "llama"]],
  ["xiaomimimo", ["xiaomi", "mimo", "小米"]],
];

/** Resolve both freshly added channels and bridge-normalized persisted channels. */
export function resolveProviderIconKey(source: ProviderIconSource): string {
  for (const value of [source.categoryIconKey, source.iconKey]) {
    const key = String(value || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (key && key !== "custom" && key !== "default") return aliases[key] || key;
  }
  const category = source.categoryKey?.startsWith("channel:") ? "" : source.categoryKey;
  const hint = [source.providerId, category, source.name,
    source.label, source.baseUrl, source.modelsUrl, source.model].filter(Boolean).join(" ").toLowerCase();
  const id = String(source.id || "").toLowerCase();
  const knownId = groups.find(([key, names]) => key === id || names.includes(id))?.[0];
  return groups.find(([, names]) => names.some((name) => hint.includes(name)))?.[0] || knownId || "";
}

/** Ordered image attempts: configured URL, packaged SVG, then legacy provider logo. */
export function providerIconSources(source: ProviderIconSource, fallbackLogo?: string): string[] {
  const key = resolveProviderIconKey(source);
  return [...new Set([
    source.iconUrl || source.categoryIconUrl || "",
    key ? `/logos/${key}.svg` : "",
    fallbackLogo || "",
  ].filter(Boolean))];
}
