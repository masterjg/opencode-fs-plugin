import * as support from './archive-security-support-api.js';
import {
  abortArchiveTest,
  cpioNamesTest,
} from './archive-security-support-review-actions.js';
import {
  hexFieldTest,
  malformedPipeTest,
  symlinkExistsTest,
} from './archive-security-support-review-extra-actions.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

support.defineArchiveTests([
  [
    'final review hardening',
    'refuses an archive symlink entry over an existing destination',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await symlinkExistsTest(fixture),
  ],
  [
    'final review hardening',
    'emits safe cpio names for nested and external sources',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await cpioNamesTest(fixture),
  ],
  [
    'final review hardening',
    'validates cpio hex field boundaries',
    async (): Promise<void> => await hexFieldTest(),
  ],
  [
    'final review hardening',
    'aborts archive list collection, diff planning, and pipe stages',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await abortArchiveTest(fixture),
  ],
  [
    'final review hardening',
    'preserves empty pipe output for a non-Buffer stage result',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await malformedPipeTest(fixture),
  ],
]);
