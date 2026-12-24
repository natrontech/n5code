import { createFileRoute } from "@tanstack/react-router";

import { ImprovePage } from "../components/improve/ImprovePage";

export const Route = createFileRoute("/_chat/improve")({
  component: ImprovePage,
});
