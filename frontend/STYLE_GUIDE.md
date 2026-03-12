# Kenobi Frontend UI Guide

This frontend is built for quickly creating **sleek, modern PM-facing screens** without inventing new styling patterns each time.

## What to use
- **Tailwind CSS** for layout, spacing, typography, and responsive behavior.
- **shadcn/ui-style components** in `src/components/ui/` for consistent buttons, inputs, cards, menus, etc.
- **Lucide icons** via `lucide-react`.

## Quick rules (defaults)
- Prefer **Card-based layouts** for pages: header + content + actions.
- Use **consistent spacing**: `gap-2`, `gap-4`, `space-y-4`, `p-4 md:p-6`.
- Keep pages readable: wrap content in a max width container (the app shell uses `max-w-6xl`).
- Prefer `Button` variants over custom `<button>` styling:
  - primary action: `variant="default"`
  - secondary action: `variant="outline"` or `variant="secondary"`
  - destructive: `variant="destructive"`
  - low emphasis: `variant="ghost"`

## Files to copy patterns from
- App chrome + navigation: `src/layout/AppShell.tsx`
- Auth screen: `src/pages/LoginPage.tsx`
- Table viewer: `src/pages/TablePage.tsx`

## Minimal example
```tsx
import { Button } from "./components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./components/ui/card";

export function Example() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>New page</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">Start with cards and clear actions.</p>
        <Button>Primary action</Button>
      </CardContent>
    </Card>
  );
}
```

