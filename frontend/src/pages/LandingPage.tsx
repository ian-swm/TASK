import { useEffect, useState } from "react";
import { ExternalLink, HeartPulse } from "lucide-react";

import { apiGet } from "../api/client";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { PROJECT_CODENAME } from "../config/project";

type Health = {
  status: string;
  database_path: string;
  api_port: number;
  db_ok: boolean;
  db_error: string | null;
};

export function LandingPage() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiGet<Health>("/api/health")
      .then(setHealth)
      .catch((e: unknown) => setError(typeof e === "object" ? JSON.stringify(e) : String(e)));
  }, []);

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{PROJECT_CODENAME}</h1>
        <p className="text-sm text-muted-foreground">Database viewer + simple CRUD scaffold (schema TBD).</p>
      </div>

      <Button asChild variant="outline" className="w-fit">
        <a href="/docs" target="_blank" rel="noreferrer">
          <ExternalLink className="h-4 w-4" />
          API Docs
        </a>
      </Button>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <HeartPulse className="h-4 w-4 text-primary" />
            API Health
          </CardTitle>
        </CardHeader>
        <CardContent>
          {error ? (
            <pre className="whitespace-pre-wrap text-sm text-destructive">{error}</pre>
          ) : health ? (
            <pre className="overflow-auto rounded-lg bg-muted p-3 text-xs">{JSON.stringify(health, null, 2)}</pre>
          ) : (
            <p className="text-sm text-muted-foreground">Loading API health…</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
