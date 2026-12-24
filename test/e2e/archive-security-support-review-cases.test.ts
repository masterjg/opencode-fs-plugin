import * as support from './archive-security-support-api.js';

support.defineEncodedArchiveTests(`
[{"group":"final review hardening","name":"plans every tar extraction target before writing",\
"steps":[["write","a","a"],["write","b","b"],["run","tar",{"mode":"create","archive":"two.tar",\
"paths":["a","b"]}],["preflight","tar",[{"mode":"extract","archive":"two.tar","directory":"out"},\
"fs_tar"]],["expectMissing","out/a"],["expectMissing","out/b"]]},{"group":"final review hardening",\
"name":"plans every zip extraction target before writing","steps":[["write","a","a"],["write","b","b"],\
["run","zip",{"archive":"two.zip","paths":["a","b"]}],["preflight","unzip",[{"archive":"two.zip",\
"directory":"out"},"fs_unzip"]],["expectMissing","out/a"],["expectMissing","out/b"]]},{"group":"final \
review hardening","name":"plans every cpio extraction target before writing","steps":[["write","a","a"],\
["write","b","b"],["run","cpio",{"mode":"create","archive":"two.cpio","paths":["a","b"]}],["preflight",\
"cpio",[{"mode":"extract","archive":"two.cpio","directory":"out"},"fs_cpio"]],["expectMissing","out/a"],\
["expectMissing","out/b"]]},{"group":"final review hardening","name":"plans every ar extraction target \
before writing","steps":[["write","a","a"],["write","b","b"],["run","ar",{"mode":"create",\
"archive":"two.a","paths":["a","b"]}],["preflight","ar",[{"mode":"extract","archive":"two.a",\
"directory":"out"},"fs_ar"]],["expectMissing","out/a"],["expectMissing","out/b"]]},{"group":"final review \
hardening","name":"refuses a tar file destination final symlink","steps":[["run","tar",{"mode":"create",\
"archive":"file.tar","input":"x","member":"file"}],["mkdir","out"],["symlink","out/file",\
{"$outsideFile":true}],["refuse","tar",[{"mode":"extract","archive":"file.tar","directory":"out"},\
"archive"]],["expectNoRequest","out/file"],["expectOutsideOriginal"],["expectLink","out/file",true],\
["expectReadDir",{"$outside":""},["target.txt"]]]},{"group":"final review hardening","name":"refuses a \
zip file destination final symlink","steps":[["run","zip",{"archive":"file.zip","input":"x",\
"member":"file"}],["mkdir","out"],["symlink","out/file",{"$outsideFile":true}],["refuse","unzip",\
[{"archive":"file.zip","directory":"out"},"archive"]],["expectNoRequest","out/file"],\
["expectOutsideOriginal"],["expectLink","out/file",true],["expectReadDir",{"$outside":""},\
["target.txt"]]]},{"group":"final review hardening","name":"refuses a cpio file destination final \
symlink","steps":[["run","cpio",{"mode":"create","archive":"file.cpio","input":"x","member":"file"}],\
["mkdir","out"],["symlink","out/file",{"$outsideFile":true}],["refuse","cpio",[{"mode":"extract",\
"archive":"file.cpio","directory":"out"},"archive"]],["expectNoRequest","out/file"],\
["expectOutsideOriginal"],["expectLink","out/file",true],["expectReadDir",{"$outside":""},\
["target.txt"]]]},{"group":"final review hardening","name":"refuses a ar file destination final symlink",\
"steps":[["write","source","x"],["run","ar",{"mode":"create","archive":"file.a","paths":["source"]}],\
["mkdir","out"],["symlink","out/source",{"$outsideFile":true}],["refuse","ar",[{"mode":"extract",\
"archive":"file.a","directory":"out"},"archive"]],["expectNoRequest","out/source"],\
["expectOutsideOriginal"],["expectLink","out/source",true],["expectReadDir",{"$outside":""},\
["target.txt"]]]},{"group":"final review hardening","name":"refuses a tar directory destination final \
symlink","steps":[["mkdir","dir"],["run","tar",{"mode":"create","archive":"dir.tar","paths":["dir"]}],\
["trap","dir",{"$outside":""}],["refuse","tar",[{"mode":"extract","archive":"dir.tar","directory":"out"},\
"archive"]],["expectLink","out/dir",true],["expectOutsideOriginal"]]},{"group":"final review hardening",\
"name":"refuses a zip directory destination final symlink","steps":[["mkdir","dir"],["run","zip",\
{"archive":"dir.zip","paths":["dir"]}],["trap","dir",{"$outside":""}],["refuse","unzip",\
[{"archive":"dir.zip","directory":"out"},"archive"]],["expectLink","out/dir",true],\
["expectOutsideOriginal"]]},{"group":"final review hardening","name":"refuses a cpio directory \
destination final symlink","steps":[["mkdir","dir"],["run","cpio",{"mode":"create","archive":"dir.cpio",\
"paths":["dir"]}],["trap","dir",{"$outside":""}],["refuse","cpio",[{"mode":"extract","archive":"dir.cpio",\
"directory":"out"},"archive"]],["expectLink","out/dir",true],["expectOutsideOriginal"]]},{"group":"final \
review hardening","name":"strips setuid/setgid on tar extraction","steps":[["write","setuid",\
"#!/bin/sh\\n"],["chmod","setuid",3565],["expectSpecial","setuid",3072],["run","tar",{"mode":"create",\
"archive":"mode.tar","paths":["setuid"]}],["run","tar",{"mode":"extract","archive":"mode.tar",\
"directory":"out"}],["expectSpecial","out/setuid",0],["expectFile","out/setuid","#!/bin/sh\\n"]]},\
{"group":"final review hardening","name":"strips setuid/setgid on zip extraction","steps":[["write",\
"setuid","#!/bin/sh\\n"],["chmod","setuid",3565],["expectSpecial","setuid",3072],["run","zip",\
{"archive":"mode.zip","paths":["setuid"]}],["run","unzip",{"archive":"mode.zip","directory":"out"}],\
["expectSpecial","out/setuid",0],["expectFile","out/setuid","#!/bin/sh\\n"]]},{"group":"final review \
hardening","name":"strips setuid/setgid on cpio extraction","steps":[["write","setuid","#!/bin/sh\\n"],\
["chmod","setuid",3565],["expectSpecial","setuid",3072],["run","cpio",{"mode":"create",\
"archive":"mode.cpio","paths":["setuid"]}],["run","cpio",{"mode":"extract","archive":"mode.cpio",\
"directory":"out"}],["expectSpecial","out/setuid",0],["expectFile","out/setuid","#!/bin/sh\\n"]]},\
{"group":"final review hardening","name":"strips setuid/setgid on ar extraction","steps":[["write",\
"setuid","#!/bin/sh\\n"],["chmod","setuid",3565],["expectSpecial","setuid",3072],["run","ar",\
{"mode":"create","archive":"mode.a","paths":["setuid"]}],["run","ar",{"mode":"extract","archive":"mode.a",\
"directory":"out"}],["expectSpecial","out/setuid",0],["expectFile","out/setuid","#!/bin/sh\\n"]]}]
`);
