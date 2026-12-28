import { T, useGT } from "gt-react";
import { ChevronDownIcon, FolderPlusIcon } from "lucide-react";

import { APP_VERSION } from "~/branding";
import { openCommandPalette } from "~/commandPaletteBus";
import { PageEmptyState } from "~/components/PageEmptyState";
import { PageMark } from "~/components/PageMark";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { RelativeTimeLabel } from "~/components/sidebar/SidebarThreadRow";
import { FoldedLines } from "~/components/team/FoldedLines";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { Button } from "~/components/ui/button";
import { SidebarInset } from "~/components/ui/sidebar";
import { isElectron } from "~/env";
import { useNowMinute } from "~/hooks/useNowMinute";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { useProjects, useQuietThreadShells } from "~/state/entities";
import { useEnvironments } from "~/state/environments";
import { threadKey } from "~/state/n5";
import { ChangeList } from "./ChangeList";
import { IdeaList } from "./IdeaList";
import { ImproveCard } from "./ImproveCard";
import { ImprovementLine } from "./ImprovementLine";
import { isN5Project, listImprovements, type Release, shortVersion } from "./improvements";
import { useReleases } from "./releases";
import { useN5Project } from "./useStartImprovement";

const SHOWN_IMPROVEMENTS = 8;
const SHOWN_RELEASES = 5;

/** Natron: improve N5 from inside N5: say what is wrong, follow it to its release, see what is new. */
export function ImprovePage() {
  const gt = useGT();
  const project = useN5Project();
  const { environments } = useEnvironments();
  const releases = useReleases();
  const now = Date.parse(`${useNowMinute()}:00.000Z`);
  const sources = new Set(
    useProjects()
      .filter(isN5Project)
      .map(({ environmentId, id }) => threadKey(environmentId, id)),
  );
  const threads = useQuietThreadShells().filter(({ environmentId, projectId }) =>
    sources.has(threadKey(environmentId, projectId)),
  );
  const improvements = listImprovements(threads, releases ?? [], now);
  const box = environments.find(({ environmentId }) => environmentId === project?.environmentId);
  const runsOn = (version: string) => [
    ...(version === APP_VERSION && isElectron ? [gt`This app`] : []),
    ...environments
      .filter(({ serverConfig }) => serverConfig?.environment.serverVersion === version)
      .map(({ label }) => label),
  ];

  return (
    <SidebarInset
      {...workspaceAreaProps("improve", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <WorkspaceBreadcrumb ariaLabel={gt`Improve N5 breadcrumb`}>
            <WorkspaceBreadcrumbItem current className="gap-2">
              <PageMark page="improve" />
              <h1 className="truncate">{gt`Improve N5`}</h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
        </WorkspacePageHeader>
        <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer className="min-h-full gap-8">
            {project === null ? (
              <PageEmptyState
                className="py-8"
                icon={<FolderPlusIcon />}
                title={gt`No box has N5's source yet`}
                description={gt`Add the project natrontech/n5code to a box. Then you can say here what should be better, and an agent there changes it.`}
              >
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openCommandPalette({ open: "add-project" })}
                >
                  <T>Add project</T>
                </Button>
              </PageEmptyState>
            ) : (
              <section className="flex flex-col gap-2.5">
                <ImproveCard project={project} />
                <p className="px-3 text-xs/5 text-pretty text-muted-foreground">
                  {gt`An agent on ${{ box: box?.label ?? "" }} works on it. The source is public, so leave customers and their data out.`}
                </p>
              </section>
            )}
            {project === null ? null : <IdeaList project={project} />}
            {improvements.length === 0 ? null : (
              <section className="flex flex-col gap-2.5">
                <h2 className="px-3 text-sm font-medium">{gt`On the way`}</h2>
                <SettingsGroup className="overflow-hidden">
                  <FoldedLines
                    first={SHOWN_IMPROVEMENTS}
                    lines={improvements.map((improvement) => (
                      <ImprovementLine
                        key={threadKey(improvement.thread.environmentId, improvement.thread.id)}
                        improvement={improvement}
                      />
                    ))}
                  />
                </SettingsGroup>
              </section>
            )}
            <section className="flex flex-col gap-2.5">
              <h2 className="px-3 text-sm font-medium">{gt`What's new`}</h2>
              {releases === null ? (
                <p className="px-3 text-sm text-muted-foreground">{gt`Loading releases…`}</p>
              ) : releases.length === 0 ? (
                <p className="px-3 text-sm text-muted-foreground">
                  {gt`GitHub did not answer. Open this page again later to see the releases.`}
                </p>
              ) : (
                <SettingsGroup className="@container overflow-hidden">
                  {releases.slice(0, SHOWN_RELEASES).map((release, index) => (
                    <ReleaseRow
                      key={release.version}
                      release={release}
                      open={index === 0}
                      runsOn={runsOn(release.version)}
                    />
                  ))}
                </SettingsGroup>
              )}
            </section>
          </WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}

function ReleaseRow(props: {
  readonly release: Release;
  readonly open: boolean;
  /** The machines and the app that run this release. */
  readonly runsOn: ReadonlyArray<string>;
}) {
  const { release, runsOn } = props;
  return (
    <details open={props.open} className="group/release">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span className="font-medium tabular-nums">{shortVersion(release.version)}</span>
        <span className="flex min-w-0 flex-1 flex-wrap gap-1">
          {runsOn.map((name) => (
            <span
              key={name}
              className="max-w-full truncate rounded-full bg-muted px-2 text-xs/5 text-muted-foreground"
            >
              {name}
            </span>
          ))}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          <RelativeTimeLabel timestamp={release.publishedAt} />
        </span>
        <ChevronDownIcon
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open/release:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="px-3 pt-1 pb-5 @xl:pe-10">
        <ChangeList groups={release.groups} />
      </div>
    </details>
  );
}
