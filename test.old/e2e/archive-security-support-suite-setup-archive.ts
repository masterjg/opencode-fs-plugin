import { arArchive, gzipText } from './archive-security-support-encode.js';
import {
  arrayOf as arr,
  numberOf as num,
  stringOf as str,
} from '../values.js';
import { externalArchive as extArchive, writeArchive as writeA } from './archive-security-support-fixture.js';
import { writeCpio, writeEncoded } from './archive-security-support-ops.js';
import type { FormatLabel } from './archive-security-support-model.js';
import type { Handler } from './archive-security-support-suite-model.js';
import { resolveMembers as mems } from './archive-security-support-suite-resolve.js';
import { tarModeArchive } from './archive-security-support-tarzip.js';

const formatOf = function formatOf(value: unknown): FormatLabel {
  const label: string = str(value);
  if (label === 'ar' || label === 'cpio' || label === 'tar' || label === 'zip') {
    return label;
  }
  throw new TypeError(`unknown archive format: ${label}`);
};

export const externalArchive: Handler = async (fx, [arg]) => await extArchive(
  fx.root,
  fx.outside,
  str(arg),
);
export const cpio: Handler = async (fx, [arg, md]) => await writeCpio(fx.root, [str(arg), mems(fx, md)]);
export const encoded: Handler = async (fx, [lbl, payload]) => {
  const items: readonly unknown[] = arr(payload);
  const [arg, md] = items;
  await writeEncoded(fx.root, [
    formatOf(lbl),
    str(arg),
    mems(fx, md),
  ]);
};
export const ar: Handler = async (fx, [arg, payload]) => {
  const [nm, dir]: readonly unknown[] = arr(payload);
  await writeA(fx.root, [str(arg), arArchive(str(nm), Buffer.from(str(dir)))]);
};
export const tarModes: Handler = async (fx, [arg, modes]) => {
  const values: readonly number[] = arr(modes).map((md: unknown): number => num(md));
  await writeA(fx.root, [str(arg), tarModeArchive(values)]);
};
export const gzipFile: Handler = async (fx, [pt, tgt]) => await writeA(
  fx.root,
  [str(pt), await gzipText(str(tgt))],
);
