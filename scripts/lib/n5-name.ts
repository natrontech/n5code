// oxlint-disable effecttsgo/node-builtin-import -- Vite's build plugin runs before an Effect runtime exists.

import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";

import type { Plugin } from "vite-plus";

/**
 * Natron: the app is called N5, but upstream's texts say T3 Code. This plugin swaps the name while
 * building, so no upstream file differs and an update brings no conflicts.
 *
 * Kept: upstream's phone app, services and star prompt, the names of installed helpers and old
 * profiles, and the marker by which the app knows its own `t3` command.
 */
const OUR_NAME =
  /(?<!Written by |Enjoying |helps )\b(?:([Aa])(\s+))?T3(?=\s+(?:Code(?!\s+(?:\(|·|SnapShots|GNOME|app for iPhone|on your phone|phone\s+app)|\w)|threads?\b|tools?\b))/g;

export const n5Name = (text: string): string =>
  text.replace(OUR_NAME, (_, article?: string, space?: string) =>
    article === undefined ? "N5" : `${article}n${space}N5`,
  );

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

export function n5NamePlugin() {
  return {
    name: "n5:name",
    enforce: "pre",
    transform: {
      filter: { id: { include: [/\.tsx?(?:\?|$)/, CATALOG], exclude: /[\\/]node_modules[\\/]/ } },
      async handler(code, id) {
        if (!CATALOG.test(id)) {
          const renamed = n5Name(code);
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
