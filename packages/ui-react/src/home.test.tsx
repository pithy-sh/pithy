// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

/** The signed-in home screen names who is signed in, and never by a guest's placeholder address. */

const signedIn = vi.hoisted(() => ({
  user: { id: "u1", email: "ada@example.com" } as { id: string; email: string; isAnonymous?: boolean },
}));

vi.mock("../templates/src/session", () => ({
  useSession: () => ({ session: { user: signedIn.user }, loading: false, refresh: () => undefined }),
  useSignOut: () => ({ run: async () => undefined, pending: false, failure: null }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function render(): Promise<void> {
  const { default: Home } = await import("../templates/src/routes/app/home");
  await act(async () => {
    root.render(<Home />);
  });
}

test("an account is named by its email", async () => {
  signedIn.user = { id: "u1", email: "ada@example.com" };
  await render();
  expect(host.textContent).toContain("Signed in as ada@example.com.");
});

test("a guest is not shown the placeholder address", async () => {
  signedIn.user = { id: "g1", email: "x1@anonymous.placeholder.invalid", isAnonymous: true };
  await render();
  expect(host.textContent).toContain("Signed in as someone.");
});
