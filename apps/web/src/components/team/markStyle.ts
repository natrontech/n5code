import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { MarkStyle } from "@t3tools/contracts/settings";
import { msg } from "gt-react";
import {
  AnchorIcon,
  BikeIcon,
  BirdIcon,
  BotIcon,
  CatIcon,
  CoffeeIcon,
  DogIcon,
  FishIcon,
  FlameIcon,
  GhostIcon,
  LeafIcon,
  MountainIcon,
  MusicIcon,
  RocketIcon,
  SnowflakeIcon,
  StarIcon,
  SunIcon,
  ZapIcon,
} from "lucide-react";

// Natron: what a person can choose for their mark, and which choice counts across boxes.

/** All light, so the dark letters and icons on them stay readable. The first six are Natron's. */
export const MARK_COLORS = [
  { color: "#a5d3f7", name: msg("Blue") },
  { color: "#c4b5fd", name: msg("Violet") },
  { color: "#a7d9c1", name: msg("Mint") },
  { color: "#fdba9b", name: msg("Peach") },
  { color: "#f5b5c5", name: msg("Pink") },
  { color: "#fcd34d", name: msg("Yellow") },
  { color: "#cde68b", name: msg("Lime") },
  { color: "#86d6d6", name: msg("Teal") },
  { color: "#f89c94", name: msg("Coral") },
  { color: "#e6b0ef", name: msg("Orchid") },
  { color: "#dcc9ab", name: msg("Sand") },
  { color: "#cfd2d9", name: msg("Silver") },
];
const NATRON_COLORS = 6;

export const MARK_ICONS = [
  { icon: "rocket", name: msg("Rocket"), Icon: RocketIcon },
  { icon: "mountain", name: msg("Mountain"), Icon: MountainIcon },
  { icon: "bike", name: msg("Bike"), Icon: BikeIcon },
  { icon: "coffee", name: msg("Coffee"), Icon: CoffeeIcon },
  { icon: "music", name: msg("Music"), Icon: MusicIcon },
  { icon: "anchor", name: msg("Anchor"), Icon: AnchorIcon },
  { icon: "cat", name: msg("Cat"), Icon: CatIcon },
  { icon: "dog", name: msg("Dog"), Icon: DogIcon },
  { icon: "bird", name: msg("Bird"), Icon: BirdIcon },
  { icon: "fish", name: msg("Fish"), Icon: FishIcon },
  { icon: "ghost", name: msg("Ghost"), Icon: GhostIcon },
  { icon: "bot", name: msg("Robot"), Icon: BotIcon },
  { icon: "sun", name: msg("Sun"), Icon: SunIcon },
  { icon: "snowflake", name: msg("Snowflake"), Icon: SnowflakeIcon },
  { icon: "leaf", name: msg("Leaf"), Icon: LeafIcon },
  { icon: "flame", name: msg("Flame"), Icon: FlameIcon },
  { icon: "star", name: msg("Star"), Icon: StarIcon },
  { icon: "zap", name: msg("Lightning"), Icon: ZapIcon },
];

export const PLAIN_MARK: MarkStyle = { color: "", initials: "", icon: "", at: 0 };

/** The colour a name gets until its owner chooses one, the same everywhere. */
export function colorOfName(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 9973;
  return MARK_COLORS[hash % NATRON_COLORS]?.color ?? "";
}

/** Two letters or digits at most: more doesn't fit the circle. */
export const cleanInitials = (text: string) =>
  (text.match(/[\p{L}\p{N}]/gu) ?? []).slice(0, 2).join("").toUpperCase();

/** Everyone's newest choice, from what each box knows. */
export function newestMarks(
  boxes: Iterable<Readonly<Record<string, MarkStyle>>>,
): ReadonlyMap<string, MarkStyle> {
  const newest = new Map<string, MarkStyle>();
  for (const marks of boxes) {
    for (const [name, mark] of Object.entries(marks)) {
      if (mark.at > (newest.get(name)?.at ?? -1)) newest.set(name, mark);
    }
  }
  return newest;
}

export interface MissingMark {
  readonly environmentId: EnvironmentId;
  readonly name: string;
  readonly mark: MarkStyle;
}

/** Boxes that lack the newest mark of the person signed in there, such as one added later. */
export function missingMarks(
  boxes: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    /** This person's own name there; null without one. */
    readonly name: string | null;
    readonly marks: Readonly<Record<string, MarkStyle>>;
  }>,
): MissingMark[] {
  const newest = newestMarks(boxes.map((box) => box.marks));
  return boxes.flatMap(({ environmentId, name, marks }) => {
    const mark = name === null ? undefined : newest.get(name);
    if (name === null || mark === undefined || mark.at <= (marks[name]?.at ?? -1)) return [];
    return [{ environmentId, name, mark }];
  });
}
