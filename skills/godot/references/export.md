# Export

This page comes from Godot's documentation. No export was run while it was written.

1. Install the export templates for exactly your Godot version: in the editor, Editor, Manage Export Templates. They are
   about 1 GB, so ask first.
2. Create `export_presets.cfg` once in the editor, under Project, Export. Its preset names are the names the command line needs.
3. Export:

```
godot --headless --path my-game --export-release "Web" build/web/index.html
godot --headless --path my-game --export-release "Windows Desktop" build/windows/game.exe
```

- The folder must exist. The preset name must match exactly.
- Read the log. A failed export can still leave a file behind.
- Godot skips a folder that holds an empty file named `.gdignore`. `godot-check.mjs` writes one into `shots/` and `node_modules/`. Run it once
  more after `npm install`.
- **Web:** name the file `index.html`, and leave thread support off. itch.io and most hosts then need no special headers.
  Serve the folder over HTTP to test it: opening the file directly does not work.
- **macOS and Windows:** without a signature the system warns the player. Signing needs the person's own certificate.
- **Android and iOS** need their SDKs and signing keys. Never commit a keystore or `export_credentials.cfg`.
