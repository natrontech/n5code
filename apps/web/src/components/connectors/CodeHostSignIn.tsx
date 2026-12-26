import { useAtomValue } from "@effect/atom-react";
import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  SourceControlProviderKind,
  type SourceControlSignInPrompt,
} from "@t3tools/contracts/sourceControl";
import { T, useGT, useMessages } from "gt-react";
import { CopyIcon, ExternalLinkIcon, LogInIcon } from "lucide-react";
import { useRef, useState } from "react";

import { ThreadDetailsControl } from "~/components/chat/ThreadDetailsControl";
import { THREAD_DETAILS_PANEL_ICON_CLASS } from "~/components/chat/threadDetailsPanelStyles";
import { sourceControlHostIcon } from "~/components/CommandPaletteAddProject";
import { DeviceCode } from "~/components/settings/SourceControlAppSignInSettings";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { Spinner } from "~/components/ui/spinner";
import { toastManager } from "~/components/ui/toast";
import { useCopyToClipboard } from "~/hooks/useCopyToClipboard";
import { ensureLocalApi } from "~/localApi";
import { formatEnvironmentQueryError } from "~/state/query";
import { sourceControlEnvironment } from "~/state/sourceControl";
import { useAtomCommand } from "~/state/use-atom-command";

type SignIn =
  | { readonly phase: "starting" }
  | { readonly phase: "waiting"; readonly prompt: SourceControlSignInPrompt }
  | { readonly phase: "failed"; readonly message: string };

/** The host if its CLI signs in with a code, which works from any browser; null for any other. */
export const codeHostToSignIn = (kind: string | undefined) =>
  kind === "github" || kind === "gitlab" ? SourceControlProviderKind.make(kind) : null;

/**
 * Natron: signs a machine in to GitHub or GitLab from here. Its own `gh` or `glab` keeps the
 * login, so pull requests, issues and what agents run in a shell all use one account.
 */
export function CodeHostSignInButton(props: {
  readonly environmentId: EnvironmentId;
  readonly kind: SourceControlProviderKind;
  readonly onSignedIn?: () => void;
  /** In a row that already names the host. */
  readonly inRow?: boolean;
  /** As a row of the thread's details. */
  readonly inThreadDetails?: boolean;
}) {
  const { environmentId, kind } = props;
  const gt = useGT();
  const m = useMessages();
  const definition = sourceControlClients.get(kind);
  const label = definition.label;
  const allowed = useAtomValue(sourceControlEnvironment.startSignIn.permissionAtom(environmentId));
  const start = useAtomCommand(sourceControlEnvironment.startSignIn, { reportFailure: false });
  const wait = useAtomCommand(sourceControlEnvironment.waitForSignIn, { reportFailure: false });
  const cancel = useAtomCommand(sourceControlEnvironment.cancelSignIn, { reportFailure: false });
  const { copyToClipboard } = useCopyToClipboard();
  const [signIn, setSignIn] = useState<SignIn | null>(null);
  // Counts attempts, so a result that lands after a close or a restart changes nothing.
  const attempt = useRef(0);
  const input = { provider: kind, host: definition.publicHost ?? `${kind}.com`, viaCli: true };

  const begin = async () => {
    const current = ++attempt.current;
    setSignIn({ phase: "starting" });
    const started = await start({ environmentId, input });
    if (current !== attempt.current) return;
    if (started._tag === "Failure") {
      setSignIn({ phase: "failed", message: formatEnvironmentQueryError(started.cause, m) });
      return;
    }
    setSignIn({ phase: "waiting", prompt: started.value });
    const finished = await wait({ environmentId, input });
    if (current !== attempt.current) return;
    if (finished._tag === "Failure") {
      setSignIn({ phase: "failed", message: formatEnvironmentQueryError(finished.cause, m) });
      return;
    }
    setSignIn(null);
    toastManager.add({
      type: "success",
      title: gt`Signed in to ${{ host: label }} as ${{ account: finished.value.account }}`,
    });
    props.onSignedIn?.();
  };
  const close = () => {
    attempt.current += 1;
    setSignIn(null);
    void cancel({ environmentId, input });
  };
  const prompt = signIn?.phase === "waiting" ? signIn.prompt : null;

  return (
    <>
      {props.inThreadDetails ? (
        <ThreadDetailsControl disabled={!allowed} onClick={() => void begin()}>
          <LogInIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
          <span className="truncate">{gt`Sign in to ${{ host: label }} to push`}</span>
        </ThreadDetailsControl>
      ) : props.inRow ? (
        <Button
          size="sm"
          variant="outline"
          aria-label={gt`Sign in to ${{ host: label }}`}
          disabled={!allowed}
          onClick={() => void begin()}
        >
          <T>Sign in</T>
        </Button>
      ) : (
        <Button size="sm" disabled={!allowed} onClick={() => void begin()}>
          {sourceControlHostIcon(definition, "size-3.5 shrink-0")}
          {gt`Sign in to ${{ host: label }}`}
        </Button>
      )}
      <Dialog
        open={signIn !== null}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <DialogPopup className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{gt`Sign in to ${{ host: label }}`}</DialogTitle>
            <DialogDescription>
              <T>
                Every thread on this machine acts as this account. If others use it too, sign in
                with a shared account, not your own.
              </T>
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            {signIn?.phase === "failed" ? (
              <p role="alert" className="text-sm text-destructive-foreground">
                {signIn.message}
              </p>
            ) : prompt === null ? (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner size="sm" />
                <T>Getting a code…</T>
              </p>
            ) : (
              <div className="grid gap-4">
                <DeviceCode code={prompt.userCode} />
                <p className="text-sm text-muted-foreground">
                  {gt`Enter this code on ${{ host: label }}. Signed in there as someone else? Copy the link and open it in a private window.`}
                </p>
                <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner size="sm" />
                  <T>Waiting for your approval…</T>
                </p>
              </div>
            )}
          </DialogPanel>
          <DialogFooter variant="bare">
            <Button variant="outline" onClick={close}>
              <T>Cancel</T>
            </Button>
            {signIn?.phase === "failed" ? (
              <Button onClick={() => void begin()}>
                <T>Try again</T>
              </Button>
            ) : null}
            {prompt === null ? null : (
              <>
                <Button variant="outline" onClick={() => copyToClipboard(prompt.verificationUri)}>
                  <CopyIcon aria-hidden />
                  <T>Copy link</T>
                </Button>
                <Button
                  onClick={() => {
                    copyToClipboard(prompt.userCode);
                    // A blocked page leaves the link to copy.
                    ensureLocalApi()
                      .shell.openExternal(prompt.verificationUri)
                      .catch(() => undefined);
                  }}
                >
                  <ExternalLinkIcon aria-hidden />
                  {gt`Copy code and open ${{ host: label }}`}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </>
  );
}
