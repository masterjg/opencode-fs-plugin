import { expect, it } from 'vitest';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { CollectingTextInputReader } from '@/core/text/collecting-text-input-reader.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { StreamTextInputReader as LineStreamTextInputReader } from '@/core/text/line/stream-text-input-reader.js';
import {
  PermissionCheckingReadTargetResolver,
} from '@/core/sandbox/targets/permission-checking-read-target-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { SandboxTextInputOpener } from '@/core/text/sandbox-text-input-opener.js';

interface TextStackFixture {
  readonly ctx: RunContext;
  readonly opener: SandboxTextInputOpener;
  readonly reader: BufferedStreamReader;
}

/**
 * Creates the text stack.
 *
 * @param runtime The runtime input.
 * @param sandbox The sandbox input.
 * @returns The resulting value.
 */
const makeTextStack = (runtime: Ro<Runtime>, sandbox: Ro<Sandbox>): TextStackFixture => {
  const reader = new BufferedStreamReader(new ErrnoErrorNormalizer());
  return {
    ctx: runContextSupport.create({ runtime, sandbox }),
    opener: new SandboxTextInputOpener(new PermissionCheckingReadTargetResolver(), reader),
    reader,
  };
};

it('opens and collects path input streams through the sandbox', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha');
    const stack = makeTextStack(fixture.runtime, fixture.sandbox);
    const collected = await new CollectingTextInputReader(stack.opener, stack.reader).read(
      stack.ctx,
      ['a.txt'],
    );
    expect(collected.data.toString('utf8')).toBe('alpha');
    expect(collected.targets.map((target): string => target.requested)).toEqual(['a.txt']);
  });
});

it('opens stdin when no paths are supplied and decodes line input', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const stack = makeTextStack(fixture.runtime, fixture.sandbox);
    const stdin = stack.reader.singleChunk(Buffer.from('one\ntwo'));
    const opened = await new LineStreamTextInputReader(stack.opener, stack.reader).readLines(
      stack.ctx,
      [],
      stdin,
    );
    expect(opened.targets).toHaveLength(CollectionSizes.empty);
    const lines: string[] = [];
    for await (const line of opened.stream) {
      lines.push(line.text);
    }
    expect(lines).toEqual(['one', 'two']);
  });
});
