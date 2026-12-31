# Install

Run from the project root (the directory containing `opencode.jsonc`):

```bash
npm install opencode-fs-plugin
mkdir -p "$HOME/.config/opencode/skills"
ln -sfn "$(pwd)/node_modules/opencode-fs-plugin/skills/filesystem" \
  "$HOME/.config/opencode/skills/filesystem"
```

Add the installed package to `plugins` in `opencode.jsonc`:

```jsonc
{
  "plugins": ["./node_modules/opencode-fs-plugin"]
}
```

`plugins` paths resolve from the config file; when using the global
`~/.config/opencode/opencode.jsonc`, use the absolute path instead.
