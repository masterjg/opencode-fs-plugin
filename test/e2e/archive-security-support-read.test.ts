import * as support from './archive-security-support-api.js';

support.defineEncodedArchiveTests(`
[{"group":"archive read permission","name":"gates tar list and extract on the resolved archive target",\
"steps":[["run","tar",{"archive":"real.tar","input":"x","member":"file","mode":"create"}],\
["externalArchive","real.tar"],["deny","tar",[{"archive":"archive.tar","mode":"list"},"external"]],\
["deny","tar",[{"archive":"archive.tar","directory":"out","mode":"extract"},"external"]],["expectMissing",\
"out/file"]]},{"group":"archive read permission","name":"gates unzip list on the resolved archive target",\
"steps":[["run","zip",{"archive":"real.zip","input":"x","member":"file"}],["externalArchive","real.zip"],\
["deny","unzip",[{"archive":"archive.zip","mode":"list"},"external"]]]},{"group":"archive extraction \
escapes","name":"gates a tar extraction root symlink and a child symlink escape","steps":[["run","tar",\
{"mode":"create","archive":"case.tar","input":"x","member":"dir/file"}],["dirLink","out",{"$outside":""}],\
["deny","tar",[{"mode":"extract","archive":"case.tar","directory":"out"},"basic"]],["expectMissing",\
{"$outside":"dir/file"}],["remove","out"],["mkdir","out"],["dirLink","out/dir",{"$outside":""}],["deny",\
"tar",[{"mode":"extract","archive":"case.tar","directory":"out"},"external"]],["expectOutsideOriginal"],\
["expectMissing",{"$outside":"file"}]]},{"group":"archive extraction escapes","name":"gates a zip \
extraction root symlink and a child symlink escape","steps":[["run","zip",{"archive":"case.zip",\
"input":"x","member":"dir/file"}],["dirLink","out",{"$outside":""}],["deny","unzip",\
[{"archive":"case.zip","directory":"out"},"basic"]],["expectMissing",{"$outside":"dir/file"}],["remove",\
"out"],["mkdir","out"],["dirLink","out/dir",{"$outside":""}],["deny","unzip",[{"archive":"case.zip",\
"directory":"out"},"external"]],["expectOutsideOriginal"],["expectMissing",{"$outside":"file"}]]},\
{"group":"archive extraction escapes","name":"gates a cpio extraction root symlink and a child symlink \
escape","steps":[["run","cpio",{"mode":"create","archive":"case.cpio","input":"x","member":"dir/file"}],\
["dirLink","out",{"$outside":""}],["deny","cpio",[{"mode":"extract","archive":"case.cpio",\
"directory":"out"},"basic"]],["expectMissing",{"$outside":"dir/file"}],["remove","out"],["mkdir","out"],\
["dirLink","out/dir",{"$outside":""}],["deny","cpio",[{"mode":"extract","archive":"case.cpio",\
"directory":"out"},"external"]],["expectOutsideOriginal"],["expectMissing",{"$outside":"file"}]]},\
{"group":"archive extraction escapes","name":"rejects a child symlink that leaves the extraction root but \
stays in the sandbox","steps":[["run","cpio",{"archive":"inside.cpio","input":"x","member":"dir/file",\
"mode":"create"}],["mkdir","inside-target"],["trap","dir",{"$root":"inside-target"}],["refuse","cpio",\
[{"archive":"inside.cpio","directory":"out","mode":"extract"},"archive"]],["expectMissing",\
"inside-target/file"]]},{"group":"archive extraction escapes","name":"rejects absolute and traversing \
cpio symlink targets before writing beneath them","steps":[["cpio","absolute.cpio",[{"name":"link",\
"mode":41471,"target":{"$outside":"pwn"}},{"name":"link/pwn","mode":33188,"data":"pwned"}]],["cpio",\
"traverse.cpio",[{"name":"link","mode":41471,"target":"../../pwn"},{"name":"link/pwn","mode":33188,\
"data":"pwned"}]],["cpio","empty-link.cpio",[{"name":"link","mode":41471,"target":""},{"name":"link/pwn",\
"mode":33188,"data":"pwned"}]],["refuse","cpio",[{"archive":"empty-link.cpio","directory":"out",\
"mode":"extract"},"archive"]],["expectMissing","out/link"],["refuse","cpio",[{"archive":"absolute.cpio",\
"directory":"out","mode":"extract"},"archive"]],["expectMissing",{"$outside":"pwn"}],["refuse","cpio",\
[{"archive":"traverse.cpio","directory":"out","mode":"extract"},"archive"]],["expectMissing",\
{"$outside":"pwn"}]]},{"group":"archive extraction escapes","name":"gates an ar extraction root symlink \
and a child symlink escape","steps":[["ar","case.a",["dir/file","x"]],["dirLink","out",{"$outside":""}],\
["deny","ar",[{"mode":"extract","archive":"case.a","directory":"out"},"basic"]],["expectMissing",\
{"$outside":"dir/file"}],["remove","out"],["mkdir","out"],["dirLink","out/dir",{"$outside":""}],["deny",\
"ar",[{"mode":"extract","archive":"case.a","directory":"out"},"external"]],["expectOutsideOriginal"],\
["expectMissing",{"$outside":"file"}]]},{"group":"symlink read permission","name":"gates grep on the \
resolved external file before reading","steps":[["symlink","secret",{"$outsideFile":true}],["untouched",\
"grep",{"paths":["secret"],"pattern":"outside"}],["run","grep",{"paths":["secret"],"pattern":"outside"}],\
["expectStdout","outside-original"],["expectRequested","fs_grep",{"$outsideFile":true}]]},\
{"group":"symlink read permission","name":"gates diff on resolved file symlinks and recursive symlink \
children","steps":[["write","local","local\\n"],["symlink","secret",{"$outsideFile":true}],["deny","diff",\
[{"left":"secret","right":"local"},"external"]],["mkdir","left"],["mkdir","right"],["symlink",\
"left/secret",{"$outsideFile":true}],["write","right/secret","different\\n"],["deny","diff",\
[{"left":"left","recursive":true,"right":"right"},"external"]],["expectOutsideOriginal"],["write",\
"target","same\\n"],["remove","left/secret"],["symlink","left/secret",{"$root":"target"}],["write",\
"right/secret","same\\n"],["run","diff",{"left":"left","recursive":true,"right":"right"}],["expectExit",\
0]]}]
`);
