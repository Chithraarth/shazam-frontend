// Build-time entry: renders the public pages to HTML so search engines and
// link previews see real content instead of an empty <div id="root">.
// Used only by scripts/prerender.mjs; never shipped to the browser.
import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { Router } from "wouter";
import Landing from "@/pages/landing";
import Terms from "@/pages/terms";
import Privacy from "@/pages/privacy";
import DeleteAccount from "@/pages/delete-account";

const pages: Record<string, ComponentType> = {
  "/": Landing,
  "/terms": Terms,
  "/privacy": Privacy,
  "/delete-account": DeleteAccount,
};

export function render(path: string): string {
  const Page = pages[path];
  if (!Page) throw new Error(`No prerender page for ${path}`);
  return renderToString(
    <Router ssrPath={path}>
      <Page />
    </Router>,
  );
}
