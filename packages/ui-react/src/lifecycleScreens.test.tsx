// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { ACCOUNT_DELETED, ACCOUNT_SUSPENDED } from "@pithy-sh/auth/src/client/lifecycle";
import { KIT_CATALOGS } from "@pithy-sh/i18n/src/catalogs/kit";
import { TranslatorProvider } from "@pithy-sh/i18n/src/react/translator";
import { act, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/**
 * The three lifecycle screens, rendered: account suspended, account deleted, organization
 * suspended. Copied into an adopter's repository by the auth group, so each has to stand up there on its
 * own — its own English, the shared stylesheet's classes and nothing else, in both color schemes, and no
 * address of Pithy's anywhere in it. `lifecycleScreens.test.ts` beside this holds the source-text half,
 * which needs a file system a rendering program does not have.
 */

/**
 * The classes these screens draw with. `lifecycleScreens.test.ts` holds every one of them to being defined
 * in `pithy-screens.css`, which declares each color token for light and again for dark.
 */
const LIFECYCLE_SCREEN_CLASSES: ReadonlySet<string> = new Set(["screen", "muted", "stack", "secondary"]);

const signOut = vi.fn(async () => {});
vi.mock("../templates/src/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../templates/src/session")>()),
  useSignOut: () => ({ run: () => signOut(), pending: false, failure: null }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SCREENS = {
  "src/routes/pithy/account-suspended.tsx": () => import("../templates/src/routes/pithy/account-suspended"),
  "src/routes/pithy/account-deleted.tsx": () => import("../templates/src/routes/pithy/account-deleted"),
  "src/routes/pithy/organization-suspended.tsx": () => import("../templates/src/routes/pithy/organization-suspended"),
} as const;

/** What the Worker says of the session this browser holds. An account with an email, unless a test says otherwise. */
let session: () => { status: number; body: unknown } | Promise<never>;
const ADA = { user: { id: "u1", email: "ada@example.com" } };
const GUEST = { user: { id: "g1", email: "x1@anonymous.placeholder.invalid", isAnonymous: true } };

beforeEach(() => {
  session = () => ({ status: 200, body: ADA });
  vi.stubGlobal("fetch", async () => {
    const { status, body } = await session();
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
});

/** Let a screen's own read of the session land. */
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));

let mounted: { container: HTMLElement; unmount: () => void } | null = null;

async function render(node: ReactNode): Promise<HTMLElement> {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () => {
    root.render(node);
  });
  mounted = {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
  await settle();
  return container;
}

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  signOut.mockClear();
});

describe("the lifecycle screens", () => {
  test("each claims its role, so a refusal reaches it by job rather than by a path somebody copied", async () => {
    const roles = await Promise.all(Object.values(SCREENS).map(async (load) => (await load()).role));
    expect(roles).toEqual(["account-suspended", "account-deleted", "organization-suspended"]);
  });
});

describe.each(Object.entries(SCREENS))("%s", (_path, load) => {
  test("renders its own English with nothing composed", async () => {
    const { default: Screen } = (await load()) as { default: ComponentType };
    const container = await render(<Screen />);
    expect(container.querySelector("h1")?.textContent?.length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/\b(auth|organization)\/[a-z_.]+/);
  });

  test("renders the kit's Spanish through a mounted translator, not the English", async () => {
    const { default: Screen } = (await load()) as { default: ComponentType };
    const english = (await render(<Screen />)).textContent ?? "";
    mounted?.unmount();
    const container = await render(
      <TranslatorProvider value={{ catalogLocale: "es", formattingLocale: "es", layers: [KIT_CATALOGS.es] }}>
        <Screen />
      </TranslatorProvider>,
    );
    expect(container.textContent).not.toBe(english);
    expect(container.textContent).not.toMatch(/\b(auth|organization)\/[a-z_.]+/);
  });

  test("renders in both themes: only the shared stylesheet's classes, and no color of its own", async () => {
    // The two schemes are the stylesheet's: every token it reads is declared for light and redeclared
    // under `prefers-color-scheme: dark` (palette.test.ts holds that half). A screen keeps both only by
    // drawing with those classes and nothing else — an inline style or a class nothing defines is the
    // one way to be legible in one scheme and not the other.
    const { default: Screen } = (await load()) as { default: ComponentType };
    const container = await render(<Screen />);
    for (const element of container.querySelectorAll("*")) {
      expect(element.getAttribute("style"), element.outerHTML).toBeNull();
      for (const name of element.classList) {
        expect(LIFECYCLE_SCREEN_CLASSES.has(name), `.${name} is not one the stylesheet is held to`).toBe(true);
      }
    }
  });

  test("names no Pithy-hosted origin in what it renders — no address at all, in fact", async () => {
    const { default: Screen } = (await load()) as { default: ComponentType };
    const container = await render(<Screen />);
    expect(container.innerHTML).not.toMatch(/https?:\/\//);
    expect(container.innerHTML).not.toMatch(/pithy\.(sh|dev)/);
  });
});

describe("the account screens", () => {
  test.each([
    ["account-suspended", () => import("../templates/src/routes/pithy/account-suspended")],
    ["account-deleted", () => import("../templates/src/routes/pithy/account-deleted")],
  ] as const)("%s offers a way to sign out, which ends the session left on this device", async (_role, load) => {
    const { default: Screen } = await load();
    const container = await render(<Screen />);
    const button = container.querySelector("button");
    expect(button).not.toBeNull();
    await act(async () => {
      button?.click();
    });
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

describe("a guest on the suspended screen", () => {
  const load = async () => (await import("../templates/src/routes/pithy/account-suspended")).default;
  const buttons = (container: HTMLElement) => [...container.querySelectorAll("button")].map((each) => each.textContent);
  const suspended = (message: string, params: Record<string, unknown>) => ({
    status: 403,
    body: { error: { code: ACCOUNT_SUSPENDED, status: 403, message, params } },
  });

  test("is told why and until when, nothing of a mail, and is offered no sign-out", async () => {
    session = () => suspended("Under review.", { guest: true, suspendedUntil: "2030-06-15T12:00:00.000Z" });
    const Screen = await load();
    const container = await render(<Screen />);
    expect(container.textContent).toContain("The reason: Under review.");
    expect(container.textContent).toMatch(/It ends on .*2030/);
    expect(container.textContent).not.toMatch(/email/i);
    expect(buttons(container)).toEqual(["Check again"]);
    for (const element of container.querySelectorAll("*")) {
      for (const name of element.classList) expect(LIFECYCLE_SCREEN_CLASSES.has(name)).toBe(true);
    }
  });

  test("sees neither the mail nor a sign-out before the Worker has answered, nor when it cannot", async () => {
    session = () => new Promise<never>(() => {});
    const Screen = await load();
    const waiting = await render(<Screen />);
    expect(waiting.textContent).not.toMatch(/email/i);
    expect(buttons(waiting)).toEqual([]);
    mounted?.unmount();

    session = () => Promise.reject(new TypeError("Failed to fetch"));
    const offline = await render(<Screen />);
    expect(offline.textContent).not.toMatch(/email/i);
    expect(offline.querySelector('[role="alert"]')?.textContent).toContain("We couldn't read your account");
    expect(buttons(offline)).toEqual(["Check again"]);
  });

  test("who reached it by signing in to another account, suspended, is told which one and goes back to the app", async () => {
    const assign = vi.fn();
    vi.spyOn(window.location, "assign").mockImplementation(assign as unknown as (url: string | URL) => void);
    session = () => ({ status: 200, body: GUEST });
    const Screen = await load();
    const container = await render(<Screen />);
    expect(container.textContent).toContain("That account is suspended.");
    expect(container.textContent).toContain("You cannot sign in to it while it is suspended.");
    expect(container.textContent).toContain("We emailed the reason to its address.");
    expect(container.textContent).not.toMatch(/your account|use this app/i);
    expect(buttons(container)).toEqual(["Back to the app"]);
    await act(async () => container.querySelector("button")?.click());
    await settle();
    expect(assign).toHaveBeenCalledWith("/");
    expect(signOut).not.toHaveBeenCalled();
  });

  test.each([
    ["has ended", () => ({ status: 200, body: null })],
    [
      "belongs to an account since deleted",
      () => ({ status: 403, body: { error: { code: "auth/account_deleted", status: 403, message: "Deleted." } } }),
    ],
  ] as const)("whose session %s leaves on checking again, and is never told of a mail", async (_what, answer) => {
    const assign = vi.fn();
    vi.spyOn(window.location, "assign").mockImplementation(assign as unknown as (url: string | URL) => void);
    session = () => suspended("Under review.", { guest: true });
    const Screen = await load();
    const container = await render(<Screen />);
    session = answer;
    await act(async () => container.querySelector("button")?.click());
    await settle();
    expect(assign).toHaveBeenCalledWith("/");
    expect(container.textContent).not.toMatch(/email/i);
    expect(buttons(container)).not.toContain("Sign out");
  });

  test("checking again goes home once the suspension has ended, and stays while it has not", async () => {
    const assign = vi.fn();
    vi.spyOn(window.location, "assign").mockImplementation(assign as unknown as (url: string | URL) => void);
    session = () => suspended("Under review.", { guest: true });
    const Screen = await load();
    const container = await render(<Screen />);
    await act(async () => container.querySelector("button")?.click());
    await settle();
    expect(assign).not.toHaveBeenCalled();
    session = () => ({ status: 200, body: GUEST });
    await act(async () => container.querySelector("button")?.click());
    await settle();
    expect(assign).toHaveBeenCalledWith("/");
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe("refusedAccountScreen — the one place a refusal is turned into a destination", () => {
  test("names the screen for each lifecycle code, and nothing for any other", async () => {
    const { refusedAccountScreen } = await import("../templates/src/session");
    expect(refusedAccountScreen(ACCOUNT_SUSPENDED)).toBe("account-suspended");
    expect(refusedAccountScreen(ACCOUNT_DELETED)).toBe("account-deleted");
    expect(refusedAccountScreen("provider_sign_in_refused")).toBeNull();
    expect(refusedAccountScreen(null)).toBeNull();
  });
});
