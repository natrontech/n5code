import { useGT } from "gt-react";
import { UsersIcon } from "lucide-react";

import type { EnvironmentPresentation } from "~/state/environments";
import { useSharedEnvironments } from "~/state/n5";

/** Pages whose settings live on the box. The others save on this device, or say it row by row. */
export const SETTINGS_SHARED_PATHS: ReadonlySet<string> = new Set([
  "/settings/keybindings",
  "/settings/providers",
  "/settings/threads",
  "/settings/projects",
  "/settings/source-control",
  "/settings/worktrees",
  "/settings/secrets",
  "/settings/maintenance",
]);

/** Natron: a box has one set of settings, so a change reaches every colleague who works on it. */
export function SettingsSharedNote(props: {
  readonly environments: readonly EnvironmentPresentation[];
}) {
  const gt = useGT();
  const boxes = useSharedEnvironments(props.environments)
    .map(({ label }) => label)
    .join(", ");
  if (boxes === "") return null;
  return (
    <p className="flex min-w-0 items-center gap-1.5 px-3 text-xs text-muted-foreground sm:px-4">
      <UsersIcon aria-hidden className="size-3.5 shrink-0" />
      <span className="min-w-0">{gt`Changes here apply to everyone on ${{ boxes }}.`}</span>
    </p>
  );
}
