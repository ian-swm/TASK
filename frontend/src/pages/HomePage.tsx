import { Link } from "react-router-dom";
import { BookOpen, Database, ListTodo, Users } from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";

export function HomePage() {
  const auth = useAuth();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Home</h1>
          <p className="text-sm text-muted-foreground">A fast table viewer + CRUD scaffold you can grow into a real tool.</p>
        </div>
        {auth.user ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>
              Signed in as {auth.user.first_name} {auth.user.last_name}
            </span>
            <Badge variant="secondary">{auth.user.permission_level}</Badge>
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              How to start a new tool
            </CardTitle>
            <CardDescription>Keep it simple: define your tables first, then build UI.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal space-y-2 pl-4 text-sm text-muted-foreground">
              <li>Pick a project codename (this becomes your repo/tool name).</li>
              <li>
                Write a 1-page PRD + MVP scope in <code className="rounded bg-muted px-1 py-0.5">docs/</code> (copy templates from{" "}
                <code className="rounded bg-muted px-1 py-0.5">docs/templates/</code>).
              </li>
              <li>
                Add your first table via a SQL migration in{" "}
                <code className="rounded bg-muted px-1 py-0.5">db/migrations/</code>.
              </li>
              <li>
                Expose the table in{" "}
                <code className="rounded bg-muted px-1 py-0.5">backend/app/db/registry.py</code> so it appears in the sidebar.
              </li>
            </ol>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-5 w-5 text-primary" />
              Quick links
            </CardTitle>
            <CardDescription>Jump into the default tables.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button asChild variant="outline" className="w-full justify-start">
              <Link to="/lists">
                <ListTodo className="h-4 w-4" />
                View to-do lists
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start">
              <Link to="/tables/people">
                <Users className="h-4 w-4" />
                People table
              </Link>
            </Button>
            <p className="text-xs text-muted-foreground">
              Use the sidebar to browse tables and view your lists.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
