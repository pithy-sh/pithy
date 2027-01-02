// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { KIT_CATALOGS } from "@pithy-sh/i18n/src/catalogs/kit";
import { TranslatorProvider } from "@pithy-sh/i18n/src/react/translator";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { Platform } from "react-native";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryAdapter, RouterProvider, usePath } from "../templates/src/router";

const signOut = vi.hoisted(() => ({
  run: vi.fn(async () => undefined),
  pending: false,
  failure: null as Error | null,
}));

vi.mock("../templates/src/session", async (importOriginal) => {
  const { useState } = await import("react");
  return {
    ...(await importOriginal<typeof import("../templates/src/session")>()),
    // Pending from the first press until the test settles it, the way the real hook holds it while the Worker answers.
    useSignOut: () => {
      const [pending, setPending] = useState(signOut.pending);
      return {
        run: async () => {
          setPending(true);
          await signOut.run();
        },
        pending,
        failure: signOut.failure,
      };
    },
  };
});

/** What the Worker says of the session this device holds. An account with an email, unless a test says otherwise. */
let session: () => { status: number; body: unknown } | Promise<never>;
const ADA = { user: { id: "u1", email: "ada@example.com" } };
const GUEST = { user: { id: "g1", email: "x1@anonymous.placeholder.invalid", isAnonymous: true } };
const suspended = (message: string, params: Record<string, unknown>) => ({
  status: 403,
  body: { error: { code: "auth/account_suspended", status: 403, message, params } },
});

beforeEach(() => {
  session = () => ({ status: 200, body: ADA });
  vi.stubGlobal("fetch", async () => {
    const { status, body } = await session();
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
});

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
  vi.unstubAllGlobals();
  cleanup();
  signOut.run.mockClear();
  signOut.pending = false;
  signOut.failure = null;
});

const SCREENS = {
  "account-suspended": () => import("../templates/src/routes/pithy/account-suspended"),
  "account-deleted": () => import("../templates/src/routes/pithy/account-deleted"),
} as const;

/** Let a screen's own read of the session land. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

async function mount(node: ReactNode, adapter = createMemoryAdapter("/")) {
  const mounted = render(<RouterProvider adapter={adapter}>{node}</RouterProvider>);
  // The suspended screen asks whose session this is before it offers anything.
  await settle();
  return mounted;
}

describe.each(Object.entries(SCREENS))("the %s screen", (role, load) => {
  test("claims its role at the path ui-react's does, so a refusal reaches it by job", async () => {
    const module = await load();
    expect(module.role).toBe(role);
    expect(module.path).toBe(`/${role}`);
  });

  test("renders its own English with nothing composed, under a heading", async () => {
    const { default: Screen } = (await load()) as { default: ComponentType };
    const { container } = await mount(<Screen />);
    expect(screen.getByRole("heading").textContent).toMatch(/^Your account is (suspended|deleted)\.$/);
    expect(container.textContent).not.toMatch(/\bauth\/[a-z_.]+/);
  });

  test("renders the kit's Spanish through a mounted translator", async () => {
    const { default: Screen } = (await load()) as { default: ComponentType };
    const english = (await mount(<Screen />)).container.textContent ?? "";
    cleanup();
    const { container } = await mount(
      <TranslatorProvider value={{ catalogLocale: "es", formattingLocale: "es", layers: [KIT_CATALOGS.es] }}>
        <Screen />
      </TranslatorProvider>,
    );
    expect(container.textContent).not.toBe(english);
    expect(container.textContent).not.toMatch(/\bauth\/[a-z_.]+/);
  });

  test("names no address at all", async () => {
    const { default: Screen } = (await load()) as { default: ComponentType };
    expect((await mount(<Screen />)).container.innerHTML).not.toMatch(/https?:\/\//);
  });

  test("signs out once, which ends the session left on this device", async () => {
    const { default: Screen } = (await load()) as { default: ComponentType };
    await mount(<Screen />);
    const button = screen.getByRole("button");
    await act(async () => {
      fireEvent.click(button);
    });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(signOut.run).toHaveBeenCalledTimes(1);
  });

  test("a sign-out that did not finish says the person is still signed in", async () => {
    signOut.failure = new Error("The session did not end.");
    const { default: Screen } = (await load()) as { default: ComponentType };
    await mount(<Screen />);
    expect(screen.getByRole("alert").textContent).toBe(
      "We couldn't sign you out, so you're still signed in. Try again.",
    );
  });

  test("says nothing of a failure before one happens", async () => {
    const { default: Screen } = (await load()) as { default: ComponentType };
    await mount(<Screen />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("a guest on the suspended screen", () => {
  const UNTIL = "2030-06-15T12:00:00.000Z";
  const load = async () => (await import("../templates/src/routes/pithy/account-suspended")).default;
  const buttons = () => screen.queryAllByRole("button").map((each) => each.textContent);

  test.each(["ios", "android", "web"] as const)(
    "on %s is told why and until when, nothing of a mail, and is offered no sign-out",
    async (platform) => {
      Platform.OS = platform;
      session = () => suspended("Under review.", { guest: true, suspendedUntil: UNTIL });
      const Screen = await load();
      const text = (await mount(<Screen />)).container.textContent ?? "";
      expect(text).toContain("The reason: Under review.");
      expect(text).toMatch(/It ends on .*2030/);
      expect(text).toContain("opens again when the suspension ends");
      expect(text).not.toMatch(/email/i);
      expect(buttons()).toEqual(["Check again"]);
    },
  );

  test("is shown no reason and no end when the Worker gave none", async () => {
    session = () => suspended("This account is suspended.", { guest: true });
    const Screen = await load();
    const text = (await mount(<Screen />)).container.textContent ?? "";
    expect(text).not.toContain("The reason");
    expect(text).not.toContain("It ends");
    expect(buttons()).toEqual(["Check again"]);
  });

  test("sees neither the mail nor a sign-out before the Worker has answered, nor when it cannot", async () => {
    session = () => new Promise<never>(() => {});
    const Screen = await load();
    const waiting = (await mount(<Screen />)).container.textContent ?? "";
    expect(waiting).not.toMatch(/email/i);
    expect(buttons()).toEqual([]);
    cleanup();

    session = () => Promise.reject(new TypeError("Network request failed"));
    const offline = (await mount(<Screen />)).container.textContent ?? "";
    expect(offline).not.toMatch(/email/i);
    expect(screen.getByRole("alert").textContent).toContain("We couldn't read your account");
    expect(buttons()).toEqual(["Check again"]);
  });

  test("who reached it by signing in to another account, suspended, is told which one and goes back to the app", async () => {
    session = () => ({ status: 200, body: GUEST });
    const adapter = createMemoryAdapter("/account-suspended");
    const Screen = await load();
    const text = (await mount(<Screen />, adapter)).container.textContent ?? "";
    expect(text).toContain("That account is suspended.");
    expect(text).toContain("You cannot sign in to it while it is suspended.");
    expect(text).toContain("We emailed the reason to its address.");
    expect(text).not.toMatch(/your account|use this app/i);
    expect(buttons()).toEqual(["Back to the app"]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button"));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(adapter.path()).toBe("/");
    expect(signOut.run).not.toHaveBeenCalled();
  });

  test.each([
    ["has ended", () => ({ status: 200, body: null })],
    [
      "belongs to an account since deleted",
      () => ({ status: 403, body: { error: { code: "auth/account_deleted", status: 403, message: "Deleted." } } }),
    ],
  ] as const)("whose session %s leaves on checking again, and is never told of a mail", async (_what, answer) => {
    session = () => suspended("Under review.", { guest: true });
    const adapter = createMemoryAdapter("/account-suspended");
    const Screen = await load();
    // Leaving unmounts the screen, as the app's routes do.
    const Routed = () => (usePath() === "/account-suspended" ? <Screen /> : null);
    const { container } = await mount(<Routed />, adapter);
    session = answer;
    await act(async () => {
      fireEvent.click(screen.getByRole("button"));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(adapter.path()).toBe("/");
    expect(container.textContent).not.toMatch(/email/i);
    expect(buttons()).not.toContain("Sign out");
  });

  test("checking again goes home once the suspension has ended, and stays while it has not", async () => {
    session = () => suspended("Under review.", { guest: true });
    const adapter = createMemoryAdapter("/account-suspended");
    const Screen = await load();
    await mount(<Screen />, adapter);
    const press = () =>
      act(async () => {
        fireEvent.click(screen.getByRole("button"));
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    await press();
    expect(adapter.path()).toBe("/account-suspended");
    session = () => ({ status: 200, body: GUEST });
    await press();
    expect(adapter.path()).toBe("/");
    expect(signOut.run).not.toHaveBeenCalled();
  });
});
