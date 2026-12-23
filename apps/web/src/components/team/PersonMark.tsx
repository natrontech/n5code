import { isPersonName } from "@t3tools/shared/scheduleOrigin";
import { MonitorSmartphoneIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { useMarkStyle } from "~/state/n5";
import { colorOfName, MARK_ICONS } from "./markStyle";
import { initialsOf } from "./teamPeople";

/**
 * A person as a circle: the colour and the initials or icon they chose, else what their name gives.
 * A device without a name, such as "Chrome on macOS", is no person: it gets a grey device.
 * `small` is for a line of text: two letters don't fit there, so it shows the first.
 */
export function PersonMark(props: {
  readonly label: string;
  readonly small?: boolean;
  readonly className?: string;
}) {
  const name = isPersonName(props.label) ? props.label.trim() : "";
  const mark = useMarkStyle(name);
  const Icon =
    name === "" ? MonitorSmartphoneIcon : MARK_ICONS.find(({ icon }) => icon === mark?.icon)?.Icon;
  const initials = mark?.initials || initialsOf(name);
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full text-3xs font-medium",
        props.small ? "size-4" : "size-6",
        name === "" ? "bg-muted text-muted-foreground" : "text-black/85",
        props.className,
      )}
      style={name === "" ? undefined : { backgroundColor: mark?.color || colorOfName(name) }}
    >
      {Icon ? (
        <Icon className={props.small ? "size-2.5" : "size-3.5"} />
      ) : props.small ? (
        initials.match(/./u)?.[0]
      ) : (
        initials
      )}
    </span>
  );
}
