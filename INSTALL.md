# Install

```sh
opencode plugin add opencode-fs-plugin
mkdir -p "$(opencode debug paths config)/skills"
ln -sfn \
  "$(opencode debug paths cache)/packages/opencode-fs-plugin/node_modules/opencode-fs-plugin/skills/filesystem" \
  "$(opencode debug paths config)/skills/filesystem"
```
