import {
  collect,
  inputStream,
  lines,
} from './stream.js';
import type {
  Ctx,
  IO,
} from './types.js';
import { type InputTarget, resolveReadTargets } from './targets.js';
import { mk } from './marker.js';
import type { Ro } from './readonly.js';
import type { TextLine } from './text-tool-output.js';
interface WithTargets {
  readonly targets: InputTarget[];
}
interface OpenInput extends WithTargets {
  readonly stream: AsyncIterable<Buffer>;
}
interface CollectedInput extends WithTargets {
  readonly data: Buffer;
}
interface LineInput extends WithTargets {
  readonly stream: AsyncIterable<TextLine>;
}
type ByteSource = AsyncIterable<Buffer> | undefined;
interface ReadSource {
  readonly input: { readonly paths?: readonly string[] };
  readonly io: Ro<IO>;
}
interface OpenSource {
  readonly paths: readonly string[];
  readonly stdin?: Ro<ByteSource>;
}
const fullPaths = function fullPaths(targets: Ro<readonly InputTarget[]>): string[] {
  return targets.map((target: Ro<InputTarget>): string => target.full);
};
export const openInput = async function openInput(
  ctx: Ctx,
  source: Ro<OpenSource>,
): Promise<OpenInput> {
  const targets: InputTarget[] = await resolveReadTargets(ctx, source.paths);
  return { stream: inputStream(fullPaths(targets), source.stdin), targets };
};
export const readInput = async function readInput(
  ctx: Exclude<Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>, never>,
  source: Ro<ReadSource>,
): Promise<CollectedInput> {
  const { targets, stream } = await openInput(ctx, {
    paths: source.input.paths ?? [],
    stdin: source.io.stdin,
  });
  return { data: await collect(stream), targets };
};
export const readInputLines = async (
  ctx: Ctx,
  source: Ro<ReadSource>,
): Promise<LineInput> => {
  const { targets, stream } = await openInput(ctx, {
    paths: mk(source.input.paths ?? [], /men/u),
    stdin: source.io.stdin,
  });
  return { stream: lines(stream), targets };
};
