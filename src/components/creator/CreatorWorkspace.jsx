import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Code2, Eye, FolderTree, PanelRight } from "lucide-react";
import { base44 } from "@/api/base44Client";
import WorkspaceHeader from "@/components/creator/WorkspaceHeader";
import FileExplorer from "@/components/creator/FileExplorer";
import PreviewPane from "@/components/creator/PreviewPane";
import CodeEditor from "@/components/creator/CodeEditor";
import ProjectPanel from "@/components/creator/ProjectPanel";
import { buildPreviewDocument, runProjectChecks } from "@/lib/preview";
import { runFunctionalChecks } from "@/lib/functional-test";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

function languageFor(path) {
  if (path.endsWith(".html")) return "html";
  if (path.endsWith(".css")) return "css";
  if (path.endsWith(".js")) return "javascript";
  if (path.endsWith(".json")) return "json";
  return "text";
}

export default function CreatorWorkspace({ projectId }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const wide = useMediaQuery("(min-width: 1280px)");

  const [activePath, setActivePath] = useState("index.html");
  const [draftState, setDraftState] = useState({ id: null, value: "" });
  const [tab, setTab] = useState("preview");
  const [device, setDevice] = useState("desktop");
  const [checks, setChecks] = useState(null);
  const [testing, setTesting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  const query = useQuery({
    queryKey: ["project", projectId],
    queryFn: async () => {
      const [project, filePage, activityPage] = await Promise.all([
        base44.entities.Project.get(projectId),
        base44.entities.ProjectFile.filter({ project_id: projectId }, { sort: "created_date", limit: 100 }),
        base44.entities.ProjectActivity.filter({ project_id: projectId }, { sort: "-created_date", limit: 60 }),
      ]);
      return { project, files: filePage.items ?? [], activity: activityPage.items ?? [] };
    },
  });

  const project = query.data?.project;
  const files = query.data?.files ?? [];
  const activity = query.data?.activity ?? [];

  const activeFile = files.find((file) => file.path === activePath) ?? files[0];
  const draft = draftState.id === activeFile?.id ? draftState.value : activeFile?.content ?? "";
  const dirty = Boolean(activeFile) && draft !== activeFile.content;

  const previewFiles = useMemo(
    () => files.map((file) => (file.id === activeFile?.id ? { ...file, content: draft } : file)),
    [files, activeFile?.id, draft]
  );

  const previewDocument = useMemo(() => buildPreviewDocument(previewFiles), [previewFiles, reloadKey]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["project", projectId] });

  const logActivity = (kind, message, detail) =>
    base44.entities.ProjectActivity.create({ project_id: projectId, kind, message, detail });

  const saveFile = async () => {
    if (!activeFile || !dirty) return;
    setSaving(true);
    try {
      await base44.entities.ProjectFile.update(activeFile.id, { content: draft });
      await logActivity("saved", `Saved ${activeFile.path}`);
      await refresh();
      toast.success("File saved");
    } catch {
      toast.error("The file could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const addFile = async (path) => {
    const clean = path.trim();
    if (!clean) return;
    if (files.some((file) => file.path === clean)) {
      toast.error("A file with that name already exists.");
      return;
    }
    try {
      await base44.entities.ProjectFile.create({
        project_id: projectId,
        path: clean,
        language: languageFor(clean),
        content: "",
      });
      await logActivity("file_added", `Added ${clean}`);
      setActivePath(clean);
      setTab("code");
      await refresh();
    } catch {
      toast.error("The file could not be created.");
    }
  };

  const run = async () => {
    setReloadKey((value) => value + 1);
    setTab("preview");
    try {
      await logActivity("run", "Preview rebuilt");
      await refresh();
    } catch {
      /* preview still refreshed locally */
    }
  };

  // Two layers on purpose: structure checks read the files, runtime checks load
  // the page in a real frame and watch its scripts run.
  const test = async () => {
    if (testing) return;
    setTesting(true);
    try {
      const structure = runProjectChecks(previewFiles).map((check) => ({ ...check, kind: "structure" }));
      setChecks(structure);
      // The side panel is always visible on wide screens; only small screens need the sheet.
      if (!wide) setPanelOpen(true);

      const runtime = await runFunctionalChecks(previewDocument);
      const results = [...structure, ...runtime];
      setChecks(results);

      const issues = results.filter((item) => item.severity !== "pass");
      await logActivity(
        "tested",
        issues.length ? `Test found ${issues.length} issue${issues.length > 1 ? "s" : ""}` : "Test passed",
        `Structure: ${structure.length} checks · Runtime: ${runtime.length} checks`
      );
      for (const issue of issues) {
        await logActivity(issue.severity === "error" ? "error" : "tested", issue.message, issue.detail);
      }
      await refresh();
    } catch {
      /* results are already visible */
    } finally {
      setTesting(false);
    }
  };

  const rename = async (name) => {
    try {
      await base44.entities.Project.update(projectId, { name });
      await logActivity("renamed", `Renamed to ${name}`);
      await refresh();
      toast.success("Project renamed");
    } catch {
      toast.error("The project could not be renamed.");
    }
  };

  const removeProject = async () => {
    if (!window.confirm("Delete this project and all of its files?")) return;
    try {
      await base44.entities.ProjectFile.deleteMany({ project_id: projectId });
      await base44.entities.ProjectActivity.deleteMany({ project_id: projectId });
      await base44.entities.Project.delete(projectId);
      queryClient.removeQueries({ queryKey: ["project", projectId] });
      navigate({ to: "/projects" });
    } catch {
      toast.error("The project could not be deleted.");
    }
  };

  const openFile = (path) => {
    setActivePath(path);
    setTab("code");
    setFilesOpen(false);
  };

  if (query.isLoading) {
    return (
      <div className="grid h-[60vh] place-items-center">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    );
  }

  if (query.isError || !project) {
    return (
      <div className="mx-auto max-w-md px-6 py-24 text-center">
        <p className="text-[15px] font-semibold text-foreground">This project could not be opened</p>
        <p className="mt-2 text-[12.5px] text-muted-foreground">It may have been deleted, or it belongs to another account.</p>
        <button
          type="button"
          onClick={() => navigate({ to: "/projects" })}
          className="mt-5 rounded-xl bg-brand-gradient px-4 py-2 text-[12.5px] font-semibold text-white"
        >
          Back to projects
        </button>
      </div>
    );
  }

  const explorer = (
    <FileExplorer files={files} activePath={activeFile?.path} onOpen={openFile} onAdd={addFile} onRemove={removeFile} />
  );

  async function removeFile(path) {
    const file = files.find((item) => item.path === path);
    if (!file) return;
    if (files.length <= 1) {
      toast.error("A project needs at least one file.");
      return;
    }
    try {
      await base44.entities.ProjectFile.delete(file.id);
      await logActivity("file_removed", `Removed ${file.path}`);
      if (activePath === file.path) setActivePath("index.html");
      await refresh();
    } catch {
      toast.error("The file could not be removed.");
    }
  }

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col lg:h-screen">
      <WorkspaceHeader
        project={project}
        onRun={run}
        onTest={test}
        onPublish={() => setPublishOpen(true)}
      />

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[200px] shrink-0 border-r border-border bg-background/60 lg:block">{explorer}</aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-border bg-white px-2 py-1.5">
            <div className="flex rounded-lg bg-muted p-0.5">
              <button
                type="button"
                onClick={() => setTab("preview")}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition-all",
                  tab === "preview" ? "bg-white text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Eye size={12} /> Preview
              </button>
              <button
                type="button"
                onClick={() => setTab("code")}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition-all",
                  tab === "code" ? "bg-white text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Code2 size={12} /> Code
              </button>
            </div>

            <div className="flex items-center gap-1 lg:hidden">
              <button
                type="button"
                onClick={() => setFilesOpen(true)}
                aria-label="Open files"
                className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <FolderTree size={14} />
              </button>
              <button
                type="button"
                onClick={() => setPanelOpen(true)}
                aria-label="Open project panel"
                className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground xl:hidden"
              >
                <PanelRight size={14} />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1">
            {tab === "preview" ? (
              <PreviewPane
                document={previewDocument}
                device={device}
                onDeviceChange={setDevice}
                onReload={run}
              />
            ) : (
              <CodeEditor
                file={activeFile}
                value={draft}
                onChange={(value) => setDraftState({ id: activeFile?.id, value })}
                onSave={saveFile}
                dirty={dirty}
                saving={saving}
              />
            )}
          </div>
        </section>

        <aside className="hidden w-[300px] shrink-0 border-l border-border bg-white xl:flex xl:flex-col">
          <ProjectPanel
            project={project}
            projectId={projectId}
            files={files}
            activity={activity}
            checks={checks}
            testing={testing}
            onRename={rename}
            onDelete={removeProject}
            onTest={test}
            onRestored={refresh}
          />
        </aside>
      </div>

      <Sheet open={filesOpen} onOpenChange={setFilesOpen}>
        <SheetContent side="left" className="w-[280px] border-r border-border bg-background p-0">
          {explorer}
        </SheetContent>
      </Sheet>

      <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
        <SheetContent side="right" className="w-[320px] border-l border-border bg-white p-0">
          <ProjectPanel
            project={project}
            projectId={projectId}
            files={files}
            activity={activity}
            checks={checks}
            testing={testing}
            onRename={rename}
            onDelete={removeProject}
            onTest={test}
            onRestored={refresh}
          />
        </SheetContent>
      </Sheet>

      <Dialog open={publishOpen} onOpenChange={setPublishOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle className="text-[15px] font-bold text-foreground">Publishing is not connected yet</DialogTitle>
          <DialogDescription className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
            Your project is saved and can be previewed and tested here. Putting it online needs the deployment engine,
            which is not attached to this workspace yet — nothing was published.
          </DialogDescription>
          <button
            type="button"
            onClick={() => setPublishOpen(false)}
            className="mt-4 w-full rounded-xl border border-border px-3 py-2 text-[12.5px] font-semibold text-foreground hover:bg-muted"
          >
            Close
          </button>
        </DialogContent>
      </Dialog>
    </div>
  );
}