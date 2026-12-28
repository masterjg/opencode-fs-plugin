import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { CollectingTextInputReader } from './collecting-text-input-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { LineStreamTextInputReader } from './line-stream-text-input-reader.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/permission-checking-read-target-resolver.js';
import { SandboxTextInputOpener } from './sandbox-text-input-opener.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TextInputCollector } from './text-input-collector.js';
import type { TextLineInputReader } from './text-line-input-reader.js';

/** Shared sandbox-backed readers for text tool inputs. */
export class TextInputEnvironment {
  public readonly collector: TextInputCollector;

  public readonly lines: TextLineInputReader;

  public readonly resolver: PermissionCheckingReadTargetResolver;

  public readonly stream: StreamReader;

  /** Builds one buffered stream reader and its line and collected readers. */
  public constructor() {
    const stream: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    const resolver: PermissionCheckingReadTargetResolver = new PermissionCheckingReadTargetResolver();
    const opener = new SandboxTextInputOpener(resolver, stream);
    this.collector = new CollectingTextInputReader(opener, stream);
    this.lines = new LineStreamTextInputReader(opener, stream);
    this.resolver = resolver;
    this.stream = stream;
  }
}
