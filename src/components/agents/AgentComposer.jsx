import { ArrowUp } from "lucide-react";

export default function AgentComposer({ value, onChange, onSend, sending, agentName }) {
  const submit = () => {
    if (!value.trim() || sending) return;
    onSend();
  };

  return (
    <div className="border-t border-border bg-background/80 px-3 py-3 backdrop-blur sm:px-5">
      <div className="mx-auto max-w-2xl">
        <div className="rounded-[20px] border border-border bg-white p-2 shadow-soft transition-all focus-within:border-primary/30 focus-within:shadow-lift">
          <label htmlFor="agent-input" className="sr-only">
            Message {agentName}
          </label>
          <textarea
            id="agent-input"
            rows={2}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                submit();
              }
            }}
            placeholder={`Ask ${agentName} something about your business.`}
            className="max-h-40 w-full resize-none bg-transparent px-2.5 py-2 text-[14px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/80"
          />
          <div className="flex justify-end px-1 pb-0.5">
            <button
              type="button"
              onClick={submit}
              disabled={!value.trim() || sending}
              aria-label="Send message"
              className="grid h-9 w-9 place-items-center rounded-full bg-brand-gradient text-white shadow-[0_8px_20px_-8px_rgba(57,120,246,0.9)] transition-transform hover:scale-[1.05] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
            >
              <ArrowUp size={16} />
            </button>
          </div>
        </div>
        <p className="mt-1.5 text-center text-[10px] text-muted-foreground">
          This agent reads your project files. It does not change them.
        </p>
      </div>
    </div>
  );
}