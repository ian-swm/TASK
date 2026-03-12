import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Loader2, Upload } from "lucide-react";

import { apiGet, apiPost, apiUploadForm } from "../api/client";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";

type DocItem = {
  id: number;
  uploaded_by_id: number;
  original_filename: string;
  stored_path: string | null;
  mime_type: string | null;
  status: string;
  created_at: string;
  processed_at: string | null;
};

type ProposedTask = {
  description: string;
  priority: string | null;
  status: string;
  due_date: string | null;
};

function isNetworkError(e: unknown): boolean {
  if (e instanceof TypeError && (e.message === "Failed to fetch" || e.message === "Load failed")) return true;
  if (e instanceof Error && /fetch|network|connection/i.test(e.message)) return true;
  return false;
}

function formatDate(s: string | null): string {
  if (!s) return "—";
  try {
    const d = new Date(s);
    return isNaN(d.getTime()) ? s : d.toLocaleDateString(undefined, { dateStyle: "short" });
  } catch {
    return s;
  }
}

export function DocumentsPage() {
  const [docs, setDocs] = useState<DocItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [extractingId, setExtractingId] = useState<number | null>(null);
  const [reviewDocId, setReviewDocId] = useState<number | null>(null);
  const [reviewDocName, setReviewDocName] = useState("");
  const [proposedTasks, setProposedTasks] = useState<ProposedTask[]>([]);
  const [listName, setListName] = useState("");
  const [accepting, setAccepting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadDocs = useCallback(() => {
    setLoading(true);
    setError(null);
    apiGet<{ items: DocItem[] }>("/api/documents")
      .then((r) => {
        setDocs(r.items);
        setError(null);
      })
      .catch((e: unknown) => {
        const msg = isNetworkError(e)
          ? "Could not reach the server. Is the backend running? Use the app at http://localhost:40121 and click Retry or refresh the page."
          : typeof e === "object" && e && "detail" in e
            ? String((e as { detail: unknown }).detail)
            : "Failed to load documents";
        setError(msg);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  async function uploadFile(file: File) {
    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf("."));
    if (ext !== ".pdf" && ext !== ".docx") {
      setError("Only .pdf and .docx are allowed.");
      return;
    }
    setUploading(true);
    setError(null);
    const form = new FormData();
    form.append("file", file);
    try {
      const data = await apiUploadForm<{ item: DocItem }>("/api/documents/upload", form, {
        timeoutMs: 120_000,
      });
      const item: DocItem = {
        ...data.item,
        processed_at: (data.item as Partial<DocItem>).processed_at ?? null,
      };
      setDocs((prev) => [...prev, item]);
      loadDocs();
    } catch (err: unknown) {
      let msg: string;
      if (err && typeof err === "object" && "detail" in err) {
        const d = (err as { detail: unknown }).detail;
        msg = typeof d === "string" ? d : "Upload failed";
      } else if (err instanceof Error && err.name === "AbortError") {
        msg = "Upload timed out. Try a smaller file or try again.";
      } else if (isNetworkError(err)) {
        msg =
          "Could not reach the server. Use the app at http://localhost:40121, ensure the backend is running, then try again. If the file is large, try a smaller one.";
      } else {
        msg = err instanceof Error ? err.message : "Upload failed";
      }
      setError(msg);
    } finally {
      setUploading(false);
    }
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void uploadFile(file);
    e.target.value = "";
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) void uploadFile(file);
  }

  async function handleExtract(doc: DocItem) {
    setExtractingId(doc.id);
    setError(null);
    try {
      const r = await apiPost<{ document_id: number; proposed_tasks: ProposedTask[] }>(
        `/api/documents/${doc.id}/extract`,
        {},
      );
      setReviewDocId(r.document_id);
      setReviewDocName(doc.original_filename);
      setProposedTasks(r.proposed_tasks);
      setListName(`From: ${doc.original_filename}`);
    } catch (err: unknown) {
      setError(typeof err === "object" && err && "detail" in err ? String((err as { detail: unknown }).detail) : "Extract failed");
    } finally {
      setExtractingId(null);
    }
  }

  function updateProposedTask(index: number, field: keyof ProposedTask, value: string | null) {
    setProposedTasks((prev) =>
      prev.map((t, i) => (i === index ? { ...t, [field]: value } : t)),
    );
  }

  async function handleAccept() {
    if (reviewDocId == null) return;
    setAccepting(true);
    setError(null);
    try {
      await apiPost<{ list_id: number; tasks_created: number }>(
        `/api/documents/${reviewDocId}/accept-tasks`,
        { tasks: proposedTasks, list_name: listName.trim() || undefined },
      );
      setReviewDocId(null);
      setProposedTasks([]);
      setListName("");
      loadDocs();
    } catch (err: unknown) {
      setError(typeof err === "object" && err && "detail" in err ? String((err as { detail: unknown }).detail) : "Accept failed");
    } finally {
      setAccepting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
          <FileText className="h-7 w-7 text-primary" />
          Imported Documents
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Upload meeting minutes (PDF or Word .docx), then extract action items into tasks. Review and edit before adding to your task list.
        </p>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 flex flex-wrap items-center justify-between gap-2">
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => loadDocs()}
            disabled={loading}
          >
            {loading ? "Loading…" : "Retry"}
          </Button>
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Add a document</CardTitle>
          <p className="text-xs text-muted-foreground">PDF or Word (.docx) only. Max 20MB. Drag a file here or click to choose.</p>
        </CardHeader>
        <CardContent>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx"
            className="hidden"
            onChange={handleFileInputChange}
            disabled={uploading}
          />
          <div
            role="button"
            tabIndex={0}
            onClick={() => !uploading && fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (!uploading && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!uploading) setDragOver(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOver(false);
            }}
            onDrop={handleDrop}
            className={
              "flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors cursor-pointer " +
              (uploading
                ? "border-muted bg-muted/30 cursor-not-allowed"
                : dragOver
                  ? "border-primary bg-primary/5"
                  : "border-muted-foreground/30 bg-muted/20 hover:border-muted-foreground/50 hover:bg-muted/30")
            }
          >
            {uploading ? (
              <>
                <Loader2 className="h-10 w-10 animate-spin text-muted-foreground" />
                <span className="text-sm font-medium text-muted-foreground">Uploading…</span>
              </>
            ) : dragOver ? (
              <>
                <Upload className="h-10 w-10 text-primary" />
                <span className="text-sm font-medium text-primary">Drop file to upload</span>
              </>
            ) : (
              <>
                <Upload className="h-10 w-10 text-muted-foreground" />
                <span className="text-sm font-medium">Drag a PDF or Word file here, or click to choose</span>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Your documents</CardTitle>
          <p className="text-xs text-muted-foreground">Click &quot;Extract tasks&quot; to parse action items, then review and accept.</p>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : docs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No documents yet. Upload a PDF or .docx above.</p>
          ) : (
            <ul className="space-y-2">
              {docs.map((doc) => (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <span className="font-medium">{doc.original_filename}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {formatDate(doc.created_at)} · {doc.status}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={extractingId === doc.id}
                    onClick={() => handleExtract(doc)}
                  >
                    {extractingId === doc.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : null}
                    Extract tasks
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {reviewDocId != null ? (
        <Card className="border-primary/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Review proposed tasks — {reviewDocName}</CardTitle>
            <p className="text-xs text-muted-foreground">Edit descriptions, priority, status, or due date. Then accept to add them to a new to-do list.</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>New list name</Label>
              <Input
                value={listName}
                onChange={(e) => setListName(e.target.value)}
                placeholder="e.g. From: Q1 Planning Notes"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="text-left p-2">Description</th>
                    <th className="text-left p-2">Priority</th>
                    <th className="text-left p-2">Status</th>
                    <th className="text-left p-2">Due date</th>
                  </tr>
                </thead>
                <tbody>
                  {proposedTasks.map((t, i) => (
                    <tr key={i} className="border-b">
                      <td className="p-2">
                        <Input
                          value={t.description}
                          onChange={(e) => updateProposedTask(i, "description", e.target.value)}
                          className="min-w-[200px]"
                        />
                      </td>
                      <td className="p-2">
                        <select
                          className="rounded border bg-background px-2 py-1 text-sm"
                          value={t.priority ?? ""}
                          onChange={(e) => updateProposedTask(i, "priority", e.target.value || null)}
                        >
                          <option value="">—</option>
                          <option value="low">low</option>
                          <option value="medium">medium</option>
                          <option value="high">high</option>
                          <option value="urgent">urgent</option>
                        </select>
                      </td>
                      <td className="p-2">
                        <select
                          className="rounded border bg-background px-2 py-1 text-sm"
                          value={t.status}
                          onChange={(e) => updateProposedTask(i, "status", e.target.value)}
                        >
                          <option value="not_started">not started</option>
                          <option value="in_progress">in progress</option>
                          <option value="done">done</option>
                          <option value="cancelled">cancelled</option>
                        </select>
                      </td>
                      <td className="p-2">
                        <Input
                          type="date"
                          value={t.due_date ?? ""}
                          onChange={(e) => updateProposedTask(i, "due_date", e.target.value || null)}
                          className="w-36"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {proposedTasks.length === 0 ? (
              <p className="text-sm text-muted-foreground">No action items were found. You can still accept to create an empty list, or cancel.</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button onClick={handleAccept} disabled={accepting}>
                {accepting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Accept and add to task list
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setReviewDocId(null);
                  setProposedTasks([]);
                  setListName("");
                }}
                disabled={accepting}
              >
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
