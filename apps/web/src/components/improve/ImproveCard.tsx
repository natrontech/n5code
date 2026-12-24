import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { useNavigate, useRouter } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";
import {
  CrosshairIcon,
  ImagePlusIcon,
  SquareDashedMousePointerIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import { type ClipboardEvent, type DragEvent, type ReactNode, useRef, useState } from "react";

import { APP_VERSION } from "~/branding";
import { Button } from "~/components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import { Spinner } from "~/components/ui/spinner";
import { Textarea } from "~/components/ui/textarea";
import { toastManager } from "~/components/ui/toast";
import { isElectron } from "~/env";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { useEnvironment } from "~/state/environments";
import { shortVersion } from "./improvements";
import { forgetErrors, recentErrors } from "./recentErrors";
import { addPictures, clearReport, removePicture, useReport } from "./report";
import { improvePrompt, reportDetails } from "./reportDetails";
import {
  isTooLarge,
  useIdeaCommands,
  useMayKeepIdeas,
  useStartImprovement,
} from "./useStartImprovement";

type Action = "later" | "plan" | "fix";

/** Natron: says what is wrong or missing in N5, and starts an agent on it or keeps it as an idea. */
export function ImproveCard({ project }: { readonly project: EnvironmentProject }) {
  const gt = useGT();
  const navigate = useNavigate();
  const router = useRouter();
  const start = useStartImprovement();
  const { keep } = useIdeaCommands(project);
  const mayKeep = useMayKeepIdeas(project);
  const box = useEnvironment(project.environmentId);
  // Kept, so a look at the page it is about doesn't lose what was typed.
  const [text, setText] = useLocalStorage("n5:improve-text", "", Schema.String);
  const { pictures, spots } = useReport();
  // As of now: a new error while somebody writes belongs to the next report.
  const [errors, setErrors] = useState(recentErrors);
  const [busy, setBusy] = useState<Action | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const empty = text.trim() === "";

  const addFiles = (files: Iterable<File>) => {
    const images = [...files].filter((file) => file.type.startsWith("image/"));
    if (images.some(isTooLarge)) {
      toastManager.add({ type: "error", title: gt`A picture can have up to 10 MB` });
    }
    addPictures(images.filter((file) => !isTooLarge(file)));
    return images.length > 0;
  };
  const leaveErrorsOut = () => {
    forgetErrors();
    setErrors([]);
  };
  const point = () => {
    useReport.setState({ pointing: "go" });
    // Most reports are about the page somebody just came from.
    if (router.history.canGoBack()) router.history.back();
  };
  const promptOf = () => {
    const version = shortVersion(box?.serverConfig?.environment.serverVersion ?? "");
    const seen = [
      `${shortVersion(APP_VERSION)} (${isElectron ? "desktop app" : "browser"}, ${navigator.platform})`,
      `on a box that runs ${version}`,
      `window ${window.innerWidth}×${window.innerHeight}`,
      document.documentElement.classList.contains("dark") ? "dark" : "light",
    ];
    return improvePrompt(text.trim(), reportDetails(`${seen.join(", ")}.`, spots, errors));
  };
  const submit = async (action: Action) => {
    if (busy !== null || empty) return;
    setBusy(action);
    const prompt = promptOf();
    const images = pictures.map(({ file }) => file);
    const plan = action === "plan";
    const thread = action === "later" ? null : await start({ project, prompt, images, plan });
    const done = action === "later" ? await keep(prompt) : thread !== null;
    setBusy(null);
    if (!done) return;
    if (action === "later" && images.length > 0) {
      toastManager.add({
        type: "info",
        title: gt`Kept without the picture`,
        description: gt`An idea holds words and the places you pointed at.`,
      });
    }
    setText("");
    clearReport();
    leaveErrorsOut();
    // A plan needs answers. A fix shows up in the list below and needs nobody yet.
    if (plan && thread !== null) {
      void navigate({ to: "/$environmentId/$threadId", params: thread });
    }
  };

  return (
    <div
      className="n5-card flex flex-col gap-2 rounded-xl border border-border/60 bg-card p-1 text-base shadow-xs/5 sm:text-sm transition-colors focus-within:border-foreground/25"
      onDragOver={(event: DragEvent) => event.preventDefault()}
      onDrop={(event: DragEvent) => {
        event.preventDefault();
        addFiles(event.dataTransfer.files);
      }}
    >
      <Textarea
        unstyled
        aria-label={gt`What should be better in N5?`}
        placeholder={gt`What is broken, hard to use or missing?`}
        value={text}
        rows={3}
        onChange={(event) => setText(event.target.value)}
        onPaste={(event: ClipboardEvent) => {
          if (addFiles(event.clipboardData.files)) event.preventDefault();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
          event.preventDefault();
          void submit("fix");
        }}
        size="sm"
        className="block w-full [&_textarea]:resize-none"
      />
      {pictures.length + spots.length + errors.length === 0 ? null : (
        <ul className="flex flex-wrap items-end gap-2 px-2 pt-1">
          {pictures.map((picture) => (
            <li key={picture.url} className="relative">
              <img
                src={picture.url}
                alt={picture.file.name}
                className="h-16 max-w-32 rounded-lg border border-border/60 object-cover"
              />
              <Button
                size="icon-xs"
                variant="secondary"
                aria-label={gt`Remove ${{ name: picture.file.name }}`}
                onClick={() => removePicture(picture)}
                className="absolute -end-1.5 -top-1.5"
              >
                <XIcon />
              </Button>
            </li>
          ))}
          {spots.map((spot) => (
            <Attached
              key={spot.id}
              icon={<CrosshairIcon />}
              label={spot.label}
              details={spot.details}
              onRemove={() =>
                useReport.setState({ spots: spots.filter((other) => other !== spot) })
              }
            />
          ))}
          {errors.length === 0 ? null : (
            <Attached
              icon={<TriangleAlertIcon />}
              label={gt`Recent errors: ${{ count: errors.length }}`}
              details={errors.map((error) => error.text).join("\n\n")}
              onRemove={leaveErrorsOut}
            />
          )}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2 px-1 pb-1">
        <input
          ref={picker}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(event) => {
            addFiles(event.target.files ?? []);
            event.target.value = "";
          }}
        />
        <div className="-ms-1 flex">
          <Button size="sm" variant="ghost" onClick={point}>
            <SquareDashedMousePointerIcon />
            <span className="max-sm:sr-only">
              <T>Point at it</T>
            </span>
          </Button>
          <Button size="sm" variant="ghost" onClick={() => picker.current?.click()}>
            <ImagePlusIcon />
            <span className="max-sm:sr-only">
              <T>Add picture</T>
            </span>
          </Button>
        </div>
        <div className="ms-auto flex gap-2">
          {mayKeep ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={empty || busy !== null}
              onClick={() => void submit("later")}
            >
              {busy === "later" ? <Spinner /> : null}
              <T>Later</T>
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            disabled={empty || busy !== null}
            onClick={() => void submit("plan")}
          >
            {busy === "plan" ? <Spinner /> : null}
            <T>Plan first</T>
          </Button>
          <Button size="sm" disabled={empty || busy !== null} onClick={() => void submit("fix")}>
            {busy === "fix" ? <Spinner /> : null}
            <T>Fix it now</T>
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Something the agent gets with the text. A click shows exactly what. */
function Attached(props: {
  readonly icon: ReactNode;
  readonly label: ReactNode;
  readonly details: string;
  readonly onRemove: () => void;
}) {
  const gt = useGT();
  return (
    <li className="flex h-7 max-w-full items-center rounded-md border border-border/60 bg-background">
      <Popover>
        <PopoverTrigger
          render={
            <Button size="xs" variant="ghost" className="min-w-0 max-w-64 shrink justify-start" />
          }
        >
          {props.icon}
          <span className="truncate">{props.label}</span>
        </PopoverTrigger>
        <PopoverPopup width="lg" align="start">
          <pre className="max-h-64 overflow-y-auto font-mono text-xs/5 whitespace-pre-wrap wrap-anywhere">
            {props.details}
          </pre>
        </PopoverPopup>
      </Popover>
      <Button
        size="icon-xs"
        variant="ghost"
        aria-label={gt`Leave this out`}
        onClick={props.onRemove}
      >
        <XIcon />
      </Button>
    </li>
  );
}
