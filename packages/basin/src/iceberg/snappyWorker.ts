// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";

/**
 * A stand-in for `hysnappy`, for a Worker bundle.
 *
 * `hyparquet-compressors`, which icebird reads Parquet with, compiles `hysnappy`'s WebAssembly the
 * moment it loads, and workerd refuses to compile WebAssembly from bytes at runtime. Aliased in its
 * place, this leaves the Snappy decoder unset, and hyparquet decodes Snappy with its own JavaScript one.
 *
 * ```jsonc
 * // wrangler.jsonc
 * { "alias": { "hysnappy": "@pithy-sh/basin/src/iceberg/snappyWorker" } }
 * ```
 */
export function snappyUncompressor(): undefined {
  return undefined;
}

/** Never called: hyparquet decodes Snappy itself once {@link snappyUncompressor} leaves the decoder unset. */
export function snappyUncompress(): never {
  throw new BasinError("refused", "hysnappy is aliased away in this bundle; hyparquet decodes Snappy itself.");
}
