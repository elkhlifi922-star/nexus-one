import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowUp, Sparkles, Wand2 } from "lucide-react";
import ShortcutGrid from "@/components/home/ShortcutGrid";
import { cn } from "@/lib/utils";

export default function HomeHero() {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [mode, setMode] = useState("build");

  const submit = (event) => {
    event?.preventDefault();
    const prompt = value.trim();
    if (!prompt) return;
    navigate(
      mode === "build"
        ? { to: "/creator", search: { prompt } }
        : { to: "/assistant", search: { prompt } }
    );
  };

  return (
    <section className="relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/2 h-72 w-[38rem] max-w-full -translate-x-1/2 rounded-full bg-brand-soft opacity-70 blur-3xl"
      />

      <div className="relative flex flex-col items-center text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-white/80 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground shadow-soft backdrop-blur">
          <span className="h-1.5 w-1.5 rounded-full bg-brand-gradient animate-pulse-soft" aria-hidden="true" />
          NEXUS ONE
        </span>

        <h1 className="mt-7 font-heading text-[34px] font-extrabold leading-[1.06] tracking-tight text-foreground sm:text-5xl md:text-[58px]">
          Your Intelligence.
          <br />
          <span className="text-gradient">Your Digital World.</span>
        </h1>

        <p className="mt-5 max-w-xl text-[14.5px] leading-relaxed text-muted-foreground sm:text-[15.5px]">
          The workspace for founders and business owners. Describe what your business needs in plain words, and
          NEXUS ONE builds it, researches it and runs it for you. No code, no technical setup.
        </p>

        <form onSubmit={submit} className="mt-9 w-full max-w-2xl">
          <div className="rounded-[24px] border border-border bg-white p-2.5 shadow-lift transition-all duration-300 focus-within:border-primary/30">
            <label htmlFor="nexus-command" className="sr-only">
              What do you want to accomplish today?
            </label>
            <textarea
              id="nexus-command"
              rows={2}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) submit(event);
              }}
              placeholder="What do you want to accomplish today?"
              className="w-full resize-none bg-transparent px-3.5 pt-3 text-[15px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/80 sm:text-base"
            />

            <div className="mt-1 flex items-center justify-between gap-2 px-1 pb-0.5">
              <div className="flex rounded-full bg-muted p-0.5">
                <button
                  type="button"
                  onClick={() => setMode("build")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-all duration-200",
                    mode === "build" ? "bg-white text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Wand2 size={13} /> Build
                </button>
                <button
                  type="button"
                  onClick={() => setMode("ask")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-all duration-200",
                    mode === "ask" ? "bg-white text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Sparkles size={13} /> Ask
                </button>
              </div>

              <button
                type="submit"
                disabled={!value.trim()}
                aria-label={mode === "build" ? "Start building" : "Ask the assistant"}
                className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-white shadow-[0_8px_22px_-8px_rgba(57,120,246,0.9)] transition-transform duration-200 hover:scale-[1.05] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
              >
                <ArrowUp size={17} />
              </button>
            </div>
          </div>
        </form>

        <ShortcutGrid />
      </div>
    </section>
  );
}