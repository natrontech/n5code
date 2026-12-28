// oxlint-disable effecttsgo/node-builtin-import -- Vite's build plugin runs before an Effect runtime exists.

import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";

import type { Plugin } from "vite-plus";

/**
 * Natron: the app is called N5, but upstream's texts say T3 Code. This plugin swaps the name while
 * building, so an update brings no conflicts. Kept: upstream's phone app, services, team, website
 * and star prompt, installed helpers, old profiles, and texts the app finds its `t3` command,
 * installed service or translations by (a translation's `context` is part of its key).
 */
const OUR_NAME =
  /(?<!Written by |Enjoying |helps |Description[=>]|names (?:a )?)\b(?:([Aa])(\s+))?T3(?<!\bcontext(?:=|: )"[^"\n]*)(?='s browser\b|\s+(?:Code(?!\]\(|\s+(?:\(|·|SnapShots|GNOME|app for iPhone|on your phone|phone\s+app)|\w)|Server\b|(?!(?:account|relay|team|feedback)\b)[a-z]))/g;

/**
 * On a server a bare "T3 Code" stays too: other programs get it as our name. OpenAI picks Codex's
 * models by it, and git stores it as the author of checkpoints.
 */
const OUR_NAME_IN_SENTENCES = new RegExp(
  `${/(?!(?<=["'`])T3 Code["'`])/.source}${OUR_NAME.source}`,
  "g",
);

/** Upstream's installer and download page would replace N5 with T3 Code. */
const OUR_PAGES = [
  [
    "https://t3.codes/install.",
    "https://raw.githubusercontent.com/natrontech/n5code/main/scripts/install.",
  ],
  [
    "https://t3.codes/download?channel=nightly",
    "https://github.com/natrontech/n5code/releases/latest",
  ],
  ["https://t3.codes/download", "https://github.com/natrontech/n5code/releases/latest"],
  ["[T3 Code](https://t3.codes)", "[N5 Code](https://github.com/natrontech/n5code)"],
  // npm's `t3` is upstream's program; ours is installed as `t3`, which sudo does not find itself.
  ['"npx t3 triage"', '"t3 triage"'],
  ["sudo npx t3 browser setup", "sudo $(command -v t3) browser setup"],
] as const;

const rename = (text: string, name: RegExp): string =>
  OUR_PAGES.reduce((renamed, [theirs, ours]) => renamed.replaceAll(theirs, ours), text).replace(
    name,
    (_, article?: string, space?: string) =>
      article === undefined ? "N5" : `${article}n${space}N5`,
  );

export const n5Name = (text: string): string => rename(text, OUR_NAME);

export const n5ServerName = (text: string): string => rename(text, OUR_NAME_IN_SENTENCES);

type Json =
  | string
  | number
  | boolean
  | null
  | ReadonlyArray<Json>
  | { readonly [key: string]: Json };

const mapStrings = (value: Json, change: (text: string) => string): Json => {
  if (typeof value === "string") return change(value);
  if (Array.isArray(value)) return value.map((entry: Json) => mapStrings(entry, change));
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, mapStrings(entry, change)]),
  );
};

/** For texts that go into a package instead of a build. */
export const n5Texts = (value: Json): Json => mapStrings(value, n5Name);

const sortKeys = (value: Json): Json => {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .toSorted(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, entry]) => [key, sortKeys(entry)]),
  );
};

/** What GT hashes of a `<T>` element: its texts and variables, without tags and props. */
const jsxShape = (value: Json): Json => {
  if (Array.isArray(value)) return value.map(jsxShape);
  if (value === null || typeof value !== "object") return value;
  const node = Object.entries(value);
  if ("v" in value) return Object.fromEntries(node.filter(([key]) => key === "k" || key === "v"));
  return Object.fromEntries(
    node
      .filter(([key, child]) => key === "c" && child)
      .map(([key, child]) => [key, jsxShape(child)]),
  );
};

/** GT's catalog key for a source text without a context. */
const catalogKey = (source: Json, dataFormat: "MESSAGE_TREE" | "JSX"): string =>
  NodeCrypto.createHash("sha256")
    .update(
      JSON.stringify(
        sortKeys({ dataFormat, source: dataFormat === "JSX" ? jsxShape(source) : source }),
      ),
    )
    .digest("hex")
    .slice(0, 16);

type Catalog = { readonly [key: string]: Json };

/** Adds each translation again under the key its renamed English text gets. */
export function n5Catalog(english: Catalog, translated: Catalog): Catalog {
  const renamed: Record<string, Json> = { ...translated };
  for (const [key, source] of Object.entries(english)) {
    const translation = translated[key];
    const ours = mapStrings(source, n5Name);
    if (translation === undefined || JSON.stringify(ours) === JSON.stringify(source)) continue;
    const format = (["MESSAGE_TREE", "JSX"] as const).find((it) => catalogKey(source, it) === key);
    if (format === undefined) continue;
    // Other languages move the words around, so all of a text goes, or only the full name.
    const all = !/\bT3\b/.test(JSON.stringify(ours));
    renamed[catalogKey(ours, format)] = mapStrings(translation, (text) =>
      text.replace(all ? /\bT3\b/g : /\bT3(?=[ -]Code\b)/g, "N5"),
    );
  }
  return renamed;
}

const CATALOG = /[\\/]i18n[\\/]translations[\\/][^\\/]+\.json$/;

export function n5NamePlugin(renameCode = n5Name) {
  return {
    name: "n5:name",
    enforce: "pre",
    transform: {
      filter: { id: { include: [/\.tsx?(?:\?|$)/, CATALOG], exclude: /[\\/]node_modules[\\/]/ } },
      async handler(code, id) {
        if (!CATALOG.test(id)) {
          const renamed = renameCode(code);
          // ponytail: no source map, columns after "an N5" are off by one.
          return renamed === code ? null : { code: renamed, map: null };
        }
        const english = await NodeFSP.readFile(
          NodePath.join(NodePath.dirname(id), "en.json"),
          "utf8",
        );
        const catalog = n5Catalog(JSON.parse(english) as Catalog, JSON.parse(code) as Catalog);
        return { code: JSON.stringify(catalog), map: null };
      },
    },
  } satisfies Plugin;
}
