import { Paperclip, ArrowUp, Mic, Square } from "lucide-react";

export default function AssistantComposer({ value, onChange, onSend, sending, onStop, uploading, onFiles }) {
  const submit = () => {
    if (!value.trim() || sending) return;
    onSend();
  };

  return (
    <div className="border-t border-border bg-background/80 px-3 py-3 backdrop-blur sm:px-5">
      <div className="mx-auto max-w-3xl">
        <div className="rounded-[20px] border border-border bg-white p-2 shadow-soft transition-all focus-within:border-primary/30 focus-within:shadow-lift">
          <label htmlFor="assistant-input" className="sr-only">
            Message the assistant
          </label>
          <textarea
            id="assistant-input"
            rows={2}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                submit();
              }
            }}
            placeholder="Describe a goal for your business. Shift + Enter for a new line."
            className="max-h-40 w-full resize-none bg-transparent px-2.5 py-2 text-[14px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/80"
          />

          <div className="flex items-center justify-between gap-2 px-1 pb-0.5">
            <div className="flex items-center gap-0.5">
              <label
                className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11.5px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                title="Attach files"
              >
                <Paperclip size={13} />
                <span className="hidden sm:inline">{uploading ? "Uploading…" : "Attach"}</span>
                <input type="file" multiple className="hidden" onChange={(event) => onFiles(event.target.files)} />
              </label>
              <button
                type="button"
                disabled
                title="Voice conversation is not connected yet"
                aria-label="Voice conversation (not available yet)"
                className="grid h-7 w-7 cursor-not-allowed place-items-center rounded-lg text-muted-foreground/40"
              >
                <Mic size={13} />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {sending && (
                <button
                  type="button"
                  onClick={onStop}
                  className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Square size={10} /> Stop
                </button>
              )}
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
        </div>
        <p className="mt-1.5 text-center text-[10px] text-muted-foreground">
          With a project attached, changes are written straight into its files. The virtual computer is not connected yet.
        </p>
      </div>
    </div>
  );
}