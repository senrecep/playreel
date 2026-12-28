## Runs the real scene at 144 pictures a second and measures how evenly the player and a rock move. Run it through scripts/godot-check.mjs.
## The capture goes in whole steps of the rules and never shows this fault.
extends SceneTree

const RATE := 144.0

var _frame := 0
var _was := {}
var _speeds := {}


func _initialize() -> void:
	change_scene_to_file("res://main.tscn")
	Engine.max_fps = int(RATE)


func _process(delta: float) -> bool:
	_frame += 1
	if current_scene == null:
		return false
	var sim: RefCounted = current_scene.sim
	if _frame == 3:
		sim.restart(1)
		Input.action_press(&"ui_accept")
	Input.action_press(&"ui_left" if sim.time < 0.9 else &"ui_right")
	if sim.time >= 0.9:
		Input.action_release(&"ui_left")
	if sim.time > 1.1 and sim.time < 1.8:
		var rock: Vector2 = sim.rocks[0]
		for row: Array in [["steps", sim.player.x], ["drawn", current_scene.shown(&"player", sim.player).x], ["rock", current_scene.shown(rock.x, rock).y]]:
			if _was.has(row[0]):
				_speeds.get_or_add(row[0], []).append((row[1] - _was[row[0]]) / delta)
			_was[row[0]] = row[1]
	if sim.time < 1.8:
		return false
	_judge()
	return true


## How much the speed differs from one picture to the next, as a share of it.
func _tremble(speeds: Array) -> float:
	var apart := 0.0
	var all := 0.0
	for i in range(1, speeds.size()):
		apart += absf(speeds[i] - speeds[i - 1])
		all += speeds[i]
	return snappedf(apart / all, 0.001)


func _judge() -> void:
	var found := {}
	for key: String in _speeds:
		found[key] = _tremble(_speeds[key])
	print("BALANCE ", JSON.stringify({"pictures": _speeds["drawn"].size(), "tremble": found}))
	if found["steps"] < 0.1:
		printerr("FAILED: this measures nothing, the steps as they are move evenly: ", found["steps"])
	for key: String in ["drawn", "rock"]:
		if found[key] > 0.05:
			printerr("FAILED: at %d pictures a second the %s moves unevenly: %s" % [RATE, key, found[key]])
