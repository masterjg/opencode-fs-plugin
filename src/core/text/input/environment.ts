import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { CollectingTextInputReader } from '@/core/text/collecting-text-input-reader.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { StreamTextInputReader as LineStreamTextInputReader } from '@/core/text/line/stream-text-input-reader.js';
import {
  PermissionCheckingReadTargetResolver,
} from '@/core/sandbox/targets/permission-checking-read-target-resolver.js';
import { SandboxTextInputOpener } from '@/core/text/sandbox-text-input-opener.js';
import type { Collector as TextInputCollector } from '@/core/text/input/collector.js';
import type { InputReader as TextLineInputReader } from '@/core/text/line/input-reader.js';

/**
 * Shared sandbox-backed readers for text tool inputs.
 */
export class Environment {
  public readonly collector: TextInputCollector;

  public readonly lines: TextLineInputReader;

  public readonly resolver: PermissionCheckingReadTargetResolver;

  public readonly stream: BufferedStreamReader;

  /**
   * Builds one buffered stream reader and its line and collected readers.
   */
  public constructor() {
    const stream: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    const resolver: PermissionCheckingReadTargetResolver = new PermissionCheckingReadTargetResolver();
    const opener = new SandboxTextInputOpener(resolver, stream);
    this.collector = new CollectingTextInputReader(opener, stream);
    this.lines = new LineStreamTextInputReader(opener, stream);
    this.resolver = resolver;
    this.stream = stream;
  }
}
