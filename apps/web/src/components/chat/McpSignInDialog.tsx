import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { T, useGT } from "gt-react";
import { CheckIcon, CopyIcon, ExternalLinkIcon } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";

import { useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import { ensureLocalApi } from "../../localApi";
import { useEnvironmentHttpBaseUrl } from "../../state/environments";
import { Button, InlineButton } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Spinner } from "../ui/spinner";
import { toastManager } from "../ui/toast";

/** Natron: tells the environment where this client reaches it, so the browser can return there. */
export function useMcpSignInReturn(environmentId: EnvironmentId): { returnOrigin?: string } {
  const returnOrigin = useEnvironmentHttpBaseUrl(environmentId);
  return returnOrigin === null ? {} : { returnOrigin };
}

/** The page to approve on (null: already signed in), and whether the browser returns by itself. */
interface McpSignInPage {
  readonly authorizationUrl: string | null;
  readonly returns?: boolean;
}

/** A step's outcome, or why it failed. */
export type McpSignInStep<A> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly message: string };

type SignIn =
  | { readonly phase: "starting" }
  | { readonly phase: "ready" | "finishing"; readonly url: string }
  /** The browser returns by itself; `blocked` when it didn't open the page. */
  | { readonly phase: "waiting"; readonly url: string; readonly blocked: boolean }
  | { readonly phase: "failed"; readonly url: string | null; readonly message: string };

/**
 * The sign-in for an MCP server: the user approves in a browser, which returns to T3 by itself
 * where it can reach it. Otherwise they paste the address it lands on, often a localhost page on
 * another machine. Callers decide who signs in, the agent or T3.
 */
export function useMcpSignInDialog(
  options: {
    readonly server: string;
    /** Whose account to use, and who acts as it afterwards. */
    readonly note?: ReactNode;
    readonly start: () => Promise<McpSignInStep<McpSignInPage>>;
    /** Without an address, waits for the browser to return. */
    readonly complete: (callbackUrl?: string) => Promise<McpSignInStep<unknown>>;
  } | null,
) {
  const gt = useGT();
  const formId = useId();
  const { copyToClipboard, isCopied } = useCopyToClipboard();
  const [signIn, setSignIn] = useState<SignIn | null>(null);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [pasting, setPasting] = useState(false);
  // Counts attempts, so a result that lands after a close or a restart changes nothing.
  const attempt = useRef(0);
  // A second thread may report the same failure while the browser is open.
  const [active, setActive] = useState<typeof options>(null);

  const close = () => {
    attempt.current += 1;
    setSignIn(null);
    setActive(null);
  };
  const done = (server: string) => {
    close();
    toastManager.add({ type: "success", title: gt`Signed in to ${{ server }}` });
  };
  const begin = async () => {
    const flow = active ?? options;
    if (!flow) return;
    const current = ++attempt.current;
    setActive(flow);
    setSignIn({ phase: "starting" });
    setCallbackUrl("");
    setPasting(false);
    const result = await flow.start();
    if (current !== attempt.current) return;
    if (!result.ok) {
      setSignIn({ phase: "failed", url: null, message: result.message });
      return;
    }
    const { authorizationUrl: page, returns } = result.value;
    if (page === null) {
      done(flow.server);
    } else if (returns !== true) {
      setPasting(true);
      setSignIn({ phase: "ready", url: page });
    } else {
      setSignIn({ phase: "waiting", url: page, blocked: false });
      ensureLocalApi()
        .shell.openExternal(page)
        .catch(() => {
          if (current === attempt.current) {
            setSignIn({ phase: "waiting", url: page, blocked: true });
          }
        });
      const returned = await flow.complete();
      if (current !== attempt.current) return;
      if (returned.ok) done(flow.server);
      else setSignIn({ phase: "failed", url: null, message: returned.message });
    }
  };
  const finish = async (url: string) => {
    if (!active || callbackUrl.trim().length === 0) return;
    const current = attempt.current;
    setSignIn({ phase: "finishing", url });
    const result = await active.complete(callbackUrl.trim());
    if (current !== attempt.current) return;
    if (!result.ok) {
      setSignIn({ phase: "failed", url, message: result.message });
    } else {
      done(active.server);
    }
  };
  const url = signIn !== null && signIn.phase !== "starting" ? signIn.url : null;

  const dialog = active && (
    <Dialog
      open={signIn !== null}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogPopup className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{gt`Sign in to ${{ server: active.server }}`}</DialogTitle>
          <DialogDescription>
            {active.note === undefined ? null : <span className="block">{active.note}</span>}
            {pasting ? (
              <T>
                Approve access in your browser. It then opens a page that may not load: copy that
                page's address and paste it here.
              </T>
            ) : (
              <T>Approve access on the page that opens in your browser.</T>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          {signIn?.phase === "starting" ? (
            <p className="text-sm text-muted-foreground">
              <T>Starting the sign-in…</T>
            </p>
          ) : null}
          {url !== null ? (
            <form
              id={formId}
              className="grid gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                void finish(url);
              }}
            >
              {signIn?.phase === "waiting" ? (
                <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                  {signIn.blocked ? (
                    <T>Your browser blocked the sign-in page. Open it here.</T>
                  ) : (
                    <>
                      <Spinner size="sm" />
                      <T>Waiting for your approval…</T>
                    </>
                  )}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant={signIn?.phase === "waiting" && signIn.blocked ? "default" : "outline"}
                  size="sm"
                  onClick={() => void ensureLocalApi().shell.openExternal(url)}
                >
                  <ExternalLinkIcon aria-hidden />
                  <T>Open sign-in page</T>
                </Button>
                <Button variant="ghost" size="sm" onClick={() => copyToClipboard(url)}>
                  {isCopied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
                  <T>Copy link</T>
                </Button>
              </div>
              {pasting ? (
                <label className="grid gap-1.5 text-sm">
                  <T>Address of the page your browser opened</T>
                  <Input
                    // Browsers can hide `http://`, which the environment adds back.
                    inputMode="url"
                    autoComplete="off"
                    spellCheck={false}
                    value={callbackUrl}
                    maxLength={16_384}
                    disabled={signIn?.phase === "finishing"}
                    onChange={(event) => setCallbackUrl(event.target.value)}
                  />
                </label>
              ) : (
                <p className="text-xs text-muted-foreground">
                  <InlineButton onClick={() => setPasting(true)}>
                    <T>Approved, but nothing happens here?</T>
                  </InlineButton>
                </p>
              )}
            </form>
          ) : null}
          {signIn?.phase === "failed" ? (
            <p role="alert" className="mt-3 text-sm text-destructive-foreground">
              {signIn.message}
            </p>
          ) : null}
        </DialogPanel>
        <DialogFooter variant="bare">
          <Button variant="outline" onClick={close}>
            <T>Cancel</T>
          </Button>
          {url === null && signIn?.phase === "failed" ? (
            <Button onClick={() => void begin()}>
              <T>Try again</T>
            </Button>
          ) : !pasting ? null : (
            <Button
              type="submit"
              form={formId}
              disabled={
                url === null || signIn?.phase === "finishing" || callbackUrl.trim().length === 0
              }
            >
              <T>Finish sign-in</T>
            </Button>
          )}
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );

  return { begin, dialog };
}
