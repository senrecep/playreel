# gdUnit4

The template tests its rules with one plain script. When a project has many units to test, add gdUnit4. Version 6.2.3 was run on
Godot 4.8.

```
git clone --depth 1 --branch v6.2.3 https://github.com/godot-gdunit-labs/gdUnit4 gdunit4
cp -R gdunit4/addons my-game/
godot --headless --path my-game --import
godot --headless --path my-game -s res://addons/gdUnit4/bin/GdUnitCmdTool.gd --ignoreHeadlessMode -a res://test
```

```gdscript
extends GdUnitTestSuite

const Sim := preload("res://sim.gd")

func test_idle_player_never_wins() -> void:
	var sim := Sim.new(3)
	sim.step(0.0, true)
	while sim.phase == Sim.Phase.PLAYING:
		sim.step(0.0, false)
	assert_int(sim.phase).is_equal(Sim.Phase.LOST)
```

- Without `--ignoreHeadlessMode` it refuses to run headless. Tests that need real input events do not work headless.
- It writes `reports/`. Ignore that folder in git.
- Its exit code is correct: 0 when all tests pass.
