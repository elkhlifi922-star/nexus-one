/**
 * Final act arbitration.
 *
 * The analyzer reads the message; this layer decides what the message is
 * allowed to do. An explicit refusal, stop or continuation always beats the
 * model's own reading, because a model that mistakes "ماشي هكا" for approval
 * starts work the owner never asked for. When the two disagree the decision is
 * recorded, and a blocking act means nothing is planned and nothing is edited.
 *
 * Deterministic: no model call, no storage, no side effects.
 */

export const BLOCKING_ACTS = ["cancel", "reject"];

export function arbitrateAct({ modelAct = "request", markers = [], hasPriorResult = false } = {}) {
  const found = new Set(Array.isArray(markers) ? markers : []);

  // Priority is fixed here, not by the order of the words in the message.
  if (found.has("cancel")) return decide("cancel", modelAct, true);
  if (found.has("reject")) return decide("reject", modelAct, true);
  // "كمل" only means resume when there is something to resume.
  if (found.has("continue") && hasPriorResult) return decide("continue", modelAct, true);
  // A correction never reads as approval, but it is still a change that can plan.
  if (found.has("correct") && modelAct === "approve") return decide("correct", modelAct, false);

  return {
    act: modelAct,
    source: "model",
    model_act: modelAct,
    conflict: false,
    blocks_new_tasks: false,
  };
}

function decide(act, modelAct, blocksNewTasks) {
  return {
    act,
    source: "marker",
    model_act: modelAct,
    conflict: modelAct !== act,
    blocks_new_tasks: blocksNewTasks,
  };
}