import { useEffect } from "react";
import { FileCode2 } from "lucide-react";

export default function CodeEditor({ file, value, onChange, onSave, dirty, saving }) {
  useEffect(() => {
    const handler = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        onSave();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onSave]);

  if (!file) {
    return (
      <div className="grid h-full place-items-center bg-white p-6 text-center">
        <div className="flex flex-col items-center gap-2">
          <FileCode2 size={20} className="text-muted-foreground/50" />
          <p className="text-[12.5px] text-muted-foreground">Pick a file to edit its code.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-mono text-[11.5px] font-medium text-foreground">{file.path}</span>
          {dirty && (
            <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-600">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> unsaved
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onSave}
          disabled={!dirty || saving}
          className="rounded-lg bg-foreground px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity disabled:opacity-30"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>

      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
        className="min-h-0 flex-1 resize-none bg-white px-4 py-3 font-mono text-[12.5px] leading-6 text-foreground outline-none"
      />
    </div>
  );
}