import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { FileText, Home, KeyRound, ListTodo, LogOut, Menu, Table2 } from "lucide-react";

import { apiGet } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import type { TableSummary } from "../api/types";
import { cn } from "../lib/cn";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { SetPinDialog } from "../components/SetPinDialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "../components/ui/sheet";
import { PROJECT_CODENAME } from "../config/project";

type TablesResponse = { tables: TableSummary[] };

function groupTables(tables: TableSummary[]) {
  const map = new Map<string, TableSummary[]>();
  for (const t of tables) {
    const arr = map.get(t.group) ?? [];
    arr.push(t);
    map.set(t.group, arr);
  }
  for (const [k, arr] of map.entries()) {
    arr.sort((a, b) => a.label.localeCompare(b.label));
    map.set(k, arr);
  }
  return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
}

export function AppShell() {
  const auth = useAuth();
  const nav = useNavigate();
  const [tables, setTables] = useState<TableSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);

  useEffect(() => {
    apiGet<TablesResponse>("/api/meta/tables")
      .then((r) => setTables(r.tables))
      .catch((e: unknown) => {
        const status = typeof e === "object" && e && "status" in e ? Number((e as any).status) : null;
        if (status === 401) {
          auth.logout().finally(() => nav("/login", { replace: true }));
          return;
        }
        setError(typeof e === "object" ? JSON.stringify(e) : String(e));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const grouped = useMemo(() => {
    const list = (tables ?? []).filter((t) => t.name !== "imported_documents");
    return groupTables(list);
  }, [tables]);

  function SidebarContent(props: { onNavigate?: () => void }) {
    return (
      <div className="flex h-full flex-col gap-3">
        <div className="px-2 pt-2">
          <div className="flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Table2 className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold">{PROJECT_CODENAME}</div>
              <div className="text-xs text-muted-foreground">Table viewer + CRUD</div>
            </div>
          </div>
        </div>

        <nav className="grid gap-1 px-2">
          <NavLink
            to="/"
            onClick={props.onNavigate}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                isActive && "bg-accent text-accent-foreground",
              )
            }
          >
            <Home className="h-4 w-4" />
            Home
          </NavLink>
          <NavLink
            to="/lists"
            onClick={props.onNavigate}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                isActive && "bg-accent text-accent-foreground",
              )
            }
          >
            <ListTodo className="h-4 w-4" />
            View to-do lists
          </NavLink>
          <NavLink
            to="/documents"
            onClick={props.onNavigate}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                isActive && "bg-accent text-accent-foreground",
              )
            }
          >
            <FileText className="h-4 w-4" />
            Imported Documents
          </NavLink>
        </nav>

        <div className="px-4 pt-1 text-xs font-medium text-muted-foreground">Tables</div>

        <div className="min-h-0 flex-1 overflow-auto px-2 pb-3">
          {error ? (
            <div className="rounded-lg border bg-destructive/10 px-3 py-2 text-xs text-destructive">
              Sidebar error: {error}
            </div>
          ) : tables === null ? (
            <div className="px-2 py-2 text-xs text-muted-foreground">Loading tables…</div>
          ) : (
            <div className="grid gap-4">
              {grouped.map(([group, groupTables]) => (
                <section key={group}>
                  <div className="px-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {group}
                  </div>
                  <div className="mt-2 grid gap-1">
                    {groupTables.map((t) => (
                      <NavLink
                        key={t.name}
                        to={`/tables/${t.name}`}
                        onClick={props.onNavigate}
                        className={({ isActive }) =>
                          cn(
                            "flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                            isActive && "bg-accent text-accent-foreground",
                          )
                        }
                      >
                        <span className="truncate">{t.label}</span>
                        {t.read_only ? <Badge variant="outline">RO</Badge> : null}
                      </NavLink>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>

        <div className="border-t px-2 py-2">
          <Button
            type="button"
            variant="ghost"
            className="w-full justify-start"
            onClick={() => auth.logout().finally(() => nav("/login", { replace: true }))}
          >
            <LogOut className="h-4 w-4" />
            Logout
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/30">
      <div className="flex min-h-screen">
        <aside className="hidden w-72 shrink-0 border-r bg-background/60 backdrop-blur md:block">
          <SidebarContent />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-background/70 px-4 backdrop-blur">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0">
                <SheetHeader className="border-b p-4">
                  <SheetTitle>Navigation</SheetTitle>
                </SheetHeader>
                <SidebarContent onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>

            <div className="text-sm font-semibold">{PROJECT_CODENAME}</div>

            <div className="ml-auto flex items-center gap-2">
              {auth.user ? (
                <>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" className="gap-2">
                        <span className="hidden sm:inline">
                          {auth.user.first_name} {auth.user.last_name}
                        </span>
                        <Badge variant="secondary" className="ml-1">
                          {auth.user.permission_level}
                        </Badge>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem disabled>
                        Signed in as {auth.user.first_name} {auth.user.last_name}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => setPinDialogOpen(true)}>
                        <KeyRound className="mr-2 h-4 w-4" />
                        Change my PIN
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => auth.logout().finally(() => nav("/login", { replace: true }))}>
                        <LogOut className="mr-2 h-4 w-4" />
                        Logout
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <SetPinDialog
                    open={pinDialogOpen}
                    onOpenChange={setPinDialogOpen}
                    personId={null}
                  />
                </>
              ) : null}
            </div>
          </header>

          <main className="flex-1 p-4 md:p-6">
            <div className="mx-auto w-full max-w-6xl">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

