import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { useNavigate } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";
import { ImagePlusIcon, XIcon } from "lucide-react";
import { type ClipboardEvent, type DragEvent, useRef, useState } from "react";

import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { Textarea } from "~/components/ui/textarea";
import { toastManager } from "~/components/ui/toast";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { isTooLarge, useStartImprovement } from "./useStartImprovement";

interface Picture {
  readonly file: File;
  readonly url: string;
}

/** Natron: says what is wrong or missing in N5, and starts an agent on it. */
export function ImproveCard({ project }: { readonly project: EnvironmentProject }) {
  const gt = useGT();
  const navigate = useNavigate();
  const start = useStartImprovement();
  // Kept, so a look at the page it is about doesn't lose what was typed.
  const [text, setText] = useLocalStorage("n5:improve-text", "", Schema.String);
  const [pictures, setPictures] = useState<ReadonlyArray<Picture>>([]);
  const [starting, setStarting] = useState<"fix" | "plan" | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const addFiles = (files: Iterable<File>) => {
    const images = [...files].filter((file) => file.type.startsWith("image/"));
    if (images.some(isTooLarge)) {
      toastManager.add({ type: "error", title: gt`A picture can have up to 10 MB` });
    }
    const added = images
      .filter((file) => !isTooLarge(file))
      .map((file) => ({ file, url: URL.createObjectURL(file) }));
    setPictures((current) => [...current, ...added]);
    return images.length > 0;
  };
  const removePicture = (picture: Picture) => {
    URL.revokeObjectURL(picture.url);
    setPictures((current) => current.filter((other) => other !== picture));
  };
  const submit = async (kind: "fix" | "plan") => {
    if (starting !== null || text.trim() === "") return;
    setStarting(kind);
    const images = pictures.map(({ file }) => file);
    const thread = await start({ project, text: text.trim(), images, plan: kind === "plan" });
    setStarting(null);
    if (thread === null) return;
    setText("");
    for (const { url } of pictures) URL.revokeObjectURL(url);
    setPictures([]);
    // A plan needs answers. A fix shows up in the list below and needs nobody yet.
    if (kind === "plan") void navigate({ to: "/$environmentId/$threadId", params: thread });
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
        placeholder={gt`What is broken, hard to use or missing? Paste a screenshot if it helps.`}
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
      {pictures.length === 0 ? null : (
        <ul className="flex flex-wrap gap-2 px-2 pt-1">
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
        <Button size="sm" variant="ghost" className="-ms-1" onClick={() => picker.current?.click()}>
          <ImagePlusIcon />
          <span className="max-sm:sr-only">
            <T>Add picture</T>
          </span>
        </Button>
        <div className="ms-auto flex gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={text.trim() === "" || starting !== null}
            onClick={() => void submit("plan")}
          >
            {starting === "plan" ? <Spinner /> : null}
            <T>Plan first</T>
          </Button>
          <Button
            size="sm"
            disabled={text.trim() === "" || starting !== null}
            onClick={() => void submit("fix")}
          >
            {starting === "fix" ? <Spinner /> : null}
            <T>Fix it now</T>
          </Button>
        </div>
      </div>
    </div>
  );
}
