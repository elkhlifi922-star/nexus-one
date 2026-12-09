import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Trash2, Upload, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";

function formatSize(bytes) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function FilesManager() {
  const queryClient = useQueryClient();
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [opening, setOpening] = useState(null);

  const query = useQuery({
    queryKey: ["files"],
    queryFn: async () => {
      const page = await base44.entities.AppFile.list({ sort: "-created_date", limit: 100 });
      return page.items ?? [];
    },
  });

  const files = query.data ?? [];

  const upload = async (fileList) => {
    if (!fileList?.length) return;
    setUploading(true);
    try {
      const records = [];
      for (const file of Array.from(fileList)) {
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
        records.push({ name: file.name, file_uri, mime: file.type, size: file.size, kind: "upload" });
      }
      await base44.entities.AppFile.bulkCreate(records);
      await queryClient.invalidateQueries({ queryKey: ["files"] });
      toast.success(records.length > 1 ? "Files uploaded" : "File uploaded");
    } catch {
      toast.error("The upload failed. Try a smaller file.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const open = async (file) => {
    setOpening(file.id);
    try {
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: file.file_uri });
      window.open(signed_url, "_blank", "noopener");
    } catch {
      toast.error("That file could not be opened.");
    } finally {
      setOpening(null);
    }
  };

  const remove = async (file) => {
    if (!window.confirm(`Delete "${file.name}"?`)) return;
    try {
      await base44.entities.AppFile.delete(file.id);
      await queryClient.invalidateQueries({ queryKey: ["files"] });
    } catch {
      toast.error("The file could not be deleted.");
    }
  };

  return (
    <div>
      <input ref={inputRef} type="file" multiple className="hidden" onChange={(event) => upload(event.target.files)} />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-white/60 px-4 py-6 text-[12.5px] font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-60"
      >
        {uploading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
        {uploading ? "Uploading…" : "Upload files"}
      </button>

      {query.isLoading && (
        <div className="mt-4 grid h-24 place-items-center">
          <Loader2 size={18} className="animate-spin text-muted-foreground" />
        </div>
      )}

      {!query.isLoading && files.length === 0 && (
        <p className="mt-4 rounded-2xl border border-dashed border-border bg-white/60 p-5 text-center text-[12px] text-muted-foreground">
          No files yet. Upload a brief, a logo or a document to work with.
        </p>
      )}

      {files.length > 0 && (
        <ul className="mt-4 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-3 p-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
                <FileText size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-foreground">{file.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {formatSize(file.size)} · {formatDate(file.created_date)}
                  {file.kind === "reference" ? " · reference design" : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => open(file)}
                aria-label={`Open ${file.name}`}
                className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {opening === file.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              </button>
              <button
                type="button"
                onClick={() => remove(file)}
                aria-label={`Delete ${file.name}`}
                className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
        <Upload size={11} /> Uploads are stored privately; download links expire shortly after they are created.
      </p>
    </div>
  );
}