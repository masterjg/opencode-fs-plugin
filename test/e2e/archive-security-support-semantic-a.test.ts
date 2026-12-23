import * as support from './archive-security-support-api.js';
import {
  dirLinkTest,
  stripAncestorTest,
  symlinkCollisionTest,
  zipDefaultsTest,
} from './archive-security-support-semantic-a-actions.js';
import {
  duplicateDirModeTest,
  unreadableDirTest,
} from './archive-security-support-semantic-a-dir-actions.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

support.defineArchiveTests([
  [
    'final semantic hardening',
    'rejects a tar symlink ancestor after strip-components canonicalization',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await stripAncestorTest(fixture),
  ],
  [
    'final semantic hardening',
    'rejects canonical and duplicate archive symlink collisions',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await symlinkCollisionTest(fixture),
  ],
  [
    'final semantic hardening',
    'applies safe ZIP defaults when Unix mode bits are absent',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await zipDefaultsTest(fixture),
  ],
  [
    'final semantic hardening',
    'applies only the last duplicate directory mode',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await duplicateDirModeTest(fixture),
  ],
  [
    'final semantic hardening',
    'updates an existing unreadable directory mode',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await unreadableDirTest(fixture),
  ],
  [
    'final semantic hardening',
    'never chmods a symlink target through the directory helper',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await dirLinkTest(fixture),
  ],
]);
