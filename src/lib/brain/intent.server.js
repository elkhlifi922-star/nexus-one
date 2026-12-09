import { runStructured } from "@/lib/ai-provider.server";
import { INTENT_SCHEMA, intentPrompt } from "./prompts.server";
import { arbitrateAct } from "./act.server";

/**
 * Intent analyzer.
 *
 * Nothing executes before this pass has read the request: it names the goal,
 * what kind of act the message is, what it refers to, the tone it carries and,
 * most importantly, what is genuinely missing. The conversation context it
 * reads comes from the context resolver, never from the whole chat.
 */

const strings = (value) => (Array.isArray(value) ? value : []).map((item) => String(item ?? "").trim()).filter(Boolean);
const isArabic = (text) => /[\u0600-\u06FF]/.test(String(text ?? ""));
const clamp01 = (value) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

const ACTS = ["request", "question", "continue", "correct", "reject", "approve", "hint", "refer", "switch_topic", "cancel"];
const REFERENCE_KINDS = ["none", "previous_reply", "previous_task", "attachment", "project", "earlier_message"];
const TONES = ["neutral", "calm", "happy", "excited", "frustrated", "angry", "sad", "anxious", "sarcastic", "rushed"];
// Acts that only make sense against something said or done before.
const NEEDS_REFERENCE = ["continue", "correct", "reject", "refer"];

export async function analyzeIntent(client, { prompt, project, files, memory, context }) {
  const { parsed } = await runStructured(client, {
    prompt: intentPrompt({ prompt, project, files, memory, context }),
    schema: INTENT_SCHEMA,
  });
  return normalizeIntent(parsed, prompt, context);
}

export function normalizeIntent(value, prompt, context) {
  const type = ["question", "change", "build", "operate"].includes(value?.type) ? value.type : "change";
  // The model proposes the act; the arbitration layer decides it. An explicit
  // refusal, stop or continuation word wins over the model's own reading.
  const modelAct = ACTS.includes(value?.act) ? value.act : "request";
  const hasPriorResult = Boolean(context?.prior || (context?.history ?? []).some((item) => item?.role === "assistant"));
  const final = arbitrateAct({ modelAct, markers: context?.markers ?? [], hasPriorResult });
  const act = final.act;
  const questions = strings(value?.questions).slice(0, 3);
  const missing = strings(value?.missing).slice(0, 5);
  const reference = String(value?.reference ?? "").slice(0, 300);
  const referenceKind = REFERENCE_KINDS.includes(value?.reference_kind)
    ? value.reference_kind
    : reference
      ? "earlier_message"
      : "none";

  const toneValue = value?.tone ?? {};
  const tone = {
    label: TONES.includes(toneValue.label) ? toneValue.label : "neutral",
    confidence: clamp01(Number(toneValue.confidence)),
    evidence: String(toneValue.evidence ?? "").slice(0, 200),
  };

  // A message that points at something earlier is unreadable without that
  // something: when the reference is neither named nor present in the context,
  // the brain asks instead of inventing a meaning.
  const needsReference = NEEDS_REFERENCE.includes(act);
  const canResolve = Boolean(reference || context?.hasContext);
  const askForReference = needsReference && !canResolve;
  const askQuestions = questions.length
    ? questions
    : askForReference
      ? [isArabic(prompt) ? "أي جزء من العمل السابق تقصد بالضبط؟" : "Which part of the earlier work do you mean exactly?"]
      : [];

  return {
    type,
    act,
    act_source: final.source,
    act_model: final.model_act,
    act_conflict: final.conflict,
    blocks_new_tasks: final.blocks_new_tasks,
    reference,
    reference_kind: referenceKind,
    continues_previous: value?.continues_previous === true || act === "continue",
    prior_goal: String(value?.prior_goal ?? "").slice(0, 300),
    tone,
    goal: String(value?.goal ?? prompt ?? "").slice(0, 500),
    requirements: strings(value?.requirements).slice(0, 12),
    missing,
    constraints: strings(value?.constraints).slice(0, 8),
    deliverable: String(value?.deliverable ?? "").slice(0, 400),
    // Held back only when there is a real question to ask.
    ready:
      (value?.ready !== false || (!questions.length && !missing.length)) &&
      !askForReference,
    questions: askQuestions,
    answer: String(value?.answer ?? "").slice(0, 3000),
    complexity: ["simple", "medium", "large"].includes(value?.complexity) ? value.complexity : "medium",
  };
}