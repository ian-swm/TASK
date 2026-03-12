import { FormEvent, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { KeyRound, LogIn, UserPlus } from "lucide-react";

import { apiGet, apiPost } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { cn } from "../lib/cn";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { PROJECT_CODENAME } from "../config/project";

type BootstrapResponse = { has_users: boolean };
type UsersResponse = {
  items: { id: number; first_name: string; last_name: string; permission_level: string }[];
};

function onlyDigits(s: string) {
  return s.replace(/[^0-9]/g, "");
}

export function LoginPage() {
  const auth = useAuth();
  const nav = useNavigate();

  const [loading, setLoading] = useState(true);
  const [hasUsers, setHasUsers] = useState<boolean | null>(null);
  const [users, setUsers] = useState<UsersResponse["items"]>([]);
  const [mode, setMode] = useState<"signin" | "register">("signin");

  const [personId, setPersonId] = useState<number | null>(null);
  const [pin, setPin] = useState("");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [permissionLevel, setPermissionLevel] = useState<"admin" | "manager" | "contributor">("contributor");

  const [error, setError] = useState<string | null>(null);
  const [resetPinOpen, setResetPinOpen] = useState(false);
  const [resetPinUserId, setResetPinUserId] = useState<number | null>(null);
  const [resetPinNew, setResetPinNew] = useState("");
  const [resetPinConfirm, setResetPinConfirm] = useState("");
  const [resetPinError, setResetPinError] = useState<string | null>(null);
  const [resetPinSuccess, setResetPinSuccess] = useState(false);

  useEffect(() => {
    if (auth.user && !auth.booting) {
      nav("/", { replace: true });
      return;
    }

    setLoading(true);
    setError(null);

    apiGet<BootstrapResponse>("/api/auth/bootstrap")
      .then(async (b) => {
        setHasUsers(b.has_users);
        if (!b.has_users) {
          setMode("register");
          setPermissionLevel("admin");
          return;
        }
        const u = await apiGet<UsersResponse>("/api/auth/users");
        setUsers(u.items);
        setPersonId(u.items[0]?.id ?? null);
        setMode("signin");
      })
      .catch((e: unknown) => setError(typeof e === "object" ? JSON.stringify(e) : String(e)))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.booting, auth.user]);

  const canSignIn = useMemo(() => {
    return personId != null && pin.length >= 4;
  }, [personId, pin]);

  const canRegister = useMemo(() => {
    return firstName.trim() !== "" && lastName.trim() !== "" && pin.length >= 4;
  }, [firstName, lastName, pin]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    try {
      if (mode === "signin") {
        if (personId == null) throw new Error("Select a user");
        await auth.login({ person_id: personId, pin });
        nav("/", { replace: true });
        return;
      }

      await auth.register({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        pin,
        permission_level: permissionLevel,
      });
      nav("/", { replace: true });
    } catch (e: unknown) {
      const status = typeof e === "object" && e && "status" in e ? Number((e as any).status) : null;
      if (status === 401) {
        setError("Wrong PIN.");
      } else {
        setError(typeof e === "object" ? JSON.stringify(e) : String(e));
      }
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50 to-amber-50 p-4">
      <div className="mx-auto flex min-h-screen w-full max-w-md items-center">
        <div className="w-full space-y-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <div className="text-2xl font-semibold tracking-tight">{PROJECT_CODENAME}</div>
                <div className="text-sm text-muted-foreground">
                  {hasUsers === false ? "Create the first user to bootstrap the app." : "Sign in with your PIN."}
                </div>
              </div>
            </div>
          </div>

          <Card className="bg-white/70 backdrop-blur">
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>{mode === "signin" ? "Sign in" : "Create user"}</CardTitle>
                  <CardDescription>
                    {mode === "signin"
                      ? "Select a user and enter a PIN."
                      : "Create a new user. The first user is automatically admin."}
                  </CardDescription>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant={mode === "signin" ? "default" : "outline"}
                    size="sm"
                    onClick={() => {
                      setMode("signin");
                      setError(null);
                      setPin("");
                    }}
                    disabled={hasUsers === false}
                  >
                    <LogIn className="h-4 w-4" />
                    Sign in
                  </Button>
                  <Button
                    type="button"
                    variant={mode === "register" ? "default" : "outline"}
                    size="sm"
                    onClick={() => {
                      setMode("register");
                      setError(null);
                      setPin("");
                      setFirstName("");
                      setLastName("");
                      setPermissionLevel("contributor");
                    }}
                  >
                    <UserPlus className="h-4 w-4" />
                    Create
                  </Button>
                </div>
              </div>

              {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {error}
                </div>
              ) : null}

              {loading ? <div className="text-sm text-muted-foreground">Loading…</div> : null}
            </CardHeader>

            <CardContent>
              <form onSubmit={onSubmit} className="space-y-4">
                {mode === "signin" ? (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>User</Label>
                      <select
                        value={personId ?? ""}
                        onChange={(e) => setPersonId(e.target.value === "" ? null : Number(e.target.value))}
                        className={cn(
                          "flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                        )}
                      >
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.first_name} {u.last_name} ({u.permission_level})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <Label>PIN</Label>
                      <Input
                        type="password"
                        inputMode="numeric"
                        autoComplete="current-password"
                        value={pin}
                        onChange={(e) => setPin(onlyDigits(e.target.value))}
                        placeholder="••••"
                      />
                      <p className="text-xs text-muted-foreground">Digits only. Minimum 4 characters.</p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" disabled={!canSignIn} className="min-w-28">
                        Sign in
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setMode("register");
                          setError(null);
                          setPin("");
                          setFirstName("");
                          setLastName("");
                          setPermissionLevel("contributor");
                        }}
                      >
                        Create new user
                      </Button>
                      {hasUsers ? (
                        <Button
                          type="button"
                          variant="ghost"
                          className="text-muted-foreground"
                          onClick={() => {
                            setResetPinOpen(true);
                            setResetPinUserId(users[0]?.id ?? null);
                            setResetPinNew("");
                            setResetPinConfirm("");
                            setResetPinError(null);
                            setResetPinSuccess(false);
                          }}
                        >
                          Reset PIN
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label>First name</Label>
                        <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label>Last name</Label>
                        <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label className="flex items-center justify-between gap-2">
                          Permission level
                          {hasUsers === false ? <Badge>first user</Badge> : null}
                        </Label>
                        <select
                          value={permissionLevel}
                          onChange={(e) => setPermissionLevel(e.target.value as "admin" | "manager" | "contributor")}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50"
                          disabled={hasUsers === false}
                        >
                          <option value="admin">admin</option>
                          <option value="manager">manager</option>
                          <option value="contributor">contributor</option>
                        </select>
                        {hasUsers === false ? (
                          <p className="text-xs text-muted-foreground">First user defaults to admin.</p>
                        ) : (
                          <p className="text-xs text-muted-foreground">Managers see their own and direct reports&apos; lists.</p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label>PIN</Label>
                        <Input
                          type="password"
                          inputMode="numeric"
                          autoComplete="new-password"
                          value={pin}
                          onChange={(e) => setPin(onlyDigits(e.target.value))}
                          placeholder="••••"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" disabled={!canRegister} className="min-w-28">
                        Create user
                      </Button>
                      {hasUsers ? (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setMode("signin");
                            setError(null);
                            setPin("");
                          }}
                        >
                          Back to sign in
                        </Button>
                      ) : null}
                    </div>
                  </div>
                )}
              </form>
            </CardContent>
          </Card>

          {/* Reset PIN dialog (from login page when user forgot PIN) */}
          <Dialog
            open={resetPinOpen}
            onOpenChange={(open) => {
              setResetPinOpen(open);
              if (!open) setResetPinError(null);
            }}
          >
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Reset PIN</DialogTitle>
                <DialogDescription>
                  Set a new PIN for a user who forgot theirs. Select the user and enter the new PIN twice.
                </DialogDescription>
              </DialogHeader>
              <form
                className="space-y-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setResetPinError(null);
                  if (resetPinUserId == null) {
                    setResetPinError("Select a user.");
                    return;
                  }
                  if (resetPinNew.length < 4) {
                    setResetPinError("PIN must be at least 4 digits.");
                    return;
                  }
                  if (resetPinNew !== resetPinConfirm) {
                    setResetPinError("PINs do not match.");
                    return;
                  }
                  try {
                    await apiPost<{ ok: boolean; message?: string }>("/api/auth/reset-pin", {
                      person_id: resetPinUserId,
                      pin: resetPinNew,
                    });
                    setResetPinSuccess(true);
                    setResetPinNew("");
                    setResetPinConfirm("");
                    setTimeout(() => {
                      setResetPinOpen(false);
                      setResetPinSuccess(false);
                    }, 1500);
                  } catch (err: unknown) {
                    const detail =
                      typeof err === "object" && err != null && "detail" in err
                        ? String((err as { detail: unknown }).detail)
                        : String(err);
                    setResetPinError(detail);
                  }
                }}
              >
                <div className="space-y-2">
                  <Label>User</Label>
                  <select
                    value={resetPinUserId ?? ""}
                    onChange={(e) => setResetPinUserId(e.target.value === "" ? null : Number(e.target.value))}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.first_name} {u.last_name} ({u.permission_level})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>New PIN</Label>
                  <Input
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    value={resetPinNew}
                    onChange={(e) => setResetPinNew(onlyDigits(e.target.value))}
                    placeholder="••••"
                    minLength={4}
                  />
                  <p className="text-xs text-muted-foreground">Digits only. Minimum 4 characters.</p>
                </div>
                <div className="space-y-2">
                  <Label>Confirm PIN</Label>
                  <Input
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    value={resetPinConfirm}
                    onChange={(e) => setResetPinConfirm(onlyDigits(e.target.value))}
                    placeholder="••••"
                    minLength={4}
                  />
                </div>
                {resetPinError ? (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                    {resetPinError}
                  </div>
                ) : null}
                {resetPinSuccess ? (
                  <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
                    PIN updated. You can sign in now.
                  </div>
                ) : null}
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setResetPinOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={resetPinNew.length < 4 || resetPinConfirm.length < 4 || resetPinUserId == null}
                  >
                    Save new PIN
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </div>
  );
}

