import { Link, useRouterState } from "@tanstack/react-router";
import {
  Home as HomeIcon,
  Wand2,
  Sparkles,
  Monitor,
  FolderKanban,
  FolderOpen,
  Bot,
  Settings as SettingsIcon,
  LogOut,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";

const GROUPS = [
  {
    label: "Workspace",
    items: [
      { to: "/", label: "Home", icon: HomeIcon },
      { to: "/creator", label: "AI Creator", icon: Wand2 },
      { to: "/assistant", label: "AI Assistant", icon: Sparkles },
      { to: "/virtual-computer", label: "Virtual Computer", icon: Monitor },
    ],
  },
  {
    label: "Library",
    items: [
      { to: "/projects", label: "My Projects", icon: FolderKanban },
      { to: "/files", label: "My Files", icon: FolderOpen },
      { to: "/agents", label: "AI Agents", icon: Bot },
    ],
  },
];

function isCurrent(path, to) {
  if (to === "/") return path === "/";
  return path === to || path.startsWith(`${to}/`);
}

function initials(name, email) {
  const source = (name || email || "N").trim();
  return (
    source
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "N"
  );
}

function NavItem({ item, active, onNavigate }) {
  const Icon = item.icon;
  return (
    <li>
      <Link
        to={item.to}
        onClick={onNavigate}
        className={cn(
          "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-all duration-200",
          active
            ? "bg-white text-foreground shadow-soft ring-1 ring-border"
            : "text-muted-foreground hover:bg-white/70 hover:text-foreground"
        )}
      >
        {active && (
          <span
            className="absolute left-0 top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-full bg-brand-gradient"
            aria-hidden="true"
          />
        )}
        <Icon
          size={17}
          strokeWidth={active ? 2.2 : 1.9}
          className={cn(
            "shrink-0 transition-colors",
            active ? "text-primary" : "text-muted-foreground/80 group-hover:text-foreground"
          )}
        />
        <span className="truncate">{item.label}</span>
      </Link>
    </li>
  );
}

export default function Sidebar({ onNavigate }) {
  const { user, logout } = useAuth();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[68px] items-center px-5">
        <Link to="/" onClick={onNavigate} className="transition-opacity hover:opacity-80">
          <Logo />
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        {GROUPS.map((group) => (
          <div key={group.label} className="mb-5">
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground/70">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <NavItem
                  key={item.to}
                  item={item}
                  active={isCurrent(pathname, item.to)}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="space-y-2 border-t border-border p-3">
        <NavItem
          item={{ to: "/settings", label: "Settings", icon: SettingsIcon }}
          active={isCurrent(pathname, "/settings")}
          onNavigate={onNavigate}
        />
        <div className="flex items-center gap-2.5 rounded-xl border border-border bg-white p-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-[11px] font-bold text-primary">
            {initials(user?.full_name, user?.email)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-semibold text-foreground">
              {user?.full_name || "Your account"}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">{user?.email || "—"}</p>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            aria-label="Sign out"
            title="Sign out"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}