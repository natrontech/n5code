import { useGT, useMessages } from "gt-react";

import type { DraftState } from "~/components/settings/scheduledTasksSettings.logic";
import { Button } from "~/components/ui/button";

import {
  applyScheduleExample,
  offersScheduleExamples,
  type ScheduleExample,
} from "./scheduleExamples.logic";

/** Natron: the empty page's examples inside the dialog, for everyone who joins a box with schedules. */
export function ScheduleExamples(props: {
  readonly examples: ReadonlyArray<ScheduleExample>;
  readonly draft: DraftState;
  readonly empty: DraftState;
  readonly onUse: (draft: DraftState) => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const { draft, empty, onUse } = props;
  const examples = props.examples.map((entry) => ({ ...entry, title: messages(entry.title) }));
  if (!offersScheduleExamples(draft.prompt, examples)) return null;
  return (
    <div role="group" aria-label={gt`Start from an example`} className="flex flex-wrap gap-1.5">
      {examples.map((example) => {
        const chosen = example.description === draft.prompt;
        return (
          <Button
            key={example.title}
            size="xs"
            variant="outline"
            aria-pressed={chosen}
            data-pressed={chosen || undefined}
            onClick={() => onUse(applyScheduleExample(draft, example, examples, empty))}
          >
            {example.title}
          </Button>
        );
      })}
    </div>
  );
}
