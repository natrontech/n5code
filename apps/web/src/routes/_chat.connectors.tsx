import { createFileRoute } from "@tanstack/react-router";

import { ConnectorsPage } from "../components/connectors/ConnectorsPage";
import { validateSettingsScopeSearch } from "../components/settings/settingsScope";

export const Route = createFileRoute("/_chat/connectors")({
  validateSearch: validateSettingsScopeSearch,
  component: ConnectorsPage,
});
