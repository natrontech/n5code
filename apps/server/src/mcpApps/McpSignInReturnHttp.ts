// Natron: where the browser lands after someone approves a connector. It finishes the sign-in
// itself, so nobody copies an address back; the app that started it is waiting for the result.
import * as Effect from "effect/Effect";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

import { MCP_SIGN_IN_RETURN_PATH } from "../mcp/McpClientOAuth.ts";
import * as McpSignIn from "./McpSignIn.ts";

const ENTITIES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (character) => ENTITIES[character]!);

function renderMcpSignInReturn({ server, problem }: McpSignIn.McpSignInReturn): string {
  const signedIn = server !== undefined && problem === undefined;
  const title = signedIn
    ? `Signed in to ${server}`
    : server === undefined
      ? "This sign-in is over"
      : `Not signed in to ${server}`;
  const detail = signedIn
    ? "You can close this tab and go back to N5 Code."
    : `${problem ?? "It was finished already, or took too long."} Start it again in N5 Code.`;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>
      :root { color-scheme: light dark; font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
      body { min-height: 100vh; margin: 0; display: grid; place-items: center; background: light-dark(#fafafa, #0f0f10); color: light-dark(#18181b, #f4f4f5); }
      main { max-width: 26rem; padding: 2rem; text-align: center; }
      .mark { display: inline-grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: 50%; font-size: 1.25rem; color: #fff; background: ${signedIn ? "#16a34a" : "#dc2626"}; }
      h1 { margin: 1rem 0 0.5rem; font-size: 1.25rem; font-weight: 600; overflow-wrap: anywhere; }
      p { margin: 0; line-height: 1.5; color: light-dark(#52525b, #a1a1aa); overflow-wrap: anywhere; }
    </style>
  </head>
  <body>
    <main>
      <span class="mark" aria-hidden="true">${signedIn ? "✓" : "!"}</span>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(detail)}</p>
    </main>
  </body>
</html>`;
}

export const layer = HttpRouter.add(
  "GET",
  MCP_SIGN_IN_RETURN_PATH,
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const signIn = yield* McpSignIn.McpSignIn;
    // Only the query is read, so the base stands for whatever address the browser used.
    const { search } = new URL(request.originalUrl, "http://localhost");
    const returned = yield* signIn.browserReturned(search);
    return HttpServerResponse.setHeaders(HttpServerResponse.html(renderMcpSignInReturn(returned)), {
      "cache-control": "no-store",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
      // The address still holds the used code.
      "referrer-policy": "no-referrer",
    });
  }),
);
