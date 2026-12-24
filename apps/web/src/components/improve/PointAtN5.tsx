import { useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Button } from "~/components/ui/button";
import { addPictures, useReport } from "./report";
import { startRecentErrors } from "./recentErrors";
import { describeSpot, elementAround, elementAt, labelOf } from "./spot";

startRecentErrors();

/** Everything the app could react to while somebody points at it. Scrolling still works. */
const MUTED = [
  "pointerdown",
  "pointermove",
  "pointerup",
  "pointerover",
  "pointerout",
  "pointerenter",
  "pointerleave",
  "mousedown",
  "mousemove",
  "mouseup",
  "mouseover",
  "mouseout",
  "mouseenter",
  "mouseleave",
  "click",
  "dblclick",
  "contextmenu",
  "keydown",
] as const;
const DRAG_PX = 6;

const between = (from: { x: number; y: number }, to: { x: number; y: number }) =>
  new DOMRect(
    Math.min(from.x, to.x),
    Math.min(from.y, to.y),
    Math.abs(from.x - to.x),
    Math.abs(from.y - to.y),
  );

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** The button of the bar an event is for. By place, since a dialog makes the bar inert. */
function barButton(bar: RefObject<HTMLDivElement | null>, event: Event): string | null {
  const buttons = [...(bar.current?.querySelectorAll<HTMLElement>("[data-point]") ?? [])];
  const hit = buttons.find((button) => {
    if (event.target instanceof Node && button.contains(event.target)) return true;
    if (!(event instanceof MouseEvent)) return false;
    const { left, right, top, bottom } = button.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    return x >= left && x <= right && y >= top && y <= bottom;
  });
  return hit?.dataset.point ?? null;
}

/** Natron: lets a person point at an element or an area of N5 itself, for a report. */
export function PointAtN5() {
  const pointing = useReport((report) => report.pointing);
  return pointing === "off" ? null : createPortal(<Pointer />, document.body);
}

function Pointer() {
  const gt = useGT();
  const navigate = useNavigate();
  const picking = useReport((report) => report.pointing === "pick");
  const [mark, setMark] = useState<{ box: DOMRect; label: string } | null>(null);
  const [taking, setTaking] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; y: number } | null>(null);

  const finish = async (element: Element, area: DOMRect | null) => {
    const spot = describeSpot(element, area);
    setMark({ box: area ?? element.getBoundingClientRect(), label: spot.label });
    setTaking(true);
    if (window.desktopBridge?.captureWindow) {
      // Two frames, so the picture has the outline and no longer the bar.
      await nextFrame();
      await nextFrame();
      const jpeg = await window.desktopBridge.captureWindow().catch(() => null);
      if (jpeg !== null) {
        const file = new File([Uint8Array.from(jpeg)], "n5.jpg", { type: "image/jpeg" });
        addPictures([file]);
      }
    }
    useReport.setState(({ spots }) => ({ spots: [...spots, spot], pointing: "off" }));
    void navigate({ to: "/improve" });
  };

  const onEvent = useEffectEvent((event: Event) => {
    const action = barButton(bar, event);
    if (!picking && action === null) return;
    const key = event instanceof KeyboardEvent ? event.key : null;
    // The bar's buttons work with the keyboard as everywhere.
    if (key !== null && key !== "Escape") return;
    event.stopImmediatePropagation();
    if (event.cancelable) event.preventDefault();
    if (taking) return;
    if (key === "Escape") return useReport.setState({ pointing: "off" });
    if (action !== null) {
      setMark(null);
      from.current = null;
      if (event.type === "click") {
        useReport.setState({ pointing: action as "off" | "go" | "pick" });
      }
      return;
    }
    if (!(event instanceof MouseEvent)) return;
    const at = { x: event.clientX, y: event.clientY };
    const area = from.current === null ? null : between(from.current, at);
    const drawn = area !== null && Math.max(area.width, area.height) > DRAG_PX ? area : null;
    if (event.type === "pointerdown") from.current = at;
    if (event.type === "pointermove") {
      if (drawn !== null) return setMark({ box: drawn, label: "" });
      const element = elementAt(at.x, at.y);
      if (element === null) return setMark(null);
      setMark({ box: element.getBoundingClientRect(), label: labelOf(element) });
    }
    if (event.type === "click" && from.current !== null) {
      from.current = null;
      const element = drawn === null ? elementAt(at.x, at.y) : elementAround(drawn);
      if (element !== null) void finish(element, drawn);
    }
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- On the window and before everyone else, so an open menu or dialog does not notice and stays.
  useEffect(() => {
    const listener = (event: Event) => onEvent(event);
    for (const type of MUTED) window.addEventListener(type, listener, { capture: true });
    return () => {
      for (const type of MUTED) window.removeEventListener(type, listener, { capture: true });
    };
  }, []);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The crosshair is for the whole page, and the title bar must not move the window meanwhile.
  useEffect(() => {
    if (!picking) return;
    document.documentElement.dataset.n5Pointing = "";
    return () => {
      delete document.documentElement.dataset.n5Pointing;
    };
  }, [picking]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[200]">
      {picking && mark !== null ? (
        <div
          className="absolute rounded-sm outline-2 outline-offset-1 outline-warning"
          style={{
            left: mark.box.x,
            top: mark.box.y,
            width: mark.box.width,
            height: mark.box.height,
          }}
        >
          {mark.label === "" || taking ? null : (
            <span
              className={`absolute start-0 max-w-72 truncate rounded-sm bg-foreground px-1.5 text-xs/5 text-background ${mark.box.y < 28 ? "top-full mt-1.5" : "bottom-full mb-1.5"}`}
            >
              {mark.label}
            </span>
          )}
        </div>
      ) : null}
      {taking ? null : (
        <div className="absolute inset-x-0 bottom-6 flex justify-center px-4">
          <div
            ref={bar}
            role="toolbar"
            aria-label={gt`Point at a place in N5`}
            className="dialog-glass pointer-events-auto flex max-w-full items-center gap-2 rounded-xl border border-border py-1.5 ps-4 pe-1.5 text-sm shadow-lg [-webkit-app-region:no-drag]"
          >
            <span className="me-2 min-w-0 text-pretty">
              {picking
                ? gt`Click an element, or drag over an area`
                : gt`Go to the place you mean, then point at it`}
            </span>
            {picking ? (
              <Button size="sm" variant="ghost" data-point="go">
                <T>Not here</T>
              </Button>
            ) : (
              <Button size="sm" data-point="pick">
                <T>Point at it</T>
              </Button>
            )}
            <Button size="sm" variant="ghost" data-point="off">
              <T>Cancel</T>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
