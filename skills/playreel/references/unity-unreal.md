# Unity and Unreal

Nothing on this page was run while the skill was written. It says where to start, and the engine's own
documentation has the last word.

**Unity.** Work with C# scripts and tests: `Unity -batchmode -projectPath <path> -runTests -testResults results.xml
-logFile -` gives a log you can read. Leave out `-quit`, which ends Unity before the tests do, and check that `results.xml` is there. Check the terms of Unity Personal on Unity's site before you name an income limit.
To work in the open editor there are two ways. Both can run any C# in it, so use a copy or a branch.

- Unity 6 or newer: [Unity's command line tool](https://docs.unity.com/en-us/unity-cli). `brew install --cask unity-cli` or
  `winget install Unity.CLI`, the person signs in with `unity auth login`, then `unity pipeline install` in the project and
  `unity mcp configure claude`. It sends usage data: run `unity analytics opt-out` and set
  `DO_NOT_TRACK=1`. Crash reports have [their own switch](https://docs.unity.com/en-us/unity-cli/data-collection-privacy-controls/turn-off-data-collection).
- Unity 2021.3 or newer: [unity-mcp](https://github.com/CoplayDev/unity-mcp) 10.3.0 (MIT), with Python 3.10 and uv. Add this address in
  the Package Manager: `https://github.com/CoplayDev/unity-mcp.git?path=/MCPForUnity#aa5fc638d623f56178d50329d9ad8c541a57fe66`.
  Set `DISABLE_TELEMETRY=true` for the editor and the server.

**Unreal.** Use the [MCP server](https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor) that Epic ships with the
engine. In 5.9 the server is on. Enable the plugin All Toolsets, or the agent finds almost no tools, and restart the editor.
In 5.8 enable both plugins and run `ModelContextProtocol.StartServer` in the console. Then
`ModelContextProtocol.GenerateClientConfig ClaudeCode` writes the settings. It listens on port 8000 of this machine without a password, and
`ModelContextProtocol.EnableAnalytics` is on until you switch it off. Expect a large install, about 100 GB with the project, and a real graphics card. Check the royalty and seat price on Epic's site before you
name them.

The habits of this skill set still apply. Keep the rules of the game apart from the engine, drive the game by script,
capture frames, look at them, and record every asset.

For more depth on one engine, take the matching skills from `awesome-gamedev-agent-skills`, linked in `tool-list.md`.
