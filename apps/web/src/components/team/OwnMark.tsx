import type { MarkStyle } from "@t3tools/contracts/settings";
import { T, useGT, useMessages } from "gt-react";
import { CheckIcon } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "~/components/ui/button";
import { DraftInput } from "~/components/ui/draft-input";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "~/components/ui/popover";
import { toastManager } from "~/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { useMarkStyle, useOwnNames } from "~/state/n5";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";
import { cleanInitials, colorOfName, MARK_COLORS, MARK_ICONS, PLAIN_MARK } from "./markStyle";
import { initialsOf } from "./teamPeople";

/** Natron: lets a person choose the colour and the initials or icon others see on every box. */
export function OwnMark({ name }: { readonly name: string }) {
  const gt = useGT();
  const m = useMessages();
  const initialsId = useId();
  const iconsId = useId();
  const boxes = useOwnNames().filter((own) => own.name === name);
  const saved = useMarkStyle(name) ?? PLAIN_MARK;
  // Until the box has answered, a second choice must build on the first.
  const [draft, setDraft] = useState(PLAIN_MARK);
  const mark = draft.at > saved.at ? draft : saved;
  const color = mark.color || colorOfName(name);
  const save = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });
  if (boxes.length === 0) return null;

  const change = async (choice: Partial<MarkStyle>) => {
    const next = { ...mark, ...choice, at: Math.max(Date.now(), mark.at + 1) };
    setDraft(next);
    const results = await Promise.all(
      boxes.map(({ environmentId }) =>
        save({ environmentId, input: { patch: { peopleMarks: { [name]: next } } } }),
      ),
    );
    if (results.some((result) => result._tag === "Failure")) {
      setDraft(PLAIN_MARK);
      toastManager.add({ type: "error", title: gt`Couldn't save this on every box` });
    }
  };

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button size="xs" variant="ghost-muted">
            <T>Customize</T>
          </Button>
        }
      />
      <PopoverPopup align="end" className="w-60">
        <div className="flex flex-col gap-3">
          <PopoverTitle>
            <T>How others see you</T>
          </PopoverTitle>
          <ToggleGroup
            variant="default"
            size="sm"
            className="grid w-full grid-cols-6"
            aria-label={gt`Color`}
            value={[color]}
            onValueChange={([next = ""]) => void change({ color: next })}
          >
            {MARK_COLORS.map((choice) => (
              <ToggleGroupItem key={choice.color} value={choice.color} aria-label={m(choice.name)}>
                <span
                  className="flex size-5 items-center justify-center rounded-full text-black/85 forced-color-adjust-none"
                  style={{ backgroundColor: choice.color }}
                >
                  {choice.color === color ? <CheckIcon className="size-3" /> : null}
                </span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={initialsId} className="text-xs text-muted-foreground">
              <T>Initials</T>
            </label>
            <span className="w-16">
              <DraftInput
                id={initialsId}
                size="compact"
                value={mark.initials}
                placeholder={initialsOf(name)}
                normalizeDraft={(_previous, next) => cleanInitials(next)}
                onCommit={(initials) => void change({ initials, icon: "" })}
              />
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <span id={iconsId} className="text-xs text-muted-foreground">
              <T>Or an icon</T>
            </span>
            <ToggleGroup
              variant="default"
              size="sm"
              className="grid w-full grid-cols-6"
              aria-labelledby={iconsId}
              value={[mark.icon]}
              onValueChange={([icon = ""]) => void change({ icon })}
            >
              {MARK_ICONS.map(({ icon, name: label, Icon }) => (
                <ToggleGroupItem key={icon} value={icon} aria-label={m(label)}>
                  <Icon />
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
