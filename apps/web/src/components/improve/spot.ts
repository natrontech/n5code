import { randomUUID } from "~/lib/utils";
import type { Spot } from "./report";

const MAX_TEXT = 60;
const MAX_STEPS = 8;
const MAX_TEXTS = 10;

/** What to call an element: the text people see on it, else what it is. */
export function labelOf(element: Element) {
  const shown = element instanceof HTMLElement ? element.innerText.trim().split("\n")[0] : "";
  const name = (element.getAttribute("aria-label") || shown || "").trim().replace(/\s+/g, " ");
  if (name.length > MAX_TEXT) return `${name.slice(0, MAX_TEXT - 1)}…`;
  return name || element.getAttribute("data-slot") || element.tagName.toLowerCase();
}

/** One element as a selector people can search the source for. */
function step(element: Element) {
  const attribute = (name: string) => {
    const value = element.getAttribute(name);
    return value === null ? "" : `[${name}="${value}"]`;
  };
  const id = /^[a-z][\w-]*$/i.test(element.id) ? `#${element.id}` : "";
  return `${element.tagName.toLowerCase()}${id}${attribute("data-slot")}${attribute("role")}`;
}

/** The element at a point as people mean it: a drawing's shape is the icon. */
export function elementAt(x: number, y: number): Element | null {
  const element = document.elementFromPoint(x, y);
  return element?.closest("svg") ?? element;
}

/** The smallest element that holds a whole area. */
export function elementAround(area: DOMRect): Element | null {
  let around = elementAt(area.x + area.width / 2, area.y + area.height / 2);
  while (around !== null) {
    const box = around.getBoundingClientRect();
    if (holds(box, area)) return around;
    around = around.parentElement;
  }
  return document.body;
}

const holds = (area: DOMRect, box: DOMRect) =>
  box.width > 0 &&
  box.left >= area.left &&
  box.top >= area.top &&
  box.right <= area.right &&
  box.bottom <= area.bottom;

/** The first texts that are wholly in an area. */
function textsIn(area: DOMRect, around: Element) {
  const labels = [...around.querySelectorAll("*")]
    .filter((element) => element.childElementCount === 0 && element.textContent?.trim())
    .filter((element) => holds(area, element.getBoundingClientRect()))
    .map((element) => `"${labelOf(element)}"`);
  return [...new Set(labels)].slice(0, MAX_TEXTS).join(", ");
}

const sizeOf = ({ x, y, width, height }: DOMRect) =>
  `${Math.round(width)}×${Math.round(height)} at ${Math.round(x)},${Math.round(y)}`;

export function describeSpot(element: Element, area: DOMRect | null): Spot {
  const way: string[] = [];
  for (let at: Element | null = element; at !== null && at !== document.body; at = at.parentElement)
    way.unshift(step(at));
  const box = element.getBoundingClientRect();
  const label = labelOf(element);
  const lines = [
    `${area === null ? "" : `area ${sizeOf(area)} in `}"${label}" on ${window.location.pathname}, ${sizeOf(box)}`,
    ...(area === null ? [] : [`in the area: ${textsIn(area, element)}`]),
    `way: ${way.slice(-MAX_STEPS).join(" > ")}`,
    `classes: ${element.getAttribute("class") ?? ""}`,
  ];
  return { id: randomUUID(), label, details: lines.join("\n") };
}
