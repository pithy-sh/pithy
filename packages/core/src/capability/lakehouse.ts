// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { ValidationError } from "../error/pithyError";
import type { Capability } from "./capability";

/**
 * Builds one named lakehouse's surface for one request, from that request's `env`. Core knows nothing of what
 * the surface is: `@pithy-sh/lakehouse` declares the factories, and core serves each on `c.var.lakehouse.<name>`.
 */
export type LakehouseFactory<Surface = unknown> = (env: Record<string, unknown>) => Surface;

/** A capability's named lakehouses, each a factory for its surface. */
export type LakehouseFactories = Readonly<Record<string, LakehouseFactory>>;

/** `c.var.lakehouse` for a set of factories: each name to the surface its factory builds. */
export type LakehouseRegistry<F> = {
  readonly [Name in keyof F]: F[Name] extends LakehouseFactory<infer S> ? S : never;
};

type UnionToIntersection<U> = (U extends unknown ? (k: U) => void : never) extends (k: infer I) => void ? I : never;

/** Only the named keys of a factory map: the index signature `Capability` declares names nothing. */
type NamedFactories<F> = { [K in keyof F as string extends K ? never : K]: F[K] };

/** A capability's own named factories. A capability typed only as `Capability` names none, so it adds no key. */
type FactoriesOf<C> = C extends { readonly lakehouses?: infer F }
  ? keyof NamedFactories<NonNullable<F>> extends never
    ? never
    : NamedFactories<NonNullable<F>>
  : never;

/** Every composed capability's lakehouses, merged into one map of factories. */
export type MergedLakehouses<Caps extends readonly Capability[]> =
  UnionToIntersection<FactoriesOf<Caps[number]>> extends infer Merged
    ? Merged extends LakehouseFactories
      ? Merged
      : Record<never, never>
    : never;

/**
 * Merge every capability's lakehouses into one map, refusing a name two capabilities both declare. A name is
 * the key on `c.var.lakehouse`, so a second declaration would silently replace the first.
 */
export function composeLakehouses(capabilities: readonly Capability[]): Record<string, LakehouseFactory> {
  const merged: Record<string, LakehouseFactory> = {};
  const owner = new Map<string, string>();
  for (const capability of capabilities) {
    for (const [name, factory] of Object.entries(capability.lakehouses ?? {})) {
      const first = owner.get(name);
      if (first !== undefined) {
        throw new ValidationError({
          message: `Two capabilities declare a lakehouse named "${name}": ${first} and ${capability.name}.`,
          action: "Give one of the lakehouses another name. Each name is one key on c.var.lakehouse.",
        });
      }
      owner.set(name, capability.name);
      merged[name] = factory;
    }
  }
  return merged;
}

/**
 * `c.var.lakehouse` for one request: each name built on first read and kept for the rest of the request, so a
 * route that never reads a lakehouse builds none of them.
 */
export function buildLakehouseRegistry(
  env: Record<string, unknown>,
  factories: Readonly<Record<string, LakehouseFactory>>,
): Record<string, unknown> {
  const registry: Record<string, unknown> = {};
  for (const [name, factory] of Object.entries(factories)) {
    let built: { value: unknown } | undefined;
    Object.defineProperty(registry, name, {
      enumerable: true,
      get: () => {
        built ??= { value: factory(env) };
        return built.value;
      },
    });
  }
  return Object.freeze(registry);
}
