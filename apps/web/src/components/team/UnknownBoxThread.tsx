import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useGT } from "gt-react";
import { ServerIcon } from "lucide-react";
import { useState } from "react";

import { environmentCatalog } from "~/connection/catalog";
import { isElectron } from "~/env";
import { useAtomCommand } from "~/state/use-atom-command";
import { useEnvironments } from "~/state/environments";
import { PageEmptyState } from "../PageEmptyState";
import { AddEnvironmentDialog } from "../settings/AddEnvironmentDialog";
import { Button } from "../ui/button";
import { WorkspacePageHeader } from "../WorkspacePageHeader";

/**
 * Natron: a colleague's link can lead to a box this app doesn't have, or has switched off. Once
 * it is there, the thread opens at the same address.
 */
export function UnknownBoxThread(props: { readonly environmentId: EnvironmentId }) {
  const { environmentId } = props;
  const gt = useGT();
  const { environments } = useEnvironments();
  const setEnabled = useAtomCommand(environmentCatalog.setEnabled);
  const [addOpen, setAddOpen] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const box = environments.find((environment) => environment.environmentId === environmentId);

  return (
    <div className="flex h-full flex-col">
      <WorkspacePageHeader electron={isElectron} />
      <PageEmptyState
        className="my-auto px-6 pb-20"
        icon={<ServerIcon />}
        title={
          box
            ? gt`This thread is on ${{ name: box.label }}`
            : gt`This thread is on a box you haven't added`
        }
        description={
          box
            ? (box.entry.unsupportedReason ?? gt`This app isn't connected to that box.`)
            : gt`Add it and the thread opens here. Whoever sent the link knows the name of the box.`
        }
      >
        {box ? (
          <Button size="sm" onClick={() => void setEnabled({ environmentId, enabled: true })}>
            {gt`Connect`}
          </Button>
        ) : (
          <AddEnvironmentDialog
            open={addOpen}
            routeTarget={null}
            error={addError}
            savedEnvironments={environments.filter(
              (environment) => environment.entry.target._tag !== "PrimaryConnectionTarget",
            )}
            box
            primary
            onOpenChange={(open) => {
              setAddOpen(open);
              if (!open) setAddError(null);
            }}
            onErrorChange={setAddError}
          />
        )}
      </PageEmptyState>
    </div>
  );
}
