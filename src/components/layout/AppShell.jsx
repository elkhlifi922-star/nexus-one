import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, Sparkles } from "lucide-react";
import Sidebar from "@/components/layout/Sidebar";
import { Logo } from "@/components/brand/Logo";
import { Sheet, SheetContent } from "@/components/ui/sheet";

export default function AppShell({ children }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[268px] border-r border-border bg-white/60 backdrop-blur-xl lg:block">
        <Sidebar />
      </aside>

      <div className="lg:pl-[268px]">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-xl lg:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-white text-foreground transition-colors hover:bg-muted"
          >
            <Menu size={17} />
          </button>
          <Logo size="sm" />
          <Link
            to="/assistant"
            aria-label="Open AI Assistant"
            className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-white text-primary transition-colors hover:bg-muted"
          >
            <Sparkles size={16} />
          </Link>
        </header>

        <main>{children}</main>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[292px] border-r border-border bg-white p-0">
          <Sidebar onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
  );
}