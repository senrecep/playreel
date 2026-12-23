## Plays the real game through real input actions while --write-movie saves the frames:
## the title, some play, the end of a game the bot wins, the end of one it loses, and the restart.
extends SceneTree

const Sim := preload("res://sim.gd")
const Bot := preload("res://test/bot.gd")
const FRAMES := 420

var _frame := 0
var _tick := ColorRect.new()


func _initialize() -> void:
	change_scene_to_file("res://main.tscn")
	# A corner that changes in every frame. Two equal frames then prove that Godot saved an old picture.
	var layer := CanvasLayer.new()
	layer.layer = 128
	_tick.size = Vector2(4, 4)
	layer.add_child(_tick)
	root.add_child(layer)


func _process(_delta: float) -> bool:
	_frame += 1
	_tick.color = Color(0.1, 0.1, 0.1) if _frame % 2 else Color(0.2, 0.2, 0.2)
	if not DisplayServer.window_can_draw():
		RenderingServer.force_draw() # a covered window is not drawn, and the movie would repeat its last picture
	if current_scene == null:
		return false
	match _frame:
		2: current_scene.sim.restart(1)
		150: _jump(current_scene.sim, Sim.Phase.WON, 2.0)
		270: _jump(current_scene.sim, Sim.Phase.LOST, 2.0)
	_hold(&"ui_accept", (_frame >= 45 and _frame < 49) or (_frame >= 390 and _frame < 394))
	return _frame >= FRAMES


## One choice for each step of the rules, as in _jump(), so the jump and the live play give the same game.
func _physics_process(_delta: float) -> bool:
	if current_scene != null:
		var move := Bot.choose(current_scene.sim)
		_hold(&"ui_left", move < 0.0)
		_hold(&"ui_right", move > 0.0)
	return false


## Finds a game in which the bot reaches this end, and puts the running game some seconds before it.
func _jump(sim: Sim, end: Sim.Phase, seconds_before: float) -> void:
	for game_seed in range(1, 201):
		var whole := Sim.new(game_seed)
		_play(whole, 600.0)
		if whole.phase == end:
			sim.restart(game_seed)
			_play(sim, whole.time - seconds_before)
			sim.events.clear() # or every skipped sound plays at once
			return
	printerr("FAILED: the bot never reached ", Sim.Phase.keys()[end], " in 200 games")


func _play(sim: Sim, until: float) -> void:
	sim.step(0.0, true)
	while sim.phase == Sim.Phase.PLAYING and sim.time < until:
		sim.step(Bot.choose(sim), false)


func _hold(action: StringName, pressed: bool) -> void:
	if pressed:
		Input.action_press(action)
	else:
		Input.action_release(action)
