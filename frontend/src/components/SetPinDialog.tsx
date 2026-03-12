import { FormEvent, useState } from "react";
import { apiPost } from "../api/client";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

function onlyDigits(s: string) {
  return s.replace(/[^0-9]/g, "");
}

type SetPinDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set, set PIN for this person (admin/manager). When null, change own PIN. */
  personId: number | null;
  personLabel?: string;
  onSuccess?: () => void;
};

export function SetPinDialog({
  open,
  onOpenChange,
  personId,
  personLabel,
  onSuccess,
}: SetPinDialogProps) {
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function reset() {
    setPin("");
    setConfirmPin("");
    setError(null);
  }

  function handleOpenChange(next: boolean) {
    if (!next) reset();
    onOpenChange(next);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (pin.length < 4) {
      setError("PIN must be at least 4 digits.");
      return;
    }
    if (pin !== confirmPin) {
      setError("PINs do not match.");
      return;
    }
    setLoading(true);
    try {
      await apiPost<{ ok: boolean }>("/api/auth/set-pin", {
        ...(personId != null ? { person_id: personId } : {}),
        pin,
      });
      reset();
      onOpenChange(false);
      onSuccess?.();
    } catch (err: unknown) {
      const detail =
        typeof err === "object" && err != null && "detail" in err
          ? String((err as { detail: unknown }).detail)
          : String(err);
      setError(detail);
    } finally {
      setLoading(false);
    }
  }

  const title = personId != null ? (personLabel ? `Set PIN for ${personLabel}` : "Set PIN") : "Change my PIN";
  const description =
    personId != null
      ? "Set a new PIN for this user. They will use it to sign in."
      : "Choose a new PIN (digits only, at least 4 characters).";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="set-pin-new">New PIN</Label>
            <Input
              id="set-pin-new"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              value={pin}
              onChange={(e) => setPin(onlyDigits(e.target.value))}
              placeholder="••••"
              minLength={4}
              disabled={loading}
            />
            <p className="text-xs text-muted-foreground">Digits only. Minimum 4 characters.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="set-pin-confirm">Confirm PIN</Label>
            <Input
              id="set-pin-confirm"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              value={confirmPin}
              onChange={(e) => setConfirmPin(onlyDigits(e.target.value))}
              placeholder="••••"
              minLength={4}
              disabled={loading}
            />
          </div>
          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {error}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading || pin.length < 4 || confirmPin.length < 4}>
              {loading ? "Saving…" : "Save PIN"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
