import { Link } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { CalendarClockIcon, UsersIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { ownerPerson, personOwner, useScheduledTaskLists } from "~/state/n5";
import { PersonMark } from "./PersonMark";
import { useTeamPeople } from "./useTeamPeople";

const SHOWN_PEOPLE = 4;

/**
 * Natron: whose threads to list, as a row of faces. The chosen one opens to its name; choosing it
 * again shows everyone. Hidden while there is nobody to tell apart.
 */
export function PeopleFilter(props: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (owner: string) => void;
}) {
  const gt = useGT();
  const { value } = props;
  const named = useTeamPeople().filter((person) => person.name !== "");
  const hasSchedules = useScheduledTaskLists().some(({ tasks }) => (tasks ?? []).length > 0);
  if (named.length < 2 && !hasSchedules && value === "everyone") return null;

  const chosen = ownerPerson(value);
  const others = named
    .filter((person) => !person.you)
    // Whoever is chosen stays in sight, however many others are busier.
    .toSorted((left, right) => Number(right.name === chosen) - Number(left.name === chosen));
  const you = named.find((person) => person.you);
  const choose = (owner: string) => props.onChange(owner === value ? "everyone" : owner);
  const hintOf = (name: string, person: (typeof named)[number]) =>
    person.now.length > 0
      ? gt`${{ name }}: ${{ count: person.now.length }} working`
      : person.online
        ? gt`${{ name }}: online`
        : name;

  return (
    <div role="group" aria-label={props.label} className="flex min-w-0 items-center gap-0.5">
      <Face
        name={gt({ context: "filter: threads started by anyone" })`Everyone`}
        chosen={value === "everyone"}
        onChoose={() => props.onChange("everyone")}
      >
        <IconFace>
          <UsersIcon />
        </IconFace>
      </Face>
      {you === undefined ? null : (
        <Face
          name={gt({ context: "filter: threads this person started" })`You`}
          hint={hintOf(gt({ context: "filter: threads this person started" })`You`, you)}
          chosen={value === "mine"}
          onChoose={() => choose("mine")}
        >
          <PersonFace name={you.name} busy={you.now.length > 0} online={false} />
        </Face>
      )}
      {others.slice(0, SHOWN_PEOPLE).map((person) => (
        <Face
          key={person.name}
          name={person.name}
          hint={hintOf(person.name, person)}
          chosen={person.name === chosen}
          onChoose={() => choose(personOwner(person.name))}
        >
          <PersonFace name={person.name} busy={person.now.length > 0} online={person.online} />
        </Face>
      ))}
      {chosen !== null && !others.some((person) => person.name === chosen) ? (
        <Face name={chosen} chosen onChoose={() => choose(value)}>
          <PersonFace name={chosen} busy={false} online={false} />
        </Face>
      ) : null}
      {hasSchedules || value === "scheduled" ? (
        <Face
          name={gt({ context: "filter: threads that scheduled tasks run" })`Schedules`}
          chosen={value === "scheduled"}
          onChoose={() => choose("scheduled")}
        >
          <IconFace>
            <CalendarClockIcon />
          </IconFace>
        </Face>
      ) : null}
      {others.length > SHOWN_PEOPLE ? (
        <Link
          to="/team"
          aria-label={gt`${{ count: others.length - SHOWN_PEOPLE }} more people`}
          className="flex h-7 shrink-0 items-center rounded-full px-1.5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {`+${others.length - SHOWN_PEOPLE}`}
        </Link>
      ) : null}
    </div>
  );
}

function Face(props: {
  readonly name: string;
  readonly hint?: string;
  readonly chosen: boolean;
  readonly onChoose: () => void;
  readonly children: ReactNode;
}) {
  const { chosen, name, hint = name } = props;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={hint}
            aria-pressed={chosen}
            onClick={props.onChoose}
            className={cn(
              "flex h-7 cursor-pointer items-center gap-1.5 rounded-full p-0.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              chosen
                ? "min-w-0 bg-primary/12 pe-2.5 text-foreground"
                : "shrink-0 text-muted-foreground opacity-75 hover:opacity-100",
            )}
          />
        }
      >
        {props.children}
        {chosen ? <span className="truncate">{name}</span> : null}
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

/** A dot marks who is online; it pulses in the accent colour while agents work for them. */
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
            props.busy ? "bg-primary motion-safe:animate-pulse" : "bg-success",
          )}
        />
      ) : null}
    </span>
  );
}
