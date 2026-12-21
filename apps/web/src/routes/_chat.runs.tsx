import { createFileRoute } from "@tanstack/react-router";

import { RunsPage } from "../components/runs/RunsPage";

export const Route = createFileRoute("/_chat/runs")({
  component: RunsPage,
});
