import { useState } from "react";
import { cn } from "@/lib/utils";

export default function FileExplorer({ files = [], activePath, onOpen, onAdd, onRemove }) {
  const [adding, setAdding] = useState(false);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 items-center justify-between border-b border-border px-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Files</p>
        <button
          type="button"
          onClick={() => setAdding((value) => !value)}
          aria-label="Add file"
          className="grid h-6 w-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          +
        </button>
      </div>

      {adding && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const value = new FormData(event.currentTarget).get("path");
            if (value) {
              onAdd(String(value));
              setAdding(false);
            }
          }}
          className="border-b border-border p-2"
        >
          <input
            name="path"
            autoFocus
            placeholder="about.html"
            className="w-full rounded-md border border-input bg-white px-2 py-1 text-[11.5px] outline-none focus:border-primary"
          />
        </form>
      )}

      <ul className="flex-1 overflow-y-auto p-1.5">
        {files.map((file) => {
          const active = file.path === activePath;
          return (
            <li key={file.id} className="group relative">
              <button
                type="button"
                onClick={() => onOpen(file.path)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 pr-6 text-left text-[12px] transition-colors",
                  active
                    ? "bg-white font-semibold text-foreground shadow-sm ring-1 ring-border"
                    : "text-muted-foreground hover:bg-white/70 hover:text-foreground"
                )}
              >
                <span className="truncate">{file.path}</span>
              </button>
              <button
                type="button"
                onClick={() => onRemove(file.path)}
                aria-label={`Delete ${file.path}`}
                className="absolute right-1 top-1/2 hidden h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-[13px] text-muted-foreground group-hover:flex hover:text-red-600"
              >
                ×
              </button>
            </li>
          );
        })}
        {files.length === 0 && (
          <li className="px-2 py-3 text-[11.5px] leading-relaxed text-muted-foreground">No files yet.</li>
        )}
      </ul>
    </div>
  );
}