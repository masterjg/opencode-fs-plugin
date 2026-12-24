import * as support from './archive-security-support-api.js';

support.defineEncodedArchiveTests(`
[{"group":"final review hardening","name":"refuses an archive symlink entry over an existing destination",\
"steps":[["cpio","symlink.cpio",[{"name":"link","mode":41471,"target":"target"}]],["mkdir","out"],\
["write","out/link","keep"],["refuse","cpio",[{"archive":"symlink.cpio","directory":"out",\
"mode":"extract"},"archive"]],["expectFile","out/link","keep"],["expectLink","out/link",false]]},\
{"group":"final review hardening","name":"emits safe cpio names for nested and external sources",\
"steps":[["mkdir","dir/sub"],["write","dir/sub/file","nested"],["cpioNames","nested.cpio",[["dir/sub"],\
"dir/sub\\ndir/sub/file\\n"]],["run","cpio",{"archive":"nested.cpio","directory":"out","mode":"extract"}],\
["expectFile","out/dir/sub/file","nested"],["cpioNames","external.cpio",[[{"$outsideFile":true}],\
"target.txt\\n"]],["run","cpio",{"archive":"external.cpio","directory":"external-out","mode":"extract"}],\
["expectFile","external-out/target.txt","outside-original"],["cpioNames","unsafe.cpio",\
[[{"$relativeOutside":true}],"target.txt\\n"]]]},{"group":"final review hardening","name":"validates cpio \
hex field boundaries","steps":[["hexFieldCheck"]]},{"group":"final review hardening","name":"aborts \
archive list collection, diff planning, and pipe stages","steps":[["write","a","a"],["write","b","b"],\
["run","tar",{"archive":"list.tar","mode":"create","paths":["a","b"]}],["run","zip",{"archive":"list.zip",\
"paths":["a","b"]}],["abort"],["interrupted","tar",{"archive":"list.tar","mode":"list"}],["midListAbort"],\
["interrupted","unzip",{"archive":"list.zip","mode":"list"}],["mkdir","left"],["mkdir","right"],["write",\
"left/f","x"],["write","right/f","x"],["interrupted","diff",{"left":"left","recursive":true,\
"right":"right"}],["interrupted","pipe",{"input":"x\\n","output":"pipe-out","stages":[{"tool":"rev"}]}],\
["expectMissing","pipe-out"]]},{"group":"final review hardening","name":"preserves empty pipe output for \
a non-Buffer stage result","steps":[["malformedPipe"]]}]
`);
