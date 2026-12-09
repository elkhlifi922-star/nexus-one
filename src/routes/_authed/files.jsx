import { createFileRoute } from "@tanstack/react-router";
import FilesManager from "@/components/files/FilesManager";

export const Route = createFileRoute("/_authed/files")({
  head: () => ({ meta: [{ title: "My Files — NEXUS ONE" }] }),
  component: FilesPage,
});

function FilesPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8 sm:py-10">
      <h1 className="font-heading text-2xl font-extrabold tracking-tight text-foreground">My Files</h1>
      <p className="mt-1.5 max-w-xl text-[12.5px] leading-relaxed text-muted-foreground">
        Files you upload here are stored privately in your workspace. They can be attached to a project or shared with
        the assistant.
      </p>

      <div className="mt-6">
        <FilesManager />
      </div>
    </div>
  );
}