import { OpencodePlugin } from './plugin/opencode-plugin.js';
import { Plugin } from '@opencode/plugin';

/** OpenCode plugin definition for the filesystem tool suite. */
export default Plugin.define(new OpencodePlugin());
