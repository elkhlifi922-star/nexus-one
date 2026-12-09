import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { runStructured } from "@/lib/ai-provider.server";
import { fileBrief } from "@/lib/brain/prompts.server";
import { getAgent } from "@/lib/agents";
import { AGENT_BRIEFS, AGENT_INTERNET } from "@/lib/agents.server";

const REPLY_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string", description: "The complete answer, in the owner's language." },
  },
  required: ["reply"],
};

const HISTORY = 12;

function buildPrompt({ agent, project, files, history, text }) {
  const projectBlock = project
    ? [
        `Project: ${project.name}`,
        project.description ? `Owner's brief: ${project.description}` : "",
        `Files:\n${fileBrief(files)}`,
      ]
        .filter(Boolean)
        .join("\n")
    : "No project is attached to this conversation, so work from what the owner writes.";

  const historyBlock = history.length
    ? history.map((message) => `${message.role === "user" ? "Owner" : agent.name}: ${String(message.content ?? "").slice(0, 700)}`).join("\n")
    : "";

  return [
    `You are ${agent.name}, one of the ready-made agents of NEXUS ONE, an intelligence workspace for owners who are not technical.`,
    AGENT_BRIEFS[agent.key] ?? "",
    "Rules:",
    "- Answer in the owner's language.",
    "- The project files below are the truth about the business; never invent facts about it.",
    "- Be concrete and short. No filler, no restating the question.",
    "- When something cannot be known from the files or the conversation, say so instead of guessing.",
    `\n${projectBlock}`,
    historyBlock ? `\nConversation so far:\n${historyBlock}` : "",
    `\nOwner's message:\n${text}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export const agentProjects = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const page = await context.getBase44().entities.Project.list({ sort: "-updated_date", limit: 30 });
    return (page.items ?? []).map((project) => ({ id: project.id, name: project.name }));
  });

export const agentThreads = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ agent: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const page = await context.getBase44().entities.Thread.filter({ agent: data.agent }, { sort: "-updated_date", limit: 12 });
    return page.items ?? [];
  });

export const agentMessages = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ threadId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const page = await context
      .getBase44()
      .entities.Message.filter({ thread_id: data.threadId }, { sort: "created_date", limit: 100 });
    return page.items ?? [];
  });

export const startAgentThread = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ agent: z.string().min(1), projectId: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const agent = getAgent(data.agent);
    if (!agent) throw new Error("Unknown agent.");
    const base44 = context.getBase44();
    let title = agent.name;
    if (data.projectId) {
      const project = await base44.entities.Project.get(data.projectId).catch(() => null);
      if (project) title = `${agent.name} · ${project.name}`;
    }
    return base44.entities.Thread.create({
      title,
      agent: agent.key,
      project_id: data.projectId,
      message_count: 0,
    });
  });

export const askAgent = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ threadId: z.string().min(1), text: z.string().min(1).max(4000) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const thread = await base44.entities.Thread.get(data.threadId);
    const agent = getAgent(thread.agent);
    if (!agent) throw new Error("This conversation is not attached to an agent.");

    const project = thread.project_id
      ? await base44.entities.Project.get(thread.project_id).catch(() => null)
      : null;
    const files = project
      ? ((await base44.entities.ProjectFile.filter({ project_id: project.id }, { limit: 100 })).items ?? [])
      : [];
    const history = (
      (await base44.entities.Message.filter({ thread_id: thread.id }, { sort: "-created_date", limit: HISTORY })).items ?? []
    ).reverse();

    await base44.entities.Message.create({
      thread_id: thread.id,
      owner_id: context.user.id,
      role: "user",
      content: data.text,
    });

    const { parsed, config } = await runStructured(base44, {
      prompt: buildPrompt({ agent, project, files, history, text: data.text }),
      schema: REPLY_SCHEMA,
      internet: Boolean(AGENT_INTERNET[agent.key]),
    });

    const reply = String(parsed?.reply ?? "").trim() || "The agent returned no answer. Try again.";
    const message = await base44.entities.Message.create({
      thread_id: thread.id,
      owner_id: context.user.id,
      role: "assistant",
      content: reply,
      model: config.model,
    });
    await base44.entities.Thread.update(thread.id, {
      last_message: reply.slice(0, 140),
      message_count: (thread.message_count ?? 0) + 2,
    });

    return { message };
  });

export const deleteAgentThread = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ threadId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    await base44.entities.Message.deleteMany({ thread_id: data.threadId });
    await base44.entities.Thread.delete(data.threadId);
    return { ok: true };
  });