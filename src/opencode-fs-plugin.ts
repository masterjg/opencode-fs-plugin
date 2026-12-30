import { OpencodePlugin } from '@/plugin/opencode-plugin.js';
import { Plugin } from '@opencode/plugin';

/**
 * OpenCode plugin definition for the filesystem tool suite.
 * @public
 */
const opencodeFsPlugin = Plugin.define(new OpencodePlugin());

export default opencodeFsPlugin;
