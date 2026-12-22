import { isPersonName } from "@t3tools/shared/scheduleOrigin";
import { MonitorSmartphoneIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { usePersonPicture } from "~/state/n5";
import { initialsOf } from "./teamPeople";

const PASTELS = ["#a5d3f7", "#c4b5fd", "#a7d9c1", "#fdba9b", "#f5b5c5", "#fcd34d"];

/** Gives each name one of Natron's pastels, so a person looks the same everywhere. */
function colorsOf(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 9973;
  return { backgroundColor: PASTELS[hash % PASTELS.length], color: "#1b1b20" };
}

/**
 * A person's picture, or their initials in a circle of their colour. A device without a name,
 * such as "Chrome on macOS", is no person: it gets a grey device.
 * `small` is for a line of text: two letters don't fit there, so it shows the first.
 */
export function PersonMark(props: {
  readonly label: string;
  readonly small?: boolean;
  readonly className?: string;
}) {
  const name = isPersonName(props.label) ? props.label.trim() : "";
  const picture = usePersonPicture(name);
  const initials = initialsOf(name);
  const size = props.small ? "size-4" : "size-6";
  if (picture !== undefined) {
    return (
      <img
        src={picture}
        alt=""
        draggable={false}
        className={cn("shrink-0 rounded-full object-cover", size, props.className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full text-3xs font-medium",
        size,
        name === "" && "bg-muted text-muted-foreground",
        props.className,
      )}
      style={name === "" ? undefined : colorsOf(name)}
    >
      {name === "" ? (
        <MonitorSmartphoneIcon className={props.small ? "size-2.5" : "size-3.5"} />
      ) : props.small ? (
        initials.charAt(0)
      ) : (
        initials
      )}
    </span>
  );
}
