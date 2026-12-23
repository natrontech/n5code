import { createFileRoute } from "@tanstack/react-router";

import { RunsPage, type RunsSearch } from "../components/runs/RunsPage";

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);

export const Route = createFileRoute("/_chat/runs")({
  validateSearch: (raw: Record<string, unknown>): RunsSearch => ({
    project: text(raw.project),
    q: text(raw.q),
  }),
  component: RunsRoute,
});

function RunsRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <RunsPage
      search={search}
      onSearchChange={(next) =>
        void navigate({ search: (current) => ({ ...current, ...next }), replace: true })
      }
    />
  );
}
