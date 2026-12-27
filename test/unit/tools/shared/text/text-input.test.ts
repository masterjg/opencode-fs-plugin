import { expect, it } from 'vitest';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { CollectingTextInputReader } from '@/tools/shared/text/read-text-input.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { LineStreamTextInputReader } from '@/tools/shared/text/read-text-input-lines.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/resolve-read-targets.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import { sandboxSupport } from '@support/sandbox/sandbox-support.js';
import { SandboxTextInputOpener } from '@/tools/shared/text/open-text-input.js';
import { ZERO } from '@/core/support/numbers/zero.js';

it('opens and collects path input streams through the sandbox', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha');
    const reader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    const opener = new SandboxTextInputOpener(
      new PermissionCheckingReadTargetResolver(),
      reader,
    );
    const ctx = runContextSupport.create({
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
    });
    const collected = await new CollectingTextInputReader(opener, reader).read(
      ctx,
      ['a.txt'],
    );
    expect(collected.data.toString('utf8')).toBe('alpha');
    expect(collected.targets.map((target): string => target.requested)).toEqual(['a.txt']);
  });
});

it('opens stdin when no paths are supplied and decodes line input', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const reader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    const opener = new SandboxTextInputOpener(
      new PermissionCheckingReadTargetResolver(),
      reader,
    );
    const ctx = runContextSupport.create({
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
    });
    const stdin = reader.singleChunk(Buffer.from('one\ntwo'));
    const opened = await new LineStreamTextInputReader(opener, reader).readLines(
      ctx,
      [],
      stdin,
    );
    expect(opened.targets).toHaveLength(ZERO);
    const lines: string[] = [];
    for await (const line of opened.stream) {
      lines.push(line.text);
    }
    expect(lines).toEqual(['one', 'two']);
  });
});
