import { secrets } from "base44:runtime";

/**
 * Model layer.
 *
 * The assistant never talks to a model directly: it asks this module for a
 * structured answer. Which provider and model answer is configuration, not
 * code, so the model can be replaced without touching the assistant, the
 * creator bridge or the UI.
 *
 *   NEXUS_MODEL_PROVIDER  gateway (default) | openai_compatible
 *   NEXUS_MODEL           model name passed to the provider ("automatic" on the gateway)
 *   NEXUS_MODEL_ENDPOINT  base URL for openai_compatible
 *   NEXUS_MODEL_KEY       API key for openai_compatible
 */

const PROVIDERS = {
  gateway: {
    id: "gateway",
    label: "Base44 AI gateway",
    async run(base44, { prompt, schema, model, internet }) {
      const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt,
        model: internet ? "gemini_3_flash" : model,
        response_json_schema: schema,
        ...(internet ? { add_context_from_internet: true } : {}),
      });
      return typeof result === "string" ? safeParse(result) : result;
    },
  },
  openai_compatible: {
    id: "openai_compatible",
    label: "OpenAI-compatible endpoint",
    async run(_base44, { prompt, schema, model }) {
      const endpoint = secrets.get("NEXUS_MODEL_ENDPOINT");
      const key = secrets.get("NEXUS_MODEL_KEY");
      if (!endpoint || !key) {
        throw new Error("NEXUS_MODEL_ENDPOINT and NEXUS_MODEL_KEY must be set for this provider.");
      }
      const response = await fetch(endpoint.replace(/\/+$/, "") + "/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: `Answer with JSON only. It must match this schema: ${JSON.stringify(schema)}` },
            { role: "user", content: prompt },
          ],
        }),
      });
      if (!response.ok) throw new Error(`The model provider answered ${response.status}.`);
      const payload = await response.json();
      const text = payload?.choices?.[0]?.message?.content ?? "";
      return safeParse(text);
    },
  },
};

function safeParse(value) {
  if (value && typeof value === "object") return value;
  try {
    return JSON.parse(String(value ?? ""));
  } catch {
    return { reply: String(value ?? ""), steps: [], edits: [] };
  }
}

export function modelConfig() {
  const requested = String(secrets.get("NEXUS_MODEL_PROVIDER") ?? "gateway").trim();
  const provider = PROVIDERS[requested] ? requested : "gateway";
  return {
    provider,
    providerLabel: PROVIDERS[provider].label,
    model: String(secrets.get("NEXUS_MODEL") ?? "automatic").trim() || "automatic",
    providerFallback: provider !== requested,
  };
}

/** One structured turn: the caller supplies the prompt and the JSON schema. */
export async function runStructured(base44, { prompt, schema, internet = false }) {
  const config = modelConfig();
  const parsed = await PROVIDERS[config.provider].run(base44, { prompt, schema, model: config.model, internet });
  return { parsed: parsed ?? {}, config };
}