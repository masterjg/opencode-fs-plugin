import * as fs from 'node:fs/promises';
import {
  arrayOf as arr,
  numberOf as num,
  stringOf as str,
} from '../values.js';
import { resolvePath as rp, writeAt as wa } from './archive-security-support-suite-resolve.js';
import { trap as archiveTrap } from './archive-security-support-fixture.js';
import { resolveBytes as bytes } from './archive-security-support-suite-bytes.js';
import type { Handler } from './archive-security-support-suite-model.js';

export const write: Handler = async (fx, [pt, dir]) => await wa(
  fx,
  pt,
  dir,
);
export const mkdir: Handler = async (fx, [dir]) => {
  await fs.mkdir(rp(fx, dir), { recursive: true });
};
export const symlink: Handler = async (fx, [pt, tgt]) => await fs.symlink(rp(fx, tgt), rp(fx, pt));
export const dirLink: Handler = async (fx, [pt, tgt]) => await fs.symlink(
  rp(fx, tgt),
  rp(fx, pt),
  'dir',
);
export const trap: Handler = async (fx, [nm, tgt]) => await archiveTrap(fx.root, [str(nm), rp(fx, tgt)]);
export const remove: Handler = async (fx, [tgt]) => await fs.rm(rp(fx, tgt), { force: true, recursive: true });
export const chmod: Handler = async (fx, [tgt, md]) => await fs.chmod(rp(fx, tgt), num(md));
export const repeat: Handler = async (fx, [pt, payload]) => {
  const [ct, nm] = arr(payload);
  await wa(
    fx,
    pt,
    str(ct).repeat(num(nm)),
  );
};
export const writeBytes: Handler = async (fx, [arg, spec]) => await wa(
  fx,
  arg,
  bytes(spec),
);
