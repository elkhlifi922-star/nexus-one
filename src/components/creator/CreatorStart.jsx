import { useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Globe, Layers, Paperclip, Sparkles, X, ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { buildStarterFiles, projectNameFromPrompt } from "@/lib/starter-project";
import { cn } from "@/lib/utils";

function TypeButton({ active, onClick, icon: Icon, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-all duration-200 " +
        (active ? "bg-white text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")
      }
    >
      <Icon size={13} /> {label}
    </button>
  );
}

export default function CreatorStart({ initialPrompt = "", initialType = "website" }) {
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState(initialPrompt);
  const [type, setType] = useState(initialType === "webapp" ? "webapp" : "website");
  const [uploads, setUploads] = useState([]);
  const [uploading, setUploading] = useState(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const filesRef = useRef(null);
  const designRef = useRef(null);

  const addFiles = async (fileList, kind) => {
    if (!fileList?.length) return;
    setUploading(kind);
    setError("");
    try {
      const added = [];
      for (const file of Array.from(fileList)) {
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
        added.push({ name: file.name, file_uri, mime: file.type, size: file.size, kind });
      }
      setUploads((current) => [...current, ...added]);
    } catch {
      setError("That file could not be uploaded. Try a smaller file.");
    } finally {
      setUploading(null);
    }
  };

  const start = async (event) => {
    event.preventDefault();
    if (!prompt.trim() || starting) return;
    setStarting(true);
    setError("");
    try {
      const project = await base44.entities.Project.create({
        name: projectNameFromPrompt(prompt),
        description: prompt.trim(),
        type,
        status: "scaffold",
        engine_state: "not_connected",
        last_opened: new Date().toISOString(),
      });

      const files = buildStarterFiles({ prompt: prompt.trim(), type });
      await base44.entities.ProjectFile.bulkCreate(files.map((file) => ({ ...file, project_id: project.id })));
      await base44.entities.ProjectActivity.create({
        project_id: project.id,
        kind: "created",
        message: "Project created from your description",
        detail: "Starter page generated locally — the AI build engine is not connected yet.",
      });

      if (uploads.length) {
        await base44.entities.AppFile.bulkCreate(
          uploads.map((upload) => ({ ...upload, project_id: project.id }))
        );
      }

      navigate({ to: "/creator", search: { project: project.id } });
    } catch {
      setError("The project could not be created. Please try again.");
      setStarting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand-soft text-primary">
          <Sparkles size={15} />
        </span>
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">AI Creator</p>
      </div>

      <h1 className="mt-5 font-heading text-[30px] font-extrabold leading-tight tracking-tight text-foreground sm:text-[38px]">
        What do you want to build today?
      </h1>
      <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed text-muted-foreground">
        Describe it the way you would explain it to a designer. No technical words needed.
      </p>

      <div className="mt-7 rounded-[24px] border border-border bg-white p-4 shadow-soft transition-shadow focus-within:shadow-lift">
        <label htmlFor="creator-prompt" className="sr-only">
          Describe your project
        </label>
        <textarea
          id="creator-prompt"
          rows={5}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder="A website for my consulting business, with services, client results and a booking form…"
          className="w-full resize-none bg-transparent px-1 text-[14.5px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/70"
        />

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <div className="flex rounded-full bg-muted p-0.5">
            <TypeButton active={type === "website"} onClick={() => setType("website")} icon={Globe} label="Website" />
            <TypeButton active={type === "webapp"} onClick={() => setType("webapp")} icon={Layers} label="Web app" />
          </div>
        </div>

        {uploads.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {uploads.map((upload) => (
              <li
                key={upload.file_uri}
                className="flex items-center gap-1.5 rounded-full border border-border bg-muted/60 py-1 pl-2.5 pr-1.5 text-[11px] font-medium text-foreground"
              >
                {upload.kind === "reference" ? "Reference · " : ""}
                <span className="max-w-[160px] truncate">{upload.name}</span>
                <button
                  type="button"
                  onClick={() => setUploads((current) => current.filter((item) => item.file_uri !== upload.file_uri))}
                  aria-label={`Remove ${upload.name}`}
                  className="grid h-4 w-4 place-items-center rounded-full text-muted-foreground hover:bg-white hover:text-foreground"
                >
                  <X size={10} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex flex-wrap items-center gap-1">
            <input
              ref={filesRef}
              type="file"
              multiple
              className="hidden"
              onChange={(event) => addFiles(event.target.files, "upload")}
            />
            <input
              ref={designRef}
              type="file"
              className="hidden"
              onChange={(event) => addFiles(event.target.files, "reference")}
            />
            <button
              type="button"
              onClick={() => filesRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Paperclip size={13} /> {uploading === "upload" ? "Uploading…" : "Add files"}
            </button>
            <button
              type="button"
              onClick={() => designRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Layers size={13} /> {uploading === "reference" ? "Uploading…" : "Reference design"}
            </button>
          </div>

          <button
            type="button"
            disabled={!prompt.trim() || starting || Boolean(uploading)}
            onClick={(event) => start(event)}
            className="flex items-center gap-1.5 rounded-xl bg-brand-gradient px-4 py-2.5 text-[13px] font-semibold text-white shadow-[0_10px_26px_-12px_rgba(57,120,246,0.95)] transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
          >
            {starting ? "Creating…" : "Start building"} <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {error && <p className="mt-3 text-[12px] font-medium text-red-600">{error}</p>}

      <p className="mt-4 rounded-xl border border-dashed border-border bg-white/60 p-3 text-[11.5px] leading-relaxed text-muted-foreground">
        The AI build engine is not connected in this phase. Starting creates a real, editable project with a starter
        page you can shape right away — files are stored privately in your workspace.
      </p>
    </div>
  );
}