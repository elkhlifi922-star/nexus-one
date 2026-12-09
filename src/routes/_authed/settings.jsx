import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Cpu, LogOut, Monitor, Rocket, Sparkles, User } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { engineStatus } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/settings")({
  head: () => ({ meta: [{ title: "Settings — NEXUS ONE" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { user, logout } = useAuth();
  const engines = useQuery({ queryKey: ["engine-status"], queryFn: () => engineStatus() });

  const rows = [
    { icon: Sparkles, label: "Assistant engine", ready: true, note: "Connected through the workspace model gateway" },
    {
      icon: Monitor,
      label: "Virtual computer",
      ready: Boolean(engines.data?.virtualComputer?.wsUrl),
      note: engines.data?.virtualComputer?.wsUrl ? "Engine address configured" : "No engine connected",
    },
    { icon: Cpu, label: "Build generation", ready: false, note: "Not connected — projects start from a scaffold" },
    { icon: Rocket, label: "Publishing", ready: false, note: "Not connected — nothing is deployed yet" },
  ];

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8 sm:py-10">
      <h1 className="font-heading text-2xl font-extrabold tracking-tight text-foreground">Settings</h1>
      <p className="mt-1.5 text-[12.5px] text-muted-foreground">Your account, and what is connected in this workspace.</p>

      <section className="mt-6 rounded-2xl border border-border bg-white p-4">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          <User size={11} /> Account
        </p>
        <div className="mt-3 space-y-2">
          <Row label="Name" value={user?.full_name || "—"} />
          <Row label="Email" value={user?.email || "—"} />
          <Row label="Role" value={user?.role === "admin" ? "Admin" : "Member"} />
        </div>
      </section>

      <section className="mt-3 rounded-2xl border border-border bg-white p-4">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          <Cpu size={11} /> Engines
        </p>
        <ul className="mt-3 divide-y divide-border">
          {rows.map((row) => {
            const Icon = row.icon;
            return (
              <li key={row.label} className="flex items-center gap-3 py-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <Icon size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-foreground">{row.label}</p>
                  <p className="text-[11px] text-muted-foreground">{row.note}</p>
                </div>
                <span
                  className={
                    "shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide " +
                    (row.ready
                      ? "border-emerald-200 bg-emerald-50 text-emerald-600"
                      : "border-border bg-muted text-muted-foreground")
                  }
                >
                  {row.ready ? "Ready" : "Offline"}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-3 rounded-2xl border border-border bg-white p-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Appearance</p>
        <p className="mt-2 text-[12.5px] text-foreground">Light — NEXUS ONE is designed in light mode.</p>
      </section>

      <button
        type="button"
        onClick={() => logout()}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-border bg-white px-4 py-3 text-[12.5px] font-semibold text-foreground transition-colors hover:bg-muted"
      >
        <LogOut size={14} /> Sign out
      </button>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[11.5px] text-muted-foreground">{label}</span>
      <span className="truncate text-[12px] font-semibold text-foreground">{value}</span>
    </div>
  );
}