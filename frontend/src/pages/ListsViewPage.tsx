import { useEffect, useMemo, useState } from "react";
import { Calendar, ClipboardList, ListTodo, User } from "lucide-react";

import { apiGet, apiPatch } from "../api/client";
import type { ListResponse } from "../api/types";
import { cn } from "../lib/cn";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";

type TodoListRow = {
  id: number;
  name: string;
  owner_id: number;
  is_personal?: number | boolean;
  created_at: string | null;
  updated_at: string | null;
};

type TaskRow = {
  id: number;
  list_id: number;
  owner_id: number;
  is_personal?: number | boolean;
  sub_owner: string | null;
  project_id: number | null;
  description: string;
  due_date: string | null;
  priority: string | null;
  status: string;
  progress_notes: string | null;
  duration_minutes: number | null;
  sort_order: number | null;
  do_today_position: number | null;
  created_at: string | null;
  updated_at: string | null;
};

type LookupItem = { id: number; label: string };
type ProjectRow = { id: number; name: string; color: string | null };

function formatDate(s: string | null): string {
  if (!s) return "—";
  try {
    const d = new Date(s);
    return isNaN(d.getTime()) ? s : d.toLocaleDateString(undefined, { dateStyle: "short" });
  } catch {
    return s;
  }
}

function statusClass(status: string): string {
  if (status === "not_started") return "bg-red-100 text-red-800 border-red-200";
  if (status === "in_progress") return "bg-orange-100 text-orange-800 border-orange-200";
  if (status === "done") return "bg-green-100 text-green-800 border-green-200";
  if (status === "cancelled") return "bg-slate-100 text-slate-700 border-slate-200";
  return "";
}

function priorityClass(priority: string | null): string {
  if (!priority) return "";
  const p = priority.toLowerCase();
  if (p === "high") return "bg-purple-900 text-purple-50 border-purple-900";
  if (p === "medium") return "bg-purple-600 text-purple-50 border-purple-600";
  if (p === "low") return "bg-purple-200 text-purple-900 border-purple-200";
  return "";
}

function projectStyle(color: string | null | undefined): React.CSSProperties | undefined {
  if (!color) return undefined;
  return {
    backgroundColor: color,
    borderColor: color,
    color: "#ffffff",
  };
}

export function ListsViewPage() {
  const [lists, setLists] = useState<TodoListRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [peopleLabels, setPeopleLabels] = useState<Record<number, string>>({});
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingOrderFor, setSavingOrderFor] = useState<number | null>(null);
  const [dragInfo, setDragInfo] = useState<{ listId: number; fromIndex: number } | null>(null);
  const [openNotes, setOpenNotes] = useState<Record<number, boolean>>({});
  const [notesDraft, setNotesDraft] = useState<Record<number, string>>({});
  const [statusDraft, setStatusDraft] = useState<Record<number, string>>({});
  const [priorityDraft, setPriorityDraft] = useState<Record<number, string | null>>({});
  const [savingTaskDetails, setSavingTaskDetails] = useState<number | null>(null);
  const [savingDoToday, setSavingDoToday] = useState<number | null>(null);
  const [doTodayError, setDoTodayError] = useState<string | null>(null);
  const [selectedListIds, setSelectedListIds] = useState<number[]>([]);

  const STATUS_OPTIONS = ["not_started", "in_progress", "done", "cancelled"];
  const PRIORITY_OPTIONS = ["high", "medium", "low", "urgent"];

  const visibleLists = useMemo(() => {
    if (!selectedListIds.length) return lists;
    const set = new Set(selectedListIds);
    return lists.filter((l) => set.has(l.id));
  }, [lists, selectedListIds]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      apiGet<ListResponse<TodoListRow>>("/api/tables/todo_lists?limit=100"),
      apiGet<ListResponse<TaskRow>>("/api/tables/tasks?limit=500"),
      apiGet<{ items: LookupItem[] }>("/api/lookups/people?limit=200"),
      apiGet<ListResponse<ProjectRow>>("/api/tables/projects?limit=200"),
    ])
      .then(([listsRes, tasksRes, peopleRes, projectsRes]) => {
        setLists(listsRes.items);
        setTasks(tasksRes.items);
        const map: Record<number, string> = {};
        for (const p of peopleRes.items) {
          map[p.id] = p.label;
        }
        setPeopleLabels(map);
        setProjects(projectsRes.items);
      })
      .catch((e: unknown) => setError(typeof e === "object" ? JSON.stringify(e) : String(e)))
      .finally(() => setLoading(false));
  }, []);

  const { activeByListId, doTodayByListId, restActiveByListId, completedByListId } = useMemo(() => {
    const active: Record<number, TaskRow[]> = {};
    const doToday: Record<number, TaskRow[]> = {};
    const restActive: Record<number, TaskRow[]> = {};
    const completed: Record<number, TaskRow[]> = {};
    for (const t of tasks) {
      const listId = Number(t.list_id);
      const pos = t.do_today_position != null && t.do_today_position >= 1 && t.do_today_position <= 5 ? t.do_today_position : null;
      if (t.status === "done") {
        if (!completed[listId]) completed[listId] = [];
        completed[listId].push(t);
      } else {
        if (!active[listId]) active[listId] = [];
        active[listId].push(t);
        if (pos != null) {
          if (!doToday[listId]) doToday[listId] = [];
          doToday[listId].push(t);
        } else {
          if (!restActive[listId]) restActive[listId] = [];
          restActive[listId].push(t);
        }
      }
    }
    const sortByOrderAndDate = (arr: TaskRow[]) =>
      arr.sort((a, b) => {
        const ao = typeof a.sort_order === "number" ? a.sort_order : 0;
        const bo = typeof b.sort_order === "number" ? b.sort_order : 0;
        if (ao !== bo) return ao - bo;
        const aDate = a.due_date ? new Date(a.due_date).getTime() : 0;
        const bDate = b.due_date ? new Date(b.due_date).getTime() : 0;
        return aDate - bDate;
      });
    const sortDoToday = (arr: TaskRow[]) =>
      arr.sort((a, b) => (a.do_today_position ?? 99) - (b.do_today_position ?? 99));
    Object.values(active).forEach(sortByOrderAndDate);
    Object.values(doToday).forEach(sortDoToday);
    Object.values(restActive).forEach(sortByOrderAndDate);
    Object.values(completed).forEach(sortByOrderAndDate);
    return { activeByListId: active, doTodayByListId: doToday, restActiveByListId: restActive, completedByListId: completed };
  }, [tasks]);

  const projectById = useMemo(() => {
    const map: Record<number, ProjectRow> = {};
    for (const p of projects) map[p.id] = p;
    return map;
  }, [projects]);

  async function moveRestTask(listId: number, fromIndex: number, toIndex: number) {
    const listTasks = restActiveByListId[listId] ?? [];
    if (listTasks.length < 2) return;
    if (fromIndex === toIndex) return;
    if (fromIndex < 0 || fromIndex >= listTasks.length) return;
    if (toIndex < 0 || toIndex >= listTasks.length) return;

    const newOrder = [...listTasks];
    const [moved] = newOrder.splice(fromIndex, 1);
    newOrder.splice(toIndex, 0, moved);

    const sortMap: Record<number, number> = {};
    newOrder.forEach((t, idx) => {
      sortMap[t.id] = idx + 1;
    });

    setSavingOrderFor(moved.id);
    try {
      await Promise.all(
        newOrder.map((t) =>
          apiPatch<{ item: TaskRow }>(`/api/tables/tasks/${t.id}`, {
            sort_order: sortMap[t.id],
          }),
        ),
      );
      setTasks((prev) =>
        prev.map((t) => (sortMap[t.id] ? { ...t, sort_order: sortMap[t.id] } : t)),
      );
    } catch (e) {
      // keep best-effort; errors will show via toast if we add one later
      // eslint-disable-next-line no-console
      console.error("Failed to reorder tasks", e);
    } finally {
      setSavingOrderFor(null);
    }
  }

  const DO_TODAY_MAX = 5;

  async function addToDoToday(listId: number, task: TaskRow) {
    setDoTodayError(null);
    const doTodayTasks = doTodayByListId[listId] ?? [];
    const usedSlots = doTodayTasks.map((t) => t.do_today_position).filter((p): p is number => p != null);
    let slot = [1, 2, 3, 4, 5].find((s) => !usedSlots.includes(s)) ?? null;
    if (slot == null) {
      slot = 5;
      const at5 = doTodayTasks.find((t) => t.do_today_position === 5);
      if (at5) {
        setSavingDoToday(at5.id);
        try {
          const res = await apiPatch<{ item: TaskRow }>(`/api/tables/tasks/${at5.id}`, {
            do_today_position: null,
          });
          setTasks((prev) => prev.map((t) => (t.id === at5.id ? res.item : t)));
        } catch (e: unknown) {
          const msg = typeof e === "object" && e && "detail" in e
            ? (typeof (e as { detail: unknown }).detail === "string" ? (e as { detail: string }).detail : JSON.stringify((e as { detail: unknown }).detail))
            : typeof e === "object" && e && "message" in e ? String((e as Error).message) : "Failed to update";
          setDoTodayError(msg);
        } finally {
          setSavingDoToday(null);
        }
      }
    }
    setSavingDoToday(task.id);
    try {
      const res = await apiPatch<{ item: TaskRow }>(`/api/tables/tasks/${task.id}`, {
        do_today_position: slot,
      });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? res.item : t)));
    } catch (e: unknown) {
      const msg = typeof e === "object" && e && "detail" in e
        ? (typeof (e as { detail: unknown }).detail === "string" ? (e as { detail: string }).detail : JSON.stringify((e as { detail: unknown }).detail))
        : typeof e === "object" && e && "message" in e ? String((e as Error).message) : "Failed to add to Do Today. Restart the backend and ensure migrations are applied.";
      setDoTodayError(msg);
    } finally {
      setSavingDoToday(null);
    }
  }

  async function removeFromDoToday(task: TaskRow) {
    setDoTodayError(null);
    setSavingDoToday(task.id);
    try {
      const res = await apiPatch<{ item: TaskRow }>(`/api/tables/tasks/${task.id}`, {
        do_today_position: null,
      });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? res.item : t)));
    } catch (e: unknown) {
      const msg = typeof e === "object" && e && "detail" in e
        ? (typeof (e as { detail: unknown }).detail === "string" ? (e as { detail: string }).detail : JSON.stringify((e as { detail: unknown }).detail))
        : typeof e === "object" && e && "message" in e ? String((e as Error).message) : "Failed to remove from Do Today";
      setDoTodayError(msg);
    } finally {
      setSavingDoToday(null);
    }
  }

  async function saveTaskDetails(task: TaskRow) {
    const id = task.id;
    const hasNotes = Object.prototype.hasOwnProperty.call(notesDraft, id);
    const hasStatus = Object.prototype.hasOwnProperty.call(statusDraft, id);
    const hasPriority = Object.prototype.hasOwnProperty.call(priorityDraft, id);
    if (!hasNotes && !hasStatus && !hasPriority) return;

    const payload: Partial<TaskRow> & {
      progress_notes?: string | null;
      status?: string;
      priority?: string | null;
    } = {};
    if (hasNotes) {
      payload.progress_notes = (notesDraft[id] ?? "").trim() || null;
    }
    if (hasStatus) {
      payload.status = statusDraft[id] || task.status;
    }
    if (hasPriority) {
      payload.priority = priorityDraft[id] ?? task.priority ?? null;
    }

    setSavingTaskDetails(id);
    try {
      const res = await apiPatch<{ item: TaskRow }>(`/api/tables/tasks/${id}`, payload);
      const updated = res.item;
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...updated } : t)));
      setNotesDraft((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setStatusDraft((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setPriorityDraft((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("Failed to update task details", e);
    } finally {
      setSavingTaskDetails(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">To-Do Lists</h1>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">To-Do Lists</h1>
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <pre className="whitespace-pre-wrap">{error}</pre>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
          <ListTodo className="h-7 w-7 text-primary" />
          To-Do Lists
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Your lists and their tasks. Create and edit lists from the Tables → To-Do Lists table.
        </p>
      </div>

      {doTodayError ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {doTodayError}
        </div>
      ) : null}

      {/* List filter */}
      {lists.length > 0 ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Which lists do you want to see?</CardTitle>
            <p className="text-xs text-muted-foreground">
              Select one or more lists to focus this page. Leave everything unselected to show all lists.
            </p>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="text-xs font-medium text-muted-foreground sm:w-40">Visible lists</label>
              <select
                multiple
                value={selectedListIds.map(String)}
                onChange={(e) => {
                  const values = Array.from(e.target.selectedOptions).map((o) => Number(o.value));
                  setSelectedListIds(values);
                }}
                className="min-h-[3.5rem] w-full rounded-md border border-input bg-background px-2 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {lists.map((list) => {
                  const isPersonal = !!(list.is_personal === true || list.is_personal === 1);
                  const ownerLabel = peopleLabels[list.owner_id] ?? `User #${list.owner_id}`;
                  const label = `${list.name} — ${ownerLabel}${isPersonal ? " (Personal)" : ""}`;
                  return (
                    <option key={list.id} value={list.id}>
                      {label}
                    </option>
                  );
                })}
              </select>
            </div>
            <p className="mt-1 text-[0.7rem] text-muted-foreground">
              Tip: Hold Ctrl (Windows) or Command (Mac) to select multiple lists.
            </p>
          </CardContent>
        </Card>
      ) : null}

      <div className="max-h-[70vh] overflow-auto space-y-6">
      {visibleLists.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            <ClipboardList className="mx-auto h-12 w-12 opacity-50 mb-2" />
            <p>No to-do lists yet.</p>
            <p className="text-sm mt-1">Go to Tables → To-Do Lists and add one.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6">
          {visibleLists.map((list) => {
            const doTodayTasks = doTodayByListId[list.id] ?? [];
            const restTasks = restActiveByListId[list.id] ?? [];
            const totalActive = doTodayTasks.length + restTasks.length;
            const ownerLabel = peopleLabels[list.owner_id] ?? `User #${list.owner_id}`;
            const isPersonal = !!(list.is_personal === true || list.is_personal === 1);
            return (
              <Card key={list.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center justify-between gap-2 flex-wrap">
                    <span>{list.name}</span>
                    <span className="text-sm font-normal text-muted-foreground flex items-center gap-2">
                      <span className="flex items-center gap-1">
                        <User className="h-3.5 w-3.5" />
                        {ownerLabel}
                      </span>
                      {isPersonal ? (
                        <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[0.7rem] font-medium text-blue-800">
                          Personal
                        </span>
                      ) : null}
                    </span>
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {totalActive} active task{totalActive !== 1 ? "s" : ""}
                    {list.created_at ? ` · Created ${formatDate(list.created_at)}` : ""}
                  </p>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Do Today: max 5, starts empty */}
                  <div>
                    <h3 className="text-sm font-semibold text-muted-foreground mb-2">Do Today</h3>
                    {doTodayTasks.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-2 rounded-lg border border-dashed bg-muted/20 px-3">No tasks yet. Move up to 5 from the list below.</p>
                    ) : (
                      <ul className="space-y-2">
                        {doTodayTasks.map((task) => (
                          <li
                            key={task.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-primary/5 px-3 py-2 text-sm"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-foreground">{task.description}</p>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                {task.due_date ? (
                                  <span className="flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    {formatDate(task.due_date)}
                                  </span>
                                ) : null}
                                <span>{peopleLabels[task.owner_id] ?? `#${task.owner_id}`}</span>
                              </div>
                              <div className="mt-3 space-y-2 text-xs">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() =>
                                    setOpenNotes((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                                  }
                                >
                                  {openNotes[task.id] ? "Hide progress notes" : "Show progress notes"}
                                </Button>
                                {openNotes[task.id] ? (
                                  <div className="mt-2 space-y-2">
                                    <div className="flex flex-wrap gap-2">
                                      <label className="flex items-center gap-1">
                                        <span>Status</span>
                                        <select
                                          className="h-7 rounded-md border bg-background px-2 text-[11px]"
                                          value={statusDraft[task.id] ?? task.status}
                                          onChange={(e) =>
                                            setStatusDraft((prev) => ({
                                              ...prev,
                                              [task.id]: e.target.value,
                                            }))
                                          }
                                        >
                                          {STATUS_OPTIONS.map((opt) => (
                                            <option key={opt} value={opt}>
                                              {opt.replace("_", " ")}
                                            </option>
                                          ))}
                                        </select>
                                      </label>
                                      <label className="flex items-center gap-1">
                                        <span>Priority</span>
                                        <select
                                          className="h-7 rounded-md border bg-background px-2 text-[11px]"
                                          value={priorityDraft[task.id] ?? (task.priority ?? "")}
                                          onChange={(e) =>
                                            setPriorityDraft((prev) => ({
                                              ...prev,
                                              [task.id]: e.target.value || null,
                                            }))
                                          }
                                        >
                                          <option value="">none</option>
                                          {PRIORITY_OPTIONS.map((opt) => (
                                            <option key={opt} value={opt}>
                                              {opt}
                                            </option>
                                          ))}
                                        </select>
                                      </label>
                                    </div>
                                    <div>
                                      <textarea
                                        className="w-full rounded-md border bg-background px-2 py-1 text-xs text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                        rows={3}
                                        value={notesDraft[task.id] ?? (task.progress_notes ?? "")}
                                        onChange={(e) =>
                                          setNotesDraft((prev) => ({
                                            ...prev,
                                            [task.id]: e.target.value,
                                          }))
                                        }
                                      />
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      <Button
                                        type="button"
                                        size="sm"
                                        className="h-7 px-3 text-[11px]"
                                        disabled={savingTaskDetails === task.id}
                                        onClick={() => void saveTaskDetails(task)}
                                      >
                                        {savingTaskDetails === task.id ? "Saving…" : "Save changes"}
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-3 text-[11px]"
                                        onClick={() => {
                                          setNotesDraft((prev) => {
                                            const next = { ...prev };
                                            delete next[task.id];
                                            return next;
                                          });
                                          setStatusDraft((prev) => {
                                            const next = { ...prev };
                                            delete next[task.id];
                                            return next;
                                          });
                                          setPriorityDraft((prev) => {
                                            const next = { ...prev };
                                            delete next[task.id];
                                            return next;
                                          });
                                        }}
                                      >
                                        Reset
                                      </Button>
                                    </div>
                                  </div>
                                ) : null}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {task.project_id != null && projectById[task.project_id] ? (
                                <Badge variant="outline" style={projectStyle(projectById[task.project_id]?.color)} className="border rounded-full px-2.5 py-0.5 text-xs font-medium">
                                  {`Project - ${projectById[task.project_id].name}`}
                                </Badge>
                              ) : null}
                              {task.priority ? (
                                <Badge variant="outline" className={cn("capitalize border rounded-full px-2.5 py-0.5 text-xs font-medium", priorityClass(task.priority))}>
                                  {`Priority - ${task.priority}`}
                                </Badge>
                              ) : null}
                              <Badge variant="outline" className={cn("capitalize border rounded-full px-2.5 py-0.5 text-xs font-medium", statusClass(task.status))}>
                                {`Status - ${task.status.replace("_", " ")}`}
                              </Badge>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-xs"
                                disabled={savingDoToday === task.id}
                                onClick={() => void removeFromDoToday(task)}
                              >
                                Remove from Do Today
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Rest of list: active tasks not in Do Today */}
                  <div>
                    <h3 className="text-sm font-semibold text-muted-foreground mb-2">Active tasks</h3>
                    {restTasks.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-2">No other active tasks.</p>
                    ) : (
                    <ul className="space-y-3">
                      {restTasks.map((task, idx) => (
                        <li
                          key={task.id}
                          draggable
                          onDragStart={() => setDragInfo({ listId: list.id, fromIndex: idx })}
                          onDragOver={(e) => {
                            e.preventDefault();
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (dragInfo && dragInfo.listId === list.id) {
                              void moveRestTask(list.id, dragInfo.fromIndex, idx);
                            }
                            setDragInfo(null);
                          }}
                          onDragEnd={() => setDragInfo(null)}
                          className="flex flex-wrap items-start gap-3 rounded-lg border bg-muted/30 px-3 py-2 text-sm"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-foreground">{task.description}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              {task.due_date ? (
                                <span className="flex items-center gap-1">
                                  <Calendar className="h-3 w-3" />
                                  Due {formatDate(task.due_date)}
                                </span>
                              ) : null}
                              <span>{peopleLabels[task.owner_id] ?? `#${task.owner_id}`}</span>
                              {(task.sub_owner ?? "").trim() ? (
                                <span className="italic text-[11px] text-purple-900">
                                  Sub-owner - {task.sub_owner}
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-3 space-y-2 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2 text-[11px]"
                                  disabled={doTodayTasks.length >= DO_TODAY_MAX || savingDoToday === task.id}
                                  onClick={() => void addToDoToday(list.id, task)}
                                >
                                  Add to Do Today
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() =>
                                    setOpenNotes((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                                  }
                                >
                                  {openNotes[task.id] ? "Hide progress notes" : "Show progress notes"}
                                </Button>
                              </div>
                              {openNotes[task.id] ? (
                                <div className="mt-2 space-y-2">
                                  <div className="flex flex-wrap gap-2">
                                    <label className="flex items-center gap-1">
                                      <span>Status</span>
                                      <select
                                        className="h-7 rounded-md border bg-background px-2 text-[11px]"
                                        value={statusDraft[task.id] ?? task.status}
                                        onChange={(e) =>
                                          setStatusDraft((prev) => ({
                                            ...prev,
                                            [task.id]: e.target.value,
                                          }))
                                        }
                                      >
                                        {STATUS_OPTIONS.map((opt) => (
                                          <option key={opt} value={opt}>
                                            {opt.replace("_", " ")}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    <label className="flex items-center gap-1">
                                      <span>Priority</span>
                                      <select
                                        className="h-7 rounded-md border bg-background px-2 text-[11px]"
                                        value={priorityDraft[task.id] ?? (task.priority ?? "")}
                                        onChange={(e) =>
                                          setPriorityDraft((prev) => ({
                                            ...prev,
                                            [task.id]: e.target.value || null,
                                          }))
                                        }
                                      >
                                        <option value="">none</option>
                                        {PRIORITY_OPTIONS.map((opt) => (
                                          <option key={opt} value={opt}>
                                            {opt}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                  </div>
                                  <div>
                                    <textarea
                                      className="w-full rounded-md border bg-background px-2 py-1 text-xs text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                      rows={3}
                                      value={notesDraft[task.id] ?? (task.progress_notes ?? "")}
                                      onChange={(e) =>
                                        setNotesDraft((prev) => ({
                                          ...prev,
                                          [task.id]: e.target.value,
                                        }))
                                      }
                                    />
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    <Button
                                      type="button"
                                      size="sm"
                                      className="h-7 px-3 text-[11px]"
                                      disabled={savingTaskDetails === task.id}
                                      onClick={() => void saveTaskDetails(task)}
                                    >
                                      {savingTaskDetails === task.id ? "Saving…" : "Save changes"}
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-7 px-3 text-[11px]"
                                      onClick={() => {
                                        setNotesDraft((prev) => {
                                          const next = { ...prev };
                                          delete next[task.id];
                                          return next;
                                        });
                                        setStatusDraft((prev) => {
                                          const next = { ...prev };
                                          delete next[task.id];
                                          return next;
                                        });
                                        setPriorityDraft((prev) => {
                                          const next = { ...prev };
                                          delete next[task.id];
                                          return next;
                                        });
                                      }}
                                    >
                                      Reset
                                    </Button>
                                  </div>
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex flex-row items-center gap-2 shrink-0">
                            {task.project_id != null && projectById[task.project_id] ? (
                              <Badge
                                variant="outline"
                                style={projectStyle(projectById[task.project_id]?.color)}
                                className="border rounded-full px-2.5 py-0.5 text-xs font-medium"
                              >
                                {`Project - ${projectById[task.project_id].name}`}
                              </Badge>
                            ) : null}
                            {task.priority ? (
                              <Badge
                                variant="outline"
                                className={cn(
                                  "capitalize border rounded-full px-2.5 py-0.5 text-xs font-medium",
                                  priorityClass(task.priority),
                                )}
                              >
                                {`Priority - ${task.priority}`}
                              </Badge>
                            ) : null}
                            <Badge
                              variant="outline"
                              className={cn(
                                "capitalize border rounded-full px-2.5 py-0.5 text-xs font-medium",
                                statusClass(task.status),
                              )}
                            >
                              {`Status - ${task.status.replace("_", " ")}`}
                            </Badge>
                          </div>
                        </li>
                      ))}
                    </ul>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Completed tasks section */}
      {Object.keys(completedByListId).length > 0 ? (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">Completed tasks</h2>
          <p className="text-xs text-muted-foreground">
            Tasks marked as done are shown here, grouped by list.
          </p>
          <div className="grid gap-4">
            {visibleLists.map((list) => {
              const completed = completedByListId[list.id] ?? [];
              if (completed.length === 0) return null;
              const ownerLabel = peopleLabels[list.owner_id] ?? `User #${list.owner_id}`;
              return (
                <Card key={`completed-${list.id}`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center justify-between gap-2 flex-wrap">
                      <span>{list.name}</span>
                      <span className="text-xs font-normal text-muted-foreground flex items-center gap-1">
                        <User className="h-3 w-3" />
                        {ownerLabel}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2 text-xs">
                      {completed.map((task) => (
                        <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-foreground text-sm">{task.description}</p>
                            {(task.progress_notes ?? "").trim() ? (
                              <p className="text-muted-foreground mt-1 whitespace-pre-wrap">
                                {task.progress_notes}
                              </p>
                            ) : null}
                          </div>
                          <Badge
                            variant="outline"
                            className={cn(
                              "capitalize border rounded-full px-2.5 py-0.5 text-xs font-medium",
                              statusClass(task.status),
                            )}
                          >
                            {`Status - ${task.status.replace("_", " ")}`}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ) : null}
      </div>
    </div>
  );
}
