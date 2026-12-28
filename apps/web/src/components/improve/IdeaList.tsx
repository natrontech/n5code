import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import type { ScheduledTask } from "@t3tools/contracts/scheduledTask";
import { Link } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { ArrowUpToLineIcon, XIcon } from "lucide-react";
import { useId, useState } from "react";

import { ScheduledRelativeLabel } from "~/components/settings/ScheduledRelativeLabel";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { RelativeTimeLabel } from "~/components/sidebar/SidebarThreadRow";
import { FoldedLines } from "~/components/team/FoldedLines";
import { PersonMark } from "~/components/team/PersonMark";
import { Button, InlineButton } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { toastManager } from "~/components/ui/toast";
import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";
import { useStarterName } from "~/state/n5";
import { writtenText } from "./reportDetails";
import {
  useIdeaCommands,
  useIdeas,
  useMayKeepIdeas,
  useStartImprovement,
} from "./useStartImprovement";

const SHOWN_IDEAS = 8;

/** Natron: what people want in N5 and nobody works on yet, in the order the loop takes it. */
export function IdeaList({ project }: { readonly project: EnvironmentProject }) {
  const gt = useGT();
  const { ideas, loop } = useIdeas(project);
  if (ideas.length === 0) return null;
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline gap-x-3 px-3">
        <h2 className="text-sm font-medium">{gt`Ideas`}</h2>
        <p className="min-w-0 text-xs/5 text-muted-foreground">
          {loop === null
            ? gt`No schedule works through them yet.`
            : gt`"${{ schedule: loop.title }}" takes the top one at its next run.`}{" "}
          <Link to="/schedules" className="underline underline-offset-2 hover:text-foreground">
            {loop === null ? gt`Set one up` : <ScheduledRelativeLabel value={loop.nextRunAt} />}
          </Link>
        </p>
      </div>
      <SettingsGroup className="overflow-hidden">
        <FoldedLines
          first={SHOWN_IDEAS}
          lines={ideas.map((idea, index) => (
            <IdeaLine
              key={idea.id}
              project={project}
              idea={idea}
              ideas={ideas}
              first={index === 0}
            />
          ))}
        />
      </SettingsGroup>
    </section>
  );
}

function IdeaLine(props: {
  readonly project: EnvironmentProject;
  readonly idea: ScheduledTask;
  readonly ideas: ReadonlyArray<ScheduledTask>;
  readonly first: boolean;
}) {
  const { project, idea, ideas } = props;
  const gt = useGT();
  const starterName = useStarterName();
  const start = useStartImprovement();
  const { keep, toTop, drop } = useIdeaCommands(project);
  const mayKeep = useMayKeepIdeas(project);
  const [busy, setBusy] = useState(false);
  const { environmentId } = project;
  const textId = useId();
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    await work();
    setBusy(false);
  };
  const begin = async () => {
    const thread = await start({ project, prompt: idea.prompt, images: [], plan: false });
    // Only now, so an idea is never lost to a start that failed.
    if (thread !== null) await drop(idea);
  };
  const remove = async () => {
    const { schedule } = idea;
    if (!(await drop(idea)) || schedule.type !== "once") return;
    const toast = toastManager.add({
      type: "info",
      title: gt`Idea deleted`,
      actionProps: {
        children: gt`Undo`,
        onClick: () => {
          toastManager.close(toast);
          void keep(idea.prompt, schedule.runAt);
        },
      },
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
      <PersonMark label={starterName({ environmentId, createdByClient: idea.createdByClient })} />
      <div className="flex min-w-64 flex-1 flex-col gap-0.5">
        <p
          id={textId}
          ref={(element) => {
            if (element === null) return;
            return observeResize(element, () => {
              // Unfolded, nothing is cut; clearing it would take the button away on "Show less".
              if (!open) setCut(element.scrollHeight > element.clientHeight + 1);
            });
          }}
          className={cn("text-sm whitespace-pre-line wrap-anywhere", !open && "line-clamp-4")}
        >
          {writtenText(idea.prompt)}
        </p>
        <span className="flex gap-3 text-xs/4 text-muted-foreground tabular-nums">
          <RelativeTimeLabel timestamp={idea.createdAt} />
          {cut || open ? (
            <InlineButton
              tone="muted"
              aria-expanded={open}
              aria-controls={textId}
              onClick={() => setOpen(!open)}
            >
              {open ? gt`Show less` : gt`Show more`}
            </InlineButton>
          ) : null}
        </span>
      </div>
      <div className="ms-auto flex items-center gap-1">
        {props.first || !mayKeep ? null : (
          <Button
            size="icon-xs"
            variant="ghost"
            disabled={busy}
            aria-label={gt`Move to the top`}
            title={gt`Move to the top`}
            onClick={() => void run(() => toTop(idea, ideas))}
          >
            <ArrowUpToLineIcon />
          </Button>
        )}
        {mayKeep ? (
          <Button
            size="icon-xs"
            variant="ghost"
            disabled={busy}
            aria-label={gt`Delete idea`}
            title={gt`Delete idea`}
            onClick={() => void run(remove)}
          >
            <XIcon />
          </Button>
        ) : null}
        <Button
          size="xs"
          variant="outline"
          className="ms-1"
          disabled={busy}
          onClick={() => void run(begin)}
        >
          {busy ? <Spinner /> : null}
          <T>Fix it now</T>
        </Button>
      </div>
    </div>
  );
}
