import * as support from './archive-security-support-api.js';

support.defineEncodedArchiveTests(`
[{"group":"final symlink output writes","name":"gates tee and writes the canonical target only when \
external is allowed","steps":[["symlink","tee-link",{"$outsideFile":true}],["untouched","tee",\
{"content":"pwned","paths":["tee-link"]}],["run","tee",{"content":"pwned","paths":["tee-link"]}],\
["expectFile",{"$outsideFile":true},"pwned"],["expectLink","tee-link"],["expectRequested","fs_tee",\
{"$outsideFile":true}]]},{"group":"final symlink output writes","name":"gates gzip and gunzip outputs \
through a symlink","steps":[["write","gzin","hello"],["gzipFile","packed.gz","hello"],["symlink",\
"gzin.gz",{"$outsideFile":true}],["symlink","packed",{"$outsideFile":true}],["allUntouched",[["gzip",\
{"paths":["gzin"]}],["gunzip",{"paths":["packed.gz"]}]]]]},{"group":"final symlink output writes",\
"name":"gates split, dd and pipe output through a symlink","steps":[["write","data","hello"],["symlink",\
"xaa",{"$outsideFile":true}],["symlink","dd-out",{"$outsideFile":true}],["symlink","pipe-out",\
{"$outsideFile":true}],["untouched","split",{"bytes":10,"input":"data","prefix":"x"}],["expectExists",\
"xaa"],["allUntouched",[["dd",{"input":"data","output":"dd-out"}],["pipe",{"input":"hello\\n",\
"output":"pipe-out","stages":[{"tool":"rev"}]}]]]]},{"group":"final symlink output writes","name":"writes \
an allowed pipe output with append and rejects a directory sink","steps":[["write","out.txt","a"],["run",\
"pipe",{"append":true,"input":"b\\n","output":"out.txt","stages":[{"tool":"rev"}]}],["expectFile",\
"out.txt","ab\\n"],["refuse","tee",[{"content":"x","paths":["."]},"not-file"]]]},{"group":"final symlink \
output writes","name":"streams to an output and wraps a failing stream","steps":[["streamCheck"]]},\
{"group":"final symlink output writes","name":"gates tar create through an external archive symlink",\
"steps":[["symlink","archive-link",{"$outsideFile":true}],["untouched","tar",{"mode":"create",\
"archive":"archive-link","input":"x","member":"member"}]]},{"group":"final symlink output writes",\
"name":"gates zip create through an external archive symlink","steps":[["symlink","archive-link",\
{"$outsideFile":true}],["untouched","zip",{"archive":"archive-link","input":"x","member":"member"}]]},\
{"group":"final symlink output writes","name":"gates cpio create through an external archive symlink",\
"steps":[["symlink","archive-link",{"$outsideFile":true}],["untouched","cpio",{"mode":"create",\
"archive":"archive-link","input":"x","member":"member"}]]},{"group":"final symlink output writes",\
"name":"gates ar create through an external archive symlink","steps":[["write","member.txt","x"],\
["symlink","archive-link",{"$outsideFile":true}],["untouched","ar",{"mode":"create",\
"archive":"archive-link","paths":["member.txt"]}]]}]
`);
