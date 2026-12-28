import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { T, useGT } from "gt-react";
import { ImageIcon, RotateCcwIcon, SmileIcon } from "lucide-react";
import { lazy, Suspense, useState } from "react";

import { ProjectFavicon } from "~/components/ProjectFavicon";
import { ProjectFaviconPickerDialog } from "~/components/settings/ProjectFaviconPickerDialog";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "~/components/ui/menu";
import { type ProjectGroupUpdate, useProjectGroupUpdate } from "~/hooks/useProjectGroupUpdate";
import { refreshProjectFaviconUrl } from "~/state/assets";
import { useEnvironment } from "~/state/environments";
import { useEnvironmentsWithScope } from "~/state/session";

const ProjectIconPickerDialog = lazy(() =>
  import("~/components/settings/ProjectIconPickerDialog").then((module) => ({
    default: module.ProjectIconPickerDialog,
  })),
);

/** Natron: a project's picture. A click changes it, for everyone who shares the project. */
export function ProjectPicture({ project }: { readonly project: EnvironmentProject }) {
  const gt = useGT();
  const [picking, setPicking] = useState<"icon" | "file" | null>(null);
  const environment = useEnvironment(project.environmentId);
  const { updateProjectGroup } = useProjectGroupUpdate();
  const editable =
    useEnvironmentsWithScope([project], AuthOrchestrationOperateScope).has(project.environmentId) &&
    environment?.connection.phase === "connected" &&
    project.isScratch !== true;
  const picture = <ProjectFavicon project={project} className="size-7" />;
  if (!editable) return picture;

  const save = async (update: ProjectGroupUpdate) => {
    await updateProjectGroup(
      [{ ...project, environmentLabel: environment.label }],
      update,
      gt`Failed to update project icon`,
    );
    refreshProjectFaviconUrl({
      environmentId: project.environmentId,
      cwd: project.workspaceRoot,
      faviconPath: update.faviconPath ?? null,
    });
  };
  const close = (open: boolean) => {
    if (!open) setPicking(null);
  };
  return (
    <>
      <Menu>
        <MenuTrigger
          render={
            <button
              type="button"
              aria-label={gt`Change the picture of ${{ project: project.title }}`}
              className="-m-1 flex shrink-0 cursor-pointer rounded-lg p-1 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-popup-open:bg-accent"
            />
          }
        >
          {picture}
        </MenuTrigger>
        <MenuPopup align="start">
          <MenuItem onClick={() => setPicking("icon")}>
            <SmileIcon />
            <T>Choose an icon or emoji</T>
          </MenuItem>
          <MenuItem onClick={() => setPicking("file")}>
            <ImageIcon />
            <T>Choose a picture from the repository</T>
          </MenuItem>
          {project.faviconPath != null || project.projectIcon != null ? (
            <>
              <MenuSeparator />
              <MenuItem onClick={() => void save({ faviconPath: null, projectIcon: null })}>
                <RotateCcwIcon />
                <T>Use the repository's own picture</T>
              </MenuItem>
            </>
          ) : null}
        </MenuPopup>
      </Menu>
      {picking === "file" ? (
        <ProjectFaviconPickerDialog
          open
          cwd={project.workspaceRoot}
          environmentId={project.environmentId}
          projectName={project.title}
          onOpenChange={close}
          onSelect={(faviconPath) => void save({ faviconPath, projectIcon: null })}
        />
      ) : null}
      {picking === "icon" ? (
        <Suspense fallback={null}>
          <ProjectIconPickerDialog
            open
            current={project.projectIcon ?? null}
            projectName={project.title}
            onOpenChange={close}
            onSelect={(projectIcon) => void save({ faviconPath: null, projectIcon })}
          />
        </Suspense>
      ) : null}
    </>
  );
}
