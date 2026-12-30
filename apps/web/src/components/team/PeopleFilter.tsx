import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { T, useGT } from "gt-react";
import { CalendarClockIcon, CheckIcon, ChevronDownIcon, UsersIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import {
  Combobox,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxSearchInput,
  ComboboxTrigger,
} from "~/components/ui/combobox";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { ownerPerson, personOwner, useScheduledTaskLists, WORKING } from "~/state/n5";
import { PersonMark } from "./PersonMark";
import { useTeamPeople } from "./useTeamPeople";

/** Faces beside the menu: you and whoever is busiest. The menu holds everyone else. */
const SHOWN_FACES = 3;

interface Choice {
  readonly owner: string;
  readonly name: string;
  /** What they do right now, such as "2 working"; empty when nothing. */
  readonly state: string;
  readonly mark: ReactNode;
}

/**
 * Natron: whose threads to list. The menu names the choice and finds anyone by typing; the faces
 * are shortcuts, so the row keeps its width however many people share a box. Hidden while there is
 * nobody to tell apart.
 */
export function PeopleFilter(props: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (owner: string) => void;
  /** Natron: says which threads a list holds, as the list's own title. */
  readonly title?: boolean;
}) {
  const gt = useGT();
  const { title, value } = props;
  const [open, setOpen] = useState(false);
  const named = useTeamPeople().filter((person) => person.name !== "");
  const hasSchedules = useScheduledTaskLists().some(({ tasks }) => (tasks ?? []).length > 0);
  if (named.length < 2 && !hasSchedules && value === "everyone") {
    return title ? (
      <h2 className="truncate px-2.5 text-base font-semibold">{gt`Threads`}</h2>
    ) : null;
  }

  const people = named
    .toSorted((left, right) => Number(right.you) - Number(left.you))
    .map((person): Choice => {
      const working = person.now.filter((it) => WORKING.has(resolveThreadListStatus(it))).length;
      const waiting = person.now.length - working;
      const busy = working > 0;
      return {
        owner: person.you ? "mine" : personOwner(person.name),
        name: person.you
          ? gt({ context: "filter: threads this person started" })`You`
          : person.name,
        state: busy
          ? gt`${{ count: working }} working`
          : waiting > 0
            ? gt`${{ count: waiting }} waiting`
            : person.online
              ? gt`Online`
              : "",
        mark: <PersonFace name={person.name} busy={busy} online={person.online} />,
      };
    });
  const everyone: Choice = {
    owner: "everyone",
    name: gt({ context: "filter: threads started by anyone" })`Everyone`,
    state: "",
    mark: (
      <IconFace>
        <UsersIcon />
      </IconFace>
    ),
  };
  const schedules: Choice = {
    owner: "scheduled",
    name: gt({ context: "filter: threads that scheduled tasks run" })`Schedules`,
    state: "",
    mark: (
      <IconFace>
        <CalendarClockIcon />
      </IconFace>
    ),
  };
  const choices = [
    everyone,
    ...people,
    ...(hasSchedules || value === "scheduled" ? [schedules] : []),
  ];
  // Someone chosen earlier can drop out of the list, a week after they were last seen.
  const away = ownerPerson(value) ?? "";
  const current = choices.find((choice) => choice.owner === value) ?? {
    owner: value,
    name: away,
    state: "",
    mark: <PersonMark label={away} />,
  };
  const more = people.length - SHOWN_FACES;
  const titleOf = ({ owner, name }: Choice) =>
    owner === "everyone" ? gt`All threads` : owner === "mine" ? gt`Your threads` : name;

  return (
    <div role="group" aria-label={props.label} className="flex min-w-0 items-center gap-1">
      <Combobox
        items={choices}
        autoHighlight
        open={open}
        onOpenChange={setOpen}
        value={current}
        itemToStringLabel={(choice: Choice) => choice.name}
        isItemEqualToValue={(left: Choice, right: Choice) => left.owner === right.owner}
        onValueChange={(choice: Choice | null) => {
          if (choice !== null) props.onChange(choice.owner);
        }}
      >
        <ComboboxTrigger
          aria-label={`${props.label}: ${current.name}`}
          render={
            <button
              type="button"
              className={cn(
                "flex min-w-0 cursor-pointer items-center rounded-md outline-none [-webkit-app-region:no-drag] hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                title
                  ? "h-7 gap-0.5 ps-2.5 pe-0.5 text-base font-semibold max-md:ps-0.5"
                  : "h-8 flex-1 gap-2 px-1 text-sm font-medium",
              )}
            />
          }
        >
          {title ? null : current.mark}
          <span className="min-w-0 truncate">{title ? titleOf(current) : current.name}</span>
          <ChevronDownIcon className="size-3 shrink-0 text-muted-foreground" />
        </ComboboxTrigger>
        <ComboboxPopup aria-label={props.label} className="w-64">
          <ComboboxSearchInput placeholder={gt`Search people...`} />
          <ComboboxEmpty>
            <T>Nobody by that name.</T>
          </ComboboxEmpty>
          <ComboboxList>
            {(choice: Choice) => (
              <ComboboxItem key={choice.owner} value={choice}>
                {choice.mark}
                <span className="line-clamp-2 min-w-0 flex-1 wrap-anywhere">{choice.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{choice.state}</span>
                {choice.owner === value ? <CheckIcon /> : null}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxPopup>
      </Combobox>
      {title || people.length < 2 ? null : (
        // A phone's width goes to the page's title; the menu holds everyone.
        <span className="flex shrink-0 items-center max-sm:hidden">
          {people.slice(0, SHOWN_FACES).map((choice) => (
            <Face
              key={choice.owner}
              choice={choice}
              chosen={choice.owner === value}
              onChoose={() => props.onChange(choice.owner === value ? "everyone" : choice.owner)}
            />
          ))}
          {more > 0 ? (
            <button
              type="button"
              aria-label={gt`${{ count: more }} more people`}
              onClick={() => setOpen(true)}
              className="h-7 cursor-pointer rounded-md px-1 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              {`+${more}`}
            </button>
          ) : null}
        </span>
      )}
    </div>
  );
}

/** One click shows this person's threads, another shows everyone's again. */
function Face(props: {
  readonly choice: Choice;
  readonly chosen: boolean;
  readonly onChoose: () => void;
}) {
  const { name, state, mark } = props.choice;
  const hint = state === "" ? name : `${name} · ${state}`;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={hint}
            aria-pressed={props.chosen}
            onClick={props.onChoose}
            className={cn(
              "flex h-7 w-7.5 cursor-pointer items-center justify-center rounded-full outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              props.chosen
                ? "[&>span>*:first-child]:ring-2 [&>span>*:first-child]:ring-primary"
                : "hover:opacity-80",
            )}
          />
        }
      >
        {mark}
      </TooltipTrigger>
      <TooltipPopup side="bottom">{hint}</TooltipPopup>
    </Tooltip>
  );
}

function IconFace(props: { readonly children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground/8 text-muted-foreground [&>svg]:size-3.5"
    >
      {props.children}
    </span>
  );
}

/** A dot marks who is online; it pulses blue while agents work for them. */
function PersonFace(props: {
  readonly name: string;
  readonly busy: boolean;
  readonly online: boolean;
}) {
  return (
    <span className="relative shrink-0">
      <PersonMark label={props.name} />
      {props.busy || props.online ? (
        <span
          aria-hidden
          className={cn(
            "absolute -end-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-sidebar",
            props.busy ? "bg-info-foreground motion-safe:animate-pulse" : "bg-success",
          )}
        />
      ) : null}
    </span>
  );
}
