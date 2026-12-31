# Install

```bash
CONFIG="$(opencode debug paths config)"
CACHE="$(opencode debug paths cache)"
opencode plugin add opencode-fs-plugin
mkdir -p "$CONFIG/skills"
ln -sfn --relative "$CACHE/packages/opencode-fs-plugin/node_modules/opencode-fs-plugin/skills/filesystem" \
  "$CONFIG/skills/filesystem"
```
