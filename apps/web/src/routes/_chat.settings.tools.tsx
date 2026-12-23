import { createFileRoute, redirect } from "@tanstack/react-router";

// Tools are the Connectors page; links into Settings, search results included, land there.
export const Route = createFileRoute("/_chat/settings/tools")({
  beforeLoad: ({ search, location }) => {
    throw redirect({ to: "/connectors", search, hash: location.hash, replace: true });
  },
});
