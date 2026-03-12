export type ApiError = {
  status: number;
  detail: unknown;
};

async function readError(res: Response): Promise<ApiError> {
  let detail: unknown = null;
  try {
    detail = await res.json();
  } catch {
    try {
      detail = await res.text();
    } catch {
      detail = null;
    }
  }
  return { status: res.status, detail };
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: "application/json" }, credentials: "include" });
  if (!res.ok) throw await readError(res);
  return (await res.json()) as T;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    credentials: "include",
  });
  if (!res.ok) throw await readError(res);
  return (await res.json()) as T;
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    credentials: "include",
  });
  if (!res.ok) throw await readError(res);
  return (await res.json()) as T;
}

export async function apiDelete<T>(path: string): Promise<T> {
  const res = await fetch(path, { method: "DELETE", headers: { Accept: "application/json" }, credentials: "include" });
  if (!res.ok) throw await readError(res);
  return (await res.json()) as T;
}

/** POST FormData (e.g. file upload). Do not set Content-Type; browser sets multipart boundary. */
export async function apiUploadForm<T>(
  path: string,
  form: FormData,
  options?: { timeoutMs?: number }
): Promise<T> {
  const controller = new AbortController();
  const timeoutId =
    options?.timeoutMs != null ? setTimeout(() => controller.abort(), options.timeoutMs) : undefined;
  try {
    const res = await fetch(path, {
      method: "POST",
      body: form,
      credentials: "include",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) {
      const err = await readError(res);
      throw err;
    }
    return (await res.json()) as T;
  } finally {
    if (timeoutId != null) clearTimeout(timeoutId);
  }
}

