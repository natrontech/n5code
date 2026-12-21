import { createFileRoute } from "@tanstack/react-router";

import { SchedulesPage } from "../components/schedules/SchedulesPage";
import { validateScheduledTasksSearch } from "../components/settings/scheduledTasksSettings.logic";

export const Route = createFileRoute("/_chat/schedules")({
  validateSearch: validateScheduledTasksSearch,
  component: SchedulesPage,
});
