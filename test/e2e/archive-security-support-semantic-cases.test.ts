import * as support from './archive-security-support-api.js';

support.defineEncodedArchiveTests(`
[{"group":"final semantic hardening","name":"rejects tar members beneath an archive-created symlink",\
"steps":[["encoded","tar",["symlink.tar",[{"name":"link","mode":41471,"target":"sub"},{"name":"link/file",\
"mode":33188,"data":"pwned"}]]],["trap","sub",{"$outside":""}],["refuse","tar",[{"mode":"extract",\
"archive":"symlink.tar","directory":"out"},"archive"]],["expectMissing","out/link"],["expectMissing",\
{"$outside":"pwn"}],["expectFile",{"$outside":"target.txt"},"outside-original"]]},{"group":"final \
semantic hardening","name":"rejects zip members beneath an archive-created symlink","steps":[["encoded",\
"zip",["symlink.zip",[{"name":"link","mode":41471,"target":"sub"},{"name":"link/file","mode":33188,\
"data":"pwned"}]]],["trap","sub",{"$outside":""}],["refuse","unzip",[{"archive":"symlink.zip",\
"directory":"out"},"archive"]],["expectMissing","out/link"],["expectMissing",{"$outside":"pwn"}],\
["expectFile",{"$outside":"target.txt"},"outside-original"]]},{"group":"final semantic hardening",\
"name":"rejects cpio members beneath an archive-created symlink","steps":[["encoded","cpio",\
["symlink.cpio",[{"name":"link","mode":41471,"target":"sub"},{"name":"link/file","mode":33188,\
"data":"pwned"}]]],["trap","sub",{"$outside":""}],["refuse","cpio",[{"mode":"extract",\
"archive":"symlink.cpio","directory":"out"},"archive"]],["expectMissing","out/link"],["expectMissing",\
{"$outside":"pwn"}],["expectFile",{"$outside":"target.txt"},"outside-original"]]},{"group":"final \
semantic hardening","name":"applies private and sticky directory modes on tar extraction",\
"steps":[["mkdir","src/private"],["mkdir","src/sticky"],["write","src/private/only-owner","x"],["write",\
"src/sticky/shared","x"],["chmod","src/private",448],["chmod","src/sticky",1023],["run","tar",\
{"mode":"create","archive":"modes.tar","paths":["src"]}],["run","tar",{"mode":"extract",\
"archive":"modes.tar","directory":"out"}],["expectMode","out/src/private",448],["expectMode",\
"out/src/sticky",1005],["expectFile","out/src/private/only-owner","x"],["expectFile",\
"out/src/sticky/shared","x"]]},{"group":"final semantic hardening","name":"applies private and sticky \
directory modes on zip extraction","steps":[["mkdir","src/private"],["mkdir","src/sticky"],["write",\
"src/private/only-owner","x"],["write","src/sticky/shared","x"],["chmod","src/private",448],["chmod",\
"src/sticky",1023],["run","zip",{"archive":"modes.zip","paths":["src"]}],["run","unzip",\
{"archive":"modes.zip","directory":"out"}],["expectMode","out/src/private",448],["expectMode",\
"out/src/sticky",1005],["expectFile","out/src/private/only-owner","x"],["expectFile",\
"out/src/sticky/shared","x"]]},{"group":"final semantic hardening","name":"applies private and sticky \
directory modes on cpio extraction","steps":[["mkdir","src/private"],["mkdir","src/sticky"],["write",\
"src/private/only-owner","x"],["write","src/sticky/shared","x"],["chmod","src/private",448],["chmod",\
"src/sticky",1023],["run","cpio",{"mode":"create","archive":"modes.cpio","paths":["src"]}],["run","cpio",\
{"mode":"extract","archive":"modes.cpio","directory":"out"}],["expectMode","out/src/private",448],\
["expectMode","out/src/sticky",1005],["expectFile","out/src/private/only-owner","x"],["expectFile",\
"out/src/sticky/shared","x"]]}]
`);
