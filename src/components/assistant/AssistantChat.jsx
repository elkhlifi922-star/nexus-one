import { useEffect, useRef } from "react";
import { Paperclip, Sparkles } from "lucide-react";
import AppliedFiles from "@/components/assistant/AppliedFiles";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  "Research my competitors and their pricing",
  "Turn my service list into a one-page website plan",
  "Draft a launch plan for my new product",
  "Review this contract and list the risks",
];

function AttachmentList({ attachments = [] }) {
  if (!attachments.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {attachments.map((attachment) => (
        <li
          key={attachment.file_uri ?? attachment.name}
          className="flex items-center gap-1 rounded-full border border-border bg-white/70 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground"
        >
          <Paperclip size={9} /> {attachment.name}
        </li>
      ))}
    </ul>
  );
}

export default function AssistantChat({ messages = [], pending, onSuggestion }) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, pending]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        {messages.length === 0 && !pending && (
          <div className="py-8 text-center">
            <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-brand-gradient text-white">
              <Sparkles size={18} />
            </span>
            <h2 className="mt-4 font-heading text-[19px] font-extrabold tracking-tight text-foreground">
              What should we get done?
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-[12.5px] leading-relaxed text-muted-foreground">
              Tell me the goal in your own words. I will break it into steps and show you the plan.
            </p>
            <div className="mx-auto mt-5 grid max-w-lg gap-1.5 sm:grid-cols-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => onSuggestion(suggestion)}
                  className="rounded-xl border border-border bg-white px-3 py-2 text-left text-[11.5px] font-medium text-foreground/80 transition-all hover:-translate-y-0.5 hover:shadow-soft"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message.id}
            className={cn("flex gap-2.5", message.role === "user" ? "justify-end" : "justify-start")}
          >
            {message.role === "assistant" && (
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-gradient text-white">
                <Sparkles size={13} />
              </span>
            )}
            <div className={cn("min-w-0 max-w-[86%]", message.role === "user" && "flex flex-col items-end")}>
              <div
                className={cn(
                  "rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed",
                  message.role === "user"
                    ? "bg-foreground text-white"
                    : "border border-border bg-white text-foreground shadow-soft"
                )}
              >
                <p className="whitespace-pre-wrap">{message.content}</p>
              </div>

              {message.attachments?.length > 0 && (
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {message.attachments.map((attachment) => (
                    <li
                      key={attachment.file_uri ?? attachment.name}
                      className="flex items-center gap-1 rounded-full border border-border bg-white px-2 py-0.5 text-[10.5px] text-muted-foreground"
                    >
                      <Paperclip size={9} /> {attachment.name}
                    </li>
                  ))}
                </ul>
              )}

              {message.applied_files?.length > 0 && (
                <AppliedFiles files={message.applied_files} checkpointId={message.checkpoint_id} />
              )}

              {message.steps?.length > 0 && (
                <p className="mt-1.5 text-[10.5px] font-medium text-muted-foreground">
                  {message.steps.length} step plan · shown in the run panel
                </p>
              )}
            </div>
          </div>
        ))}

        {pending && (
          <div className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-gradient text-white">
              <Sparkles size={13} />
            </span>
            <span className="flex items-center gap-1 rounded-2xl border border-border bg-white px-3 py-2.5 shadow-soft">
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-muted-foreground/60"
                  style={{ animationDelay: `${dot * 0.18}s` }}
                />
              ))}
            </span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}