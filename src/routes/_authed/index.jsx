import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import HomeHero from "@/components/home/HomeHero";
import RecentProjects from "@/components/home/RecentProjects";
import RecentTasks from "@/components/home/RecentTasks";
import { base44 } from "@/api/base44Client";

export const Route = createFileRoute("/_authed/")({
  head: () => ({
    meta: [
      { title: "NEXUS ONE — Your Intelligence. Your Digital World." },
      {
        name: "description",
        content:
          "Build your website or app, delegate research and tasks, and let an autonomous assistant run a virtual computer for you.",
      },
    ],
  }),
  component: HomePage,
});

function formatWhen(value) {
  if (!value) return "";
  const date = new Date(value);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function HomePage() {
  const projectsQuery = useQuery({
    queryKey: ["projects", "recent"],
    queryFn: async () => {
      const page = await base44.entities.Project.list({ sort: "-created_date", limit: 4 });
      return page.items ?? [];
    },
  });

  const threadsQuery = useQuery({
    queryKey: ["threads", "recent"],
    queryFn: async () => {
      const page = await base44.entities.Thread.list({ sort: "-created_date", limit: 4 });
      return page.items ?? [];
    },
  });

  const projects = (projectsQuery.data ?? []).map((project) => ({
    id: project.id,
    name: project.name,
    type: project.type,
    updated: formatWhen(project.created_date),
  }));

  const tasks = (threadsQuery.data ?? []).map((thread) => ({
    id: thread.id,
    title: thread.title,
    when: formatWhen(thread.created_date),
  }));

  return (
    <div className="mx-auto w-full max-w-5xl px-5 pb-20 pt-12 sm:px-8 sm:pt-16">
      <HomeHero />

      <div className="mt-16 grid gap-10 border-t border-border pt-10 sm:grid-cols-2 sm:gap-8">
        <RecentProjects items={projects} />
        <RecentTasks items={tasks} />
      </div>

      <p className="mt-14 text-center text-[11px] leading-relaxed text-muted-foreground/70">
        NEXUS ONE runs in your own workspace. Your projects and conversations belong to your account only.
      </p>
    </div>
  );
}