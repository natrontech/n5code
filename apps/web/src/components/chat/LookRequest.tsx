import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ThreadLookRequest } from "@t3tools/contracts/orchestrationV2";
import { isPersonName } from "@t3tools/shared/scheduleOrigin";
import { T, useGT } from "gt-react";
import { EyeIcon } from "lucide-react";
import { useState } from "react";

import { useQuietThreadShell } from "~/state/entities";
import { hasColleagueAtom, useColleagues, useOwnName } from "~/state/n5";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { DialogWindow } from "../DialogWindow";
import { PersonMark } from "../team/PersonMark";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Radio, RadioGroup } from "../ui/radio-group";
import { ScrollArea } from "../ui/scroll-area";
import { Textarea } from "../ui/textarea";
import { toastManager } from "../ui/toast";
import { askDialog, openAskDialog } from "./askDialogState";
import type { ComposerBannerStackItem } from "./ComposerBannerStack";
import { askedTitle } from "./lookRequestText";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { THREAD_DETAILS_PANEL_ICON_CLASS } from "./threadDetailsPanelStyles";

// Natron: a colleague can be asked to look at a thread. It stays its owner's, so its agent keeps
// their connectors. One request at a time; an answer is a request back.

interface ThreadProps {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
}

/** Sends a request, or ends it with null. Tells whether it worked. */
function useSetLookRequest({ environmentId, threadId }: ThreadProps) {
  const gt = useGT();
  const [pending, setPending] = useState(false);
  const updateThread = useOrchestrationCommand(threadEnvironment.updateMetadata, {
    reportFailure: false,
  });
  const set = async (lookRequest: ThreadLookRequest | null) => {
    setPending(true);
    const result = await updateThread({ environmentId, input: { threadId, lookRequest } });
    setPending(false);
    if (result._tag !== "Failure") return true;
    if (isAtomCommandInterrupted(result)) return false;
    const error = squashAtomCommandFailure(result);
    toastManager.add({
      type: "error",
      title: gt`Could not save the request`,
      description: error instanceof Error ? error.message : gt`An error occurred.`,
    });
    return false;
  };
  return { set, pending };
}

/** Picks a colleague and says what to look at. */
function AskDialog(
  props: ThreadProps & {
    readonly to?: string;
    readonly question?: string | undefined;
    readonly onClose: () => void;
  },
) {
  const gt = useGT();
  const { onClose, question, to } = props;
  const { set, pending } = useSetLookRequest(props);
  const colleagues = useColleagues(props.environmentId);
  const threadRef = scopeThreadRef(props.environmentId, props.threadId);
  const title = useQuietThreadShell(threadRef)?.title ?? "";
  const [picked, setPicked] = useState(to ?? null);
  const [note, setNote] = useState("");
  const chosen = picked ?? (colleagues.length === 1 ? colleagues[0] : undefined);
  const send = async () => {
    if (chosen === undefined || pending) return;
    const text = note.trim();
    const sent = await set({ to: chosen, by: "", ...(text === "" ? {} : { note: text }) });
    if (!sent) return;
    onClose();
    toastManager.add({ type: "success", title: gt`${{ name: chosen }} has it in the inbox now` });
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {to === undefined ? gt`Ask a colleague to look` : gt`Answer ${{ name: to }}`}
          </DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {gt`They find "${{ title }}" in their inbox. Its agent does not see your message.`}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div className="flex flex-col gap-4">
            {question === undefined ? null : (
              <ScrollArea scrollFade chainVerticalScroll radius="none" className="h-auto max-h-32">
                <blockquote className="border-s-2 px-3 text-sm whitespace-pre-wrap wrap-anywhere">
                  {question}
                </blockquote>
              </ScrollArea>
            )}
            {to !== undefined ? null : (
              <ScrollArea
                scrollFade
                chainVerticalScroll
                className="h-auto max-h-[30dvh] sm:max-h-[min(23.5rem,45dvh)]"
              >
                <RadioGroup
                  aria-label={gt`Colleague to ask`}
                  value={chosen ?? ""}
                  onValueChange={(value) => setPicked(String(value))}
                >
                  <div className="flex flex-col">
                    {colleagues.map((name) => (
                      <label
                        key={name}
                        className="flex min-h-11 shrink-0 items-center gap-2.5 py-1 text-sm sm:min-h-9"
                      >
                        <Radio value={name} />
                        <PersonMark label={name} />
                        <span className="line-clamp-2 min-w-0 wrap-anywhere">{name}</span>
                      </label>
                    ))}
                  </div>
                </RadioGroup>
              </ScrollArea>
            )}
            <Textarea
              aria-label={gt`Message`}
              placeholder={to === undefined ? gt`What should they look at?` : gt`Your answer`}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose}>
            <T>Cancel</T>
          </Button>
          <Button
            size="sm"
            disabled={chosen === undefined || pending || (to !== undefined && note.trim() === "")}
            onClick={() => void send()}
          >
            {to === undefined ? gt({ context: "ask a colleague" })`Ask` : gt`Send`}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

/** The dialog, opened from a thread's menus and from its details. */
export function AskDialogHost() {
  const request = useAtomValue(askDialog.atom);
  if (request === null) return null;
  const close = () => askDialog.close(request);
  return (
    <DialogWindow key={request.id} onWindowClosed={close}>
      <AskDialog {...request.threadRef} onClose={close} />
    </DialogWindow>
  );
}

/** Opens the dialog. Not there while this person has no colleague on the box. */
export function AskToLook({ environmentId, threadId }: ThreadProps) {
  const gt = useGT();
  if (!useAtomValue(hasColleagueAtom(environmentId))) return null;
  return (
    <ThreadDetailsControl onClick={() => openAskDialog(scopeThreadRef(environmentId, threadId))}>
      <EyeIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
      <span className="truncate">{gt`Ask a colleague to look`}</span>
    </ThreadDetailsControl>
  );
}

/** The open request, for everyone but the person who was asked: they have the banner. */
export function LookRequestRow(
  props: ThreadProps & { readonly request: ThreadLookRequest; readonly className: string },
) {
  const gt = useGT();
  const { to } = props.request;
  const own = useOwnName(props.environmentId);
  const { set, pending } = useSetLookRequest(props);
  if (own === to) return null;
  return (
    <div className={props.className}>
      <PersonMark label={to} small />
      <span className="line-clamp-3 min-w-0 flex-1 wrap-anywhere">{gt`Asked ${{ name: to }}`}</span>
      <ThreadDetailsControl
        part="meta"
        tone="primary"
        disabled={pending}
        onClick={() => void set(null)}
      >
        {gt`Withdraw`}
      </ThreadDetailsControl>
    </div>
  );
}

function BannerActions(
  props: ThreadProps & { readonly by: string; readonly question: string | undefined },
) {
  const gt = useGT();
  const [answering, setAnswering] = useState(false);
  const { set, pending } = useSetLookRequest(props);
  return (
    <>
      {isPersonName(props.by) ? (
        <Button size="xs" variant="outline" onClick={() => setAnswering(true)}>
          {gt`Answer`}
        </Button>
      ) : null}
      <Button size="xs" variant="outline" disabled={pending} onClick={() => void set(null)}>
        {gt`Done`}
      </Button>
      {answering ? (
        <AskDialog {...props} to={props.by} onClose={() => setAnswering(false)} />
      ) : null}
    </>
  );
}

/** Above the prompt, for the person who was asked. */
export function useLookRequestBanner(
  environmentId: EnvironmentId,
  thread: EnvironmentThreadShell | null,
): ComposerBannerStackItem | null {
  const gt = useGT();
  const own = useOwnName(environmentId);
  const request = thread?.lookRequest;
  if (!thread || !request || request.to !== own) return null;
  return {
    id: "look-request",
    variant: "info",
    icon: <PersonMark label={request.by} small />,
    title: askedTitle(gt, request),
    children:
      request.note === undefined ? null : (
        <p className="max-h-32 overflow-y-auto ps-(--composer-banner-icon-column) pe-2 pb-1.5 text-sm whitespace-pre-wrap wrap-anywhere">
          {request.note}
        </p>
      ),
    actions: (
      <BannerActions
        environmentId={environmentId}
        threadId={thread.id}
        by={request.by}
        question={request.note}
      />
    ),
  };
}
