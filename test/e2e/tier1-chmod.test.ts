import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"chmod","cases":[{"input":{"changes":true,"mode":"600","paths":["alpha"]},"name":"changes modes \
recursively and by reference","tool":"chmod","expect":{"before":{"$before":0},"check":{"$check":0}}},\
{"input":{"mode":"u=rwx,go=rx","paths":["dir"],"recursive":true,"verbose":true},"name":"changes modes \
recursively","tool":"chmod","expect":{"before":{"$before":1},"check":{"$check":1}}},\
{"input":{"paths":["alpha"]},"name":"rejects a change without a mode or reference","tool":"chmod",\
"expect":{"before":{"$before":2},"error":"invalid"}},{"input":{"mode":"bad","paths":["alpha"]},\
"name":"rejects an invalid mode","tool":"chmod","expect":{"before":{"$before":3},"error":"invalid"}},\
{"input":{"paths":["dir/b"],"reference":"alpha"},"name":"changes modes by reference","tool":"chmod",\
"expect":{"before":{"$before":4},"check":{"$check":2}}}]}
`;

const HOOKS: string = `
{"before":[{"entries":{"alpha":"x"}},{"entries":{"dir":null,"dir/b":"x"}},{"entries":{"alpha":"x"}},\
{"entries":{"alpha":"x"}},{"entries":{"alpha":"x","dir":null,"dir/b":"x"},"chmod":{"alpha":384}}],\
"check":[{"mode":["alpha",384]},{"mode":["dir/b",493]},{"mode":["dir/b",384]}]}
`;

defineDecodedSuite(Q1, HOOKS);
