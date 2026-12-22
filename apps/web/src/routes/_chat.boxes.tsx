import { createFileRoute } from "@tanstack/react-router";

import { BoxesPage } from "../components/boxes/BoxesPage";

export const Route = createFileRoute("/_chat/boxes")({
  component: BoxesPage,
});
