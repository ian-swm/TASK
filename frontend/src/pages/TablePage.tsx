import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Filter, KeyRound, Plus, Save, Search, Trash2, X } from "lucide-react";

import { SetPinDialog } from "../components/SetPinDialog";
import { apiDelete, apiGet, apiPatch, apiPost } from "../api/client";
import type { ColumnMeta, ListResponse, LookupItem, TableMeta } from "../api/types";
import { cn } from "../lib/cn";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";

type MetaResponse = TableMeta;
type ReadResponse = { item: Record<string, unknown> };
type WriteResponse = { item: Record<string, unknown> };
type DeleteResponse = { deleted: boolean };
type LookupResponse = { items: LookupItem[] };
type ConnectedMembersResponse = {
  members: Record<string, unknown>[];
  edges: { member_id: number; related_member_id: number; relationship_type: string }[];
};

type MemberFilters = {
  is_active: "" | "1" | "0";
  member_type: string;
  age_min: string;
  age_max: string;
  age_exclude_blank: boolean;
};

function isIntType(t: string) {
  return t.toUpperCase().includes("INT");
}

function isDateColumn(col: ColumnMeta) {
  const name = col.name.toLowerCase();
  const t = (col.type || "").toUpperCase();
  return t.includes("DATE") || name.endsWith("_date") || name === "date";
}

function isBooleanishColumn(col: ColumnMeta) {
  const n = col.name.toLowerCase();
  if (col.fk) return false;
  if (!isIntType(col.type)) return false;
  return n === "is_active" || n.startsWith("is_");
}

function parseSqlDefault(col: ColumnMeta): unknown {
  const d = col.default;
  if (d == null) return null;
  const s = String(d).trim();

  const m = s.match(/^'(.*)'$/);
  if (m) return m[1].replace(/''/g, "'");

  if (isIntType(col.type)) {
    const n = Number(s);
    if (Number.isFinite(n)) return Math.trunc(n);
  }

  return null;
}

function normalizeValue(col: ColumnMeta, raw: unknown): unknown {
  if (!col.editable) return undefined;
  if (raw === "") return null;
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (isBooleanishColumn(col)) {
    if (typeof raw === "boolean") return raw ? 1 : 0;
    if (typeof raw === "number") return raw ? 1 : 0;
    const s = String(raw).toLowerCase();
    return s === "1" || s === "true" || s === "yes" ? 1 : 0;
  }
  if (isIntType(col.type)) {
    if (typeof raw === "number") return Math.trunc(raw);
    const n = Number(raw);
    return Number.isFinite(n) ? Math.trunc(n) : null;
  }
  return raw;
}

function titleCase(s: string) {
  return s
    .replace(/_/g, " ")
    .split(" ")
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : p))
    .join(" ");
}

function FilterIcon(props: { active: boolean }) {
  return <Filter className={cn("h-3 w-3", props.active ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />;
}

function useLookupLabel(refTable: string, id: number | null) {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    if (!id) {
      setLabel(null);
      return;
    }
    apiGet<LookupResponse>(`/api/lookups/${refTable}?id=${id}`)
      .then((r) => setLabel(r.items[0]?.label ?? null))
      .catch(() => setLabel(null));
  }, [refTable, id]);
  return label;
}

function FkPicker(props: {
  col: ColumnMeta;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const refTable = props.col.fk?.table ?? "";
  const isProjects = refTable === "projects";
  const isPeople = refTable === "people";
  const isTodoLists = refTable === "todo_lists";

  const [q, setQ] = useState("");
  const [items, setItems] = useState<LookupItem[] | null>(null);
  const [open, setOpen] = useState(false);

  // Preloaded dropdown data
  const [allProjects, setAllProjects] = useState<{ id: number; name: string }[] | null>(null);
  const [allPeople, setAllPeople] = useState<LookupItem[] | null>(null);
  const [allLists, setAllLists] = useState<{ id: number; name: string; owner_id: number }[] | null>(null);
  const [peopleMap, setPeopleMap] = useState<Record<number, string>>({});

  const label = useLookupLabel(refTable, props.value);

  useEffect(() => {
    if (!isProjects) return;
    apiGet<ListResponse<{ id: number; name: string }>>("/api/tables/projects?limit=500")
      .then((r) => setAllProjects(r.items))
      .catch(() => setAllProjects([]));
  }, [isProjects]);

  useEffect(() => {
    if (!isPeople && !isTodoLists) return;
    apiGet<LookupResponse>("/api/lookups/people?limit=500")
      .then((r) => {
        setAllPeople(r.items);
        const m: Record<number, string> = {};
        for (const p of r.items) {
          m[p.id] = p.label;
        }
        setPeopleMap(m);
      })
      .catch(() => {
        setAllPeople([]);
        setPeopleMap({});
      });
  }, [isPeople, isTodoLists]);

  useEffect(() => {
    if (!isTodoLists) return;
    apiGet<ListResponse<{ id: number; name: string; owner_id: number }>>("/api/tables/todo_lists?limit=500")
      .then((r) => setAllLists(r.items))
      .catch(() => setAllLists([]));
  }, [isTodoLists]);

  if (!refTable) {
    return null;
  }

  // Projects dropdown
  if (isProjects) {
    return (
      <div className="space-y-1">
        <select
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          value={props.value ?? ""}
          onChange={(e) => {
            const v = e.target.value;
            props.onChange(v === "" ? null : Number(v));
          }}
        >
          <option value="">(no project)</option>
          {allProjects?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
    );
  }

  // People dropdown (owners)
  if (isPeople) {
    return (
      <div className="space-y-1">
        <select
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          value={props.value ?? ""}
          onChange={(e) => {
            const v = e.target.value;
            props.onChange(v === "" ? null : Number(v));
          }}
        >
          <option value="">(no owner selected)</option>
          {allPeople?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label} (#{p.id})
            </option>
          ))}
        </select>
      </div>
    );
  }

  // To-do lists dropdown with owner context
  if (isTodoLists) {
    return (
      <div className="space-y-1">
        <select
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          value={props.value ?? ""}
          onChange={(e) => {
            const v = e.target.value;
            props.onChange(v === "" ? null : Number(v));
          }}
        >
          <option value="">(no list selected)</option>
          {allLists?.map((l) => {
            const ownerLabel = peopleMap[l.owner_id] ?? `Owner #${l.owner_id}`;
            return (
              <option key={l.id} value={l.id}>
                {l.name} — {ownerLabel} (List #{l.id})
              </option>
            );
          })}
        </select>
      </div>
    );
  }

  // Default: original search-based picker
  return (
    <div className="grid grid-cols-[140px_1fr] items-center gap-2">
      <Input
        type="number"
        value={props.value ?? ""}
        onChange={(e) => props.onChange(e.target.value === "" ? null : Number(e.target.value))}
      />
      <div className="flex items-center gap-2">
        <span className="truncate text-xs text-muted-foreground">{label ?? "—"}</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setOpen(true);
            setItems(null);
          }}
        >
          <Search className="h-4 w-4" />
          Search
        </Button>
      </div>

      {open ? (
        <Card className="col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Search {refTable}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${refTable}…`} />
              <Button
                type="button"
                onClick={() => {
                  apiGet<LookupResponse>(`/api/lookups/${refTable}?q=${encodeURIComponent(q)}&limit=25`).then(
                    (r) => setItems(r.items),
                  );
                }}
              >
                Go
              </Button>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                <X className="h-4 w-4" />
                Close
              </Button>
            </div>
            <div className="max-h-56 overflow-auto rounded-lg border p-2">
            {items === null ? (
              <div className="text-xs text-muted-foreground">Enter a query and click Go.</div>
            ) : items.length === 0 ? (
              <div className="text-xs text-muted-foreground">No results.</div>
            ) : (
              <div className="grid gap-1">
                {items.map((it) => (
                  <Button
                    key={it.id}
                    type="button"
                    variant="ghost"
                    className="justify-start"
                    onClick={() => {
                      props.onChange(it.id);
                      setOpen(false);
                    }}
                  >
                    {it.label} (#{it.id})
                  </Button>
                ))}
              </div>
            )}
          </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export function TablePage() {
  const params = useParams();
  const table = params.table ?? "";

  const [meta, setMeta] = useState<TableMeta | null>(null);
  const [list, setList] = useState<ListResponse<Record<string, unknown>> | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<string>("");
  const [memberFilters, setMemberFilters] = useState<MemberFilters>({
    is_active: "",
    member_type: "",
    age_min: "",
    age_max: "",
    age_exclude_blank: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState<ConnectedMembersResponse | null>(null);
  const [headerMenu, setHeaderMenu] = useState<{ col: string; x: number; y: number } | null>(null);
  const [setPinOpen, setSetPinOpen] = useState(false);
  const [taskListOwners, setTaskListOwners] = useState<Record<number, number>>({});
  const [ownerLabels, setOwnerLabels] = useState<Record<number, string>>({});

  // For the Tasks table, preload list → owner mappings and owner labels so we can
  // default owner_id from the selected list and show friendly text.
  useEffect(() => {
    if (table !== "tasks") return;
    Promise.all([
      apiGet<ListResponse<{ id: number; owner_id: number }>>("/api/tables/todo_lists?limit=500"),
      apiGet<LookupResponse>("/api/lookups/people?limit=500"),
    ])
      .then(([listsRes, peopleRes]) => {
        const map: Record<number, number> = {};
        for (const l of listsRes.items) {
          map[l.id] = l.owner_id;
        }
        setTaskListOwners(map);
        const labels: Record<number, string> = {};
        for (const p of peopleRes.items) {
          labels[p.id] = p.label;
        }
        setOwnerLabels(labels);
      })
      .catch(() => {
        setTaskListOwners({});
        setOwnerLabels({});
      });
  }, [table]);

  const listColumns = useMemo(() => {
    if (!meta) return [];
    return meta.columns.filter((c) => c.list);
  }, [meta]);
  const editableColumns = useMemo(() => meta?.columns.filter((c) => c.editable) ?? [], [meta]);

  function refresh(
    offset = 0,
    overrides?: {
      sort?: string;
      memberFilters?: MemberFilters;
      q?: string;
    },
  ) {
    if (!table) return;
    setError(null);
    const qs = new URLSearchParams();
    qs.set("limit", "50");
    qs.set("offset", String(offset));
    const effectiveQ = overrides?.q ?? q;
    qs.set("q", effectiveQ);
    const effectiveSort = overrides?.sort ?? sort;
    const effectiveMemberFilters = overrides?.memberFilters ?? memberFilters;
    if (effectiveSort) qs.set("sort", effectiveSort);
    if (table === "members") {
      if (effectiveMemberFilters.is_active) qs.set("is_active", effectiveMemberFilters.is_active);
      if (effectiveMemberFilters.member_type) qs.set("member_type", effectiveMemberFilters.member_type);
      if (effectiveMemberFilters.age_min.trim()) qs.set("age_min", effectiveMemberFilters.age_min.trim());
      if (effectiveMemberFilters.age_max.trim()) qs.set("age_max", effectiveMemberFilters.age_max.trim());
      if (effectiveMemberFilters.age_exclude_blank) qs.set("age_exclude_blank", "1");
    }

    apiGet<ListResponse<Record<string, unknown>>>(`/api/tables/${table}?${qs.toString()}`)
      .then((r) => {
        setList(r);
      })
      .catch((e: unknown) => setError(typeof e === "object" ? JSON.stringify(e) : String(e)));
  }

  useEffect(() => {
    setMeta(null);
    setList(null);
    setSelectedId(null);
    setSelected(null);
    setDraft(null);
    setIsCreating(false);
    setSort("");
    setMemberFilters({ is_active: "", member_type: "", age_min: "", age_max: "", age_exclude_blank: false });
    setError(null);
    setHeaderMenu(null);
    if (!table) return;

    apiGet<MetaResponse>(`/api/meta/tables/${table}`)
      .then((m) => {
        setMeta(m);
        setQ("");
      })
      .catch((e: unknown) => setError(typeof e === "object" ? JSON.stringify(e) : String(e)));
  }, [table]);

  useEffect(() => {
    if (!meta) return;
    refresh(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta]);

  useEffect(() => {
    if (!meta || selectedId === null) {
      setSelected(null);
      setDraft(null);
      setIsCreating(false);
      setConnected(null);
      return;
    }
    apiGet<ReadResponse>(`/api/tables/${table}/${selectedId}`)
      .then((r) => {
        setSelected(r.item);
        setDraft(r.item);
        setIsCreating(false);
      })
      .catch((e: unknown) => setError(typeof e === "object" ? JSON.stringify(e) : String(e)));
  }, [meta, selectedId, table]);

  useEffect(() => {
    if (table !== "members" || selectedId === null) {
      setConnected(null);
      return;
    }
    apiGet<ConnectedMembersResponse>(`/api/members/${selectedId}/connected?limit=5000`)
      .then(setConnected)
      .catch(() => setConnected(null));
  }, [selectedId, table]);

  useEffect(() => {
    if (!headerMenu) return;

    const onMouseDown = () => setHeaderMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHeaderMenu(null);
    };

    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [headerMenu]);

  function startCreate() {
    setSelectedId(null);
    setSelected(null);
    const blank: Record<string, unknown> = {};
    for (const c of editableColumns) {
      if (isBooleanishColumn(c)) {
        const def = parseSqlDefault(c);
        blank[c.name] = typeof def === "number" ? def : 1;
        continue;
      }
      const def = parseSqlDefault(c);
      blank[c.name] = def;
    }
    setDraft(blank);
    setIsCreating(true);
  }

  async function save() {
    if (!meta || !draft) return;
    setError(null);
    const payload: Record<string, unknown> = {};
    for (const col of editableColumns) {
      const v = normalizeValue(col, draft[col.name]);
      if (v !== undefined) payload[col.name] = v;
    }

    try {
      if (isCreating) {
        const res = await apiPost<WriteResponse>(`/api/tables/${table}`, payload);
        const newId = Number(res.item.id);
        setSelectedId(newId);
        setSelected(res.item);
        setDraft(res.item);
        setIsCreating(false);
      } else if (selectedId !== null) {
        const res = await apiPatch<WriteResponse>(`/api/tables/${table}/${selectedId}`, payload);
        setSelected(res.item);
        setDraft(res.item);
      }
      refresh(list?.offset ?? 0);
    } catch (e: unknown) {
      setError(typeof e === "object" ? JSON.stringify(e) : String(e));
    }
  }

  async function remove() {
    if (!meta || meta.read_only || selectedId === null) return;
    // eslint-disable-next-line no-alert
    if (!confirm(`Delete ${meta.label} #${selectedId}?`)) return;
    setError(null);
    try {
      await apiDelete<DeleteResponse>(`/api/tables/${table}/${selectedId}`);
      setSelectedId(null);
      setSelected(null);
      setDraft(null);
      refresh(0);
    } catch (e: unknown) {
      setError(typeof e === "object" ? JSON.stringify(e) : String(e));
    }
  }

  if (!table) return null;

  const isMembers = table === "members";
  const memberTypeEnum = meta?.columns.find((c) => c.name === "member_type")?.enum ?? [];
  const memberFiltered = {
    is_active: Boolean(memberFilters.is_active),
    member_type: Boolean(memberFilters.member_type),
    age: Boolean(memberFilters.age_exclude_blank || memberFilters.age_min.trim() || memberFilters.age_max.trim()),
  };
  const menuCol = headerMenu?.col ?? null;
  const menuColumn = meta?.columns.find((c) => c.name === menuCol) ?? null;
  const selectClassName =
    "flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{meta?.label ?? titleCase(table)}</h1>
          {meta?.read_only ? <Badge variant="outline">read-only</Badge> : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <pre className="whitespace-pre-wrap">{error}</pre>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_420px]">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-[220px] flex-1">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" />
            </div>
            <Button type="button" onClick={() => refresh(0)}>
              <Search className="h-4 w-4" />
              Search
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const nextQ = "";
                setQ(nextQ);
                setSelectedId(null);
                refresh(0, { q: nextQ });
              }}
              disabled={!q}
              title="Clear search text"
            >
              <X className="h-4 w-4" />
              Clear
            </Button>
            {meta && !meta.read_only ? (
              <Button type="button" onClick={startCreate}>
                <Plus className="h-4 w-4" />
                New
              </Button>
            ) : null}
          </div>

          {list === null || meta === null ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : list.items.length === 0 ? (
            <div className="text-sm text-muted-foreground">No rows.</div>
          ) : (
            <div className="overflow-auto rounded-xl border bg-card max-h-[70vh]">
              <table className="w-full border-collapse text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    {listColumns.map((c) => (
                      <th
                        key={c.name}
                        onClick={(e) => {
                          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          setHeaderMenu({ col: c.name, x: rect.left, y: rect.bottom });
                        }}
                        className="cursor-pointer select-none whitespace-nowrap border-b px-3 py-2 text-left text-xs font-semibold text-muted-foreground hover:bg-muted"
                        title="Click for sort/filter"
                      >
                        <div className="flex items-center gap-2">
                          <span>{c.name}</span>
                          {isMembers && c.name === "is_active" && memberFiltered.is_active ? (
                            <FilterIcon active />
                          ) : null}
                          {isMembers && c.name === "member_type" && memberFiltered.member_type ? (
                            <FilterIcon active />
                          ) : null}
                          {isMembers && c.name === "age" && memberFiltered.age ? <FilterIcon active /> : null}
                          <span className="ml-1 text-[11px] text-muted-foreground">
                            {sort === `+${c.name}` ? "▲" : sort === `-${c.name}` ? "▼" : ""}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.items.map((row) => {
                    const id = Number(row.id);
                    const isSelected = selectedId === id;
                    return (
                      <tr
                        key={id}
                        onClick={() => setSelectedId(id)}
                        className={cn("cursor-pointer hover:bg-muted/60", isSelected && "bg-accent/60")}
                      >
                        {listColumns.map((c) => (
                          <td key={c.name} className="border-b px-3 py-2 align-top">
                            {isBooleanishColumn(c) ? (
                              <input
                                type="checkbox"
                                checked={Boolean(Number(row[c.name] ?? 0))}
                                readOnly
                                className="pointer-events-none"
                              />
                            ) : (
                              String(row[c.name] ?? "")
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {list && list.total > list.limit ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={list.offset === 0}
                onClick={() => {
                  setSelectedId(null);
                  refresh(Math.max(0, list.offset - list.limit));
                }}
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </Button>
              <span className="text-xs text-muted-foreground">
                {list.offset + 1}–{Math.min(list.offset + list.limit, list.total)} of {list.total}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={list.offset + list.limit >= list.total}
                onClick={() => {
                  setSelectedId(null);
                  refresh(list.offset + list.limit);
                }}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          ) : null}
        </section>

        <section className="h-fit">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">
                  {isCreating ? "New" : selectedId ? `#${selectedId}` : "Select a row"}
                </CardTitle>
                <div className="flex items-center gap-2">
                  {table === "people" && selectedId && selected ? (
                    <Button type="button" variant="outline" size="sm" onClick={() => setSetPinOpen(true)}>
                      <KeyRound className="h-4 w-4" />
                      Set PIN
                    </Button>
                  ) : null}
                  {!meta?.read_only && selectedId ? (
                    <Button type="button" variant="destructive" size="sm" onClick={remove}>
                      <Trash2 className="h-4 w-4" />
                      Delete
                    </Button>
                  ) : null}
                </div>
              </div>
              {table === "members" && selectedId && selected ? (
                <div className="text-xs text-muted-foreground">Age: {selected.age == null ? "—" : String(selected.age)}</div>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-4">

          {draft && meta ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
              className="grid gap-4"
            >
              {(table === "todo_lists"
                ? meta.columns.filter((col) => !["source", "source_document_id"].includes(col.name))
                : table === "tasks"
                ? meta.columns.filter((col) => col.name !== "duration_minutes")
                : meta.columns
              ).map((col) => {
                const v = draft[col.name];
                const disabled = !col.editable || meta.read_only;

                const label = (
                  <Label className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{col.name}</span>
                    {col.required ? <span className="text-destructive">*</span> : null}
                    {col.fk ? (
                      <span className="text-xs text-muted-foreground">→ {col.fk.table}.{col.fk.to}</span>
                    ) : null}
                  </Label>
                );

                // For tasks.owner_id, we auto-fill from the selected list owner and just show a label.
                if (table === "tasks" && col.name === "owner_id") {
                  const ownerId = (draft.owner_id as number | null) ?? null;
                  const labelText =
                    ownerId != null
                      ? ownerLabels[ownerId] ?? `Owner #${ownerId}`
                      : "Will default to the owner of the selected list.";
                  return (
                    <div key={col.name} className="space-y-1">
                      {label}
                      <p className="text-xs text-muted-foreground">{labelText}</p>
                    </div>
                  );
                }

                if (col.fk && col.editable) {
                  return (
                    <div key={col.name} className="space-y-2">
                      {label}
                      <FkPicker
                        col={col}
                        value={typeof v === "number" ? v : v == null ? null : Number(v)}
                        onChange={(nv) => {
                          if (!draft) return;
                          const next: Record<string, unknown> = { ...draft, [col.name]: nv };
                          // When changing list_id on tasks, also default owner_id to that list's owner.
                          if (table === "tasks" && col.name === "list_id" && nv != null) {
                            const ownerId = taskListOwners[Number(nv)];
                            if (ownerId != null) {
                              next.owner_id = ownerId;
                            }
                          }
                          setDraft(next);
                        }}
                      />
                    </div>
                  );
                }

                if (col.enum) {
                  return (
                    <div key={col.name} className="space-y-2">
                      {label}
                      <select
                        disabled={disabled}
                        value={typeof v === "string" ? v : v == null ? "" : String(v)}
                        onChange={(e) => setDraft({ ...draft, [col.name]: e.target.value || null })}
                        className={selectClassName}
                      >
                        <option value=""></option>
                        {col.enum.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                if (isBooleanishColumn(col)) {
                  return (
                    <div key={col.name} className="space-y-2">
                      {label}
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          disabled={disabled}
                          type="checkbox"
                          checked={Boolean(Number(v ?? 0))}
                          onChange={(e) => setDraft({ ...draft, [col.name]: e.target.checked ? 1 : 0 })}
                        />
                        <span className="text-xs text-muted-foreground">
                          {Number(v ?? 0) ? "true (1)" : "false (0)"}
                        </span>
                      </label>
                    </div>
                  );
                }

                const isLongText = ["notes", "memo", "description_raw", "memo_raw", "payee_raw"].includes(col.name);
                const isDate = isDateColumn(col);
                const inputType = isIntType(col.type) ? "number" : isDate ? "date" : "text";
                const rawString = v == null ? "" : String(v);
                const displayValue = isDate && rawString.length > 10 ? rawString.slice(0, 10) : rawString;

                return (
                  <div key={col.name} className="space-y-2">
                    {label}
                    {isLongText ? (
                      <textarea
                        disabled={disabled}
                        value={typeof v === "string" ? v : v == null ? "" : String(v)}
                        onChange={(e) => setDraft({ ...draft, [col.name]: e.target.value })}
                        rows={3}
                        className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    ) : (
                      <Input
                        disabled={disabled}
                        type={inputType}
                        value={displayValue}
                        onChange={(e) => setDraft({ ...draft, [col.name]: e.target.value })}
                      />
                    )}
                  </div>
                );
              })}

              {!meta.read_only ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button type="submit">
                    <Save className="h-4 w-4" />
                    Save
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setSelectedId(null);
                      setSelected(null);
                      setDraft(null);
                      setIsCreating(false);
                      setConnected(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              ) : null}
            </form>
          ) : (
            <div className="text-sm text-muted-foreground">Choose a row from the table.</div>
          )}

          {table === "members" && selectedId && connected ? (
            <div className="border-t pt-4">
              <div className="mb-2 text-sm font-semibold">
                All Connected ({Math.max(0, (connected.members?.length ?? 1) - 1)})
              </div>
              <div className="grid max-h-64 gap-2 overflow-auto">
                {(connected.members || [])
                  .filter((m) => Number(m.id) !== selectedId)
                  .map((m) => (
                    <Button
                      key={String(m.id)}
                      type="button"
                      onClick={() => setSelectedId(Number(m.id))}
                      variant="outline"
                      className="h-auto justify-start whitespace-normal py-2 text-left"
                    >
                      {String(m.first_name ?? "")} {String(m.last_name ?? "")}{" "}
                      <span className="text-xs text-muted-foreground">
                        ({String(m.member_type ?? "")} #{String(m.id)})
                      </span>
                    </Button>
                  ))}
              </div>
              <div className="mt-2 text-xs text-muted-foreground">
                Uses `member_relationships` as an undirected graph for browsing.
              </div>
            </div>
          ) : null}

              {table === "people" && selectedId && selected ? (
                <SetPinDialog
                  open={setPinOpen}
                  onOpenChange={setSetPinOpen}
                  personId={selectedId}
                  personLabel={[String(selected.first_name ?? ""), String(selected.last_name ?? "")].filter(Boolean).join(" ") || undefined}
                  onSuccess={() => refresh(list?.offset ?? 0)}
                />
              ) : null}
            </CardContent>
          </Card>
        </section>
      </div>

      {headerMenu && meta && menuColumn ? (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="fixed z-50 w-80 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg"
          style={{
            left: Math.min(headerMenu.x, window.innerWidth - 340),
            top: Math.min(headerMenu.y + 6, window.innerHeight - 420),
          }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-sm font-semibold">{menuColumn.name}</div>
            <Button type="button" size="sm" variant="ghost" onClick={() => setHeaderMenu(null)}>
              <X className="h-4 w-4" />
              Close
            </Button>
          </div>

          <div className="mt-3 border-t pt-3">
            <div className="mb-2 text-xs font-semibold text-muted-foreground">Sort</div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const next = `+${menuColumn.name}`;
                  setSort(next);
                  setSelectedId(null);
                  refresh(0, { sort: next });
                  setHeaderMenu(null);
                }}
              >
                Asc
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const next = `-${menuColumn.name}`;
                  setSort(next);
                  setSelectedId(null);
                  refresh(0, { sort: next });
                  setHeaderMenu(null);
                }}
              >
                Desc
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSort("");
                  setSelectedId(null);
                  refresh(0, { sort: "" });
                  setHeaderMenu(null);
                }}
              >
                Clear
              </Button>
            </div>
          </div>

          {isMembers && menuColumn.name === "is_active" ? (
            <div className="mt-3 border-t pt-3">
              <div className="mb-2 text-xs font-semibold text-muted-foreground">Filter</div>
              <div className="grid gap-2 text-sm">
                {(
                  [
                    { label: "All", value: "" as const },
                    { label: "Active (1)", value: "1" as const },
                    { label: "Inactive (0)", value: "0" as const },
                  ] as const
                ).map((opt) => (
                  <label key={opt.label} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="is_active_filter"
                      checked={memberFilters.is_active === opt.value}
                      onChange={() => {
                        const next: MemberFilters = { ...memberFilters, is_active: opt.value };
                        setMemberFilters(next);
                        setSelectedId(null);
                        refresh(0, { memberFilters: next });
                      }}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          {isMembers && menuColumn.name === "member_type" ? (
            <div className="mt-3 border-t pt-3">
              <div className="mb-2 text-xs font-semibold text-muted-foreground">Filter</div>
              <select
                value={memberFilters.member_type}
                onChange={(e) => {
                  const next: MemberFilters = { ...memberFilters, member_type: e.target.value };
                  setMemberFilters(next);
                  setSelectedId(null);
                  refresh(0, { memberFilters: next });
                }}
                className={selectClassName}
              >
                <option value="">All Types</option>
                {memberTypeEnum.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {isMembers && menuColumn.name === "age" ? (
            <div className="mt-3 border-t pt-3">
              <div className="mb-2 text-xs font-semibold text-muted-foreground">Filter</div>
              <div className="grid gap-3">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={memberFilters.age_exclude_blank}
                    onChange={(e) => {
                      const next: MemberFilters = { ...memberFilters, age_exclude_blank: e.target.checked };
                      setMemberFilters(next);
                    }}
                  />
                  <span>Exclude blank birth_date</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Min age</Label>
                    <Input
                      type="number"
                      value={memberFilters.age_min}
                      onChange={(e) => setMemberFilters({ ...memberFilters, age_min: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Max age</Label>
                    <Input
                      type="number"
                      value={memberFilters.age_max}
                      onChange={(e) => setMemberFilters({ ...memberFilters, age_max: e.target.value })}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setSelectedId(null);
                      refresh(0);
                    }}
                  >
                    Apply
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const next: MemberFilters = { ...memberFilters, age_min: "", age_max: "", age_exclude_blank: false };
                      setMemberFilters(next);
                      setSelectedId(null);
                      refresh(0, { memberFilters: next });
                    }}
                  >
                    Clear age
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {isMembers ? (
            <div className="mt-3 border-t pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const next: MemberFilters = {
                    is_active: "",
                    member_type: "",
                    age_min: "",
                    age_max: "",
                    age_exclude_blank: false,
                  };
                  setMemberFilters(next);
                  setSelectedId(null);
                  refresh(0, { memberFilters: next });
                }}
              >
                Clear all member filters
              </Button>
              <div className="mt-2 text-xs text-muted-foreground">Press Esc to close.</div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
