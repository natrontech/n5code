import {
  buildProjectGroups,
  selectProjectGroupingSettings,
} from "@t3tools/client-runtime/state/project-grouping";
import { useMessages } from "gt-react";
import * as Schema from "effect/Schema";

import { useLocalStorage } from "~/hooks/useLocalStorage";
import { useClientSettings } from "~/hooks/useSettings";
import { useProjects } from "~/state/entities";
import { usePrimaryEnvironmentId } from "~/state/environments";
import { type ProjectFolds, projectSections, type SectionRow } from "./projectSections";

const StoredFolds = Schema.Record(Schema.String, Schema.Boolean);
const NO_FOLDS: typeof StoredFolds.Type = {};

/** Only what a person changed is stored: the default follows what a project holds at that moment. */
function useProjectFolds(page: "pull-requests" | "issues"): ProjectFolds {
  const [stored, setStored] = useLocalStorage(`t3code.projectFolds.${page}`, NO_FOLDS, StoredFolds);
  return {
    isOpen: (key, byDefault) => stored[key] ?? byDefault,
    setOpen: (key, open) => setStored((current) => ({ ...current, [key]: open })),
  };
}

/** A page's rows by project, as the sidebar groups and names them. */
export function useProjectSections<Row extends SectionRow>({
  page,
  narrowed,
  ...input
}: Omit<Parameters<typeof projectSections<Row>>[0], "groups" | "folds"> & {
  page: "pull-requests" | "issues";
  /** A search or filter narrows the list, so everything it finds shows. */
  narrowed: boolean;
}) {
  const groups = buildProjectGroups(
    {
      projects: useProjects(),
      settings: useClientSettings(selectProjectGroupingSettings),
      preferredEnvironmentId: usePrimaryEnvironmentId(),
      groupScratchProjects: true,
    },
    useMessages(),
  );
  const pageFolds = useProjectFolds(page);
  const folds = narrowed ? null : pageFolds;
  return { folds, sections: projectSections({ ...input, groups, folds }) };
}
