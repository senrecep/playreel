# Unity and Unreal

Nothing on this page was run while the skill was written. It says where to start, and the engine's own
documentation has the last word.

**Unity.** Use Unity's own command line tool, its Pipeline package and its agent plugin. They need Unity 6 or
newer. For an older editor, `CoplayDev/unity-mcp` is the common choice. Work with C# scripts and tests: `Unity
-batchmode -quit -projectPath <path> -runTests -testResults results.xml -logFile -` gives a log you can read.
Check the terms of Unity Personal on Unity's site before you name an income limit.

**Unreal.** Use the MCP server and agent plugin that Epic ships with the engine. Expect a large install, about
100 GB with the project, and a real graphics card. Check the royalty and seat price on Epic's site before you
name them.

The habits of this skill set still apply. Keep the rules of the game apart from the engine, drive the game by script,
capture frames, look at them, and record every asset.

For more depth on one engine, take the matching skills from `awesome-gamedev-agent-skills`, linked in `stack.md`.
