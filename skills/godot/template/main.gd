## Draws the rules in sim.gd and feeds them input. Replace the circles with sprites later.
extends Node2D

const Sim := preload("res://sim.gd")
## Further than this in one step is a jump to another place and no way.
const JUMP := 60.0

var sim := Sim.new(int(Time.get_unix_time_from_system()))
var _shake := 0.0
## Every place before the last step of the rules, for the picture between two steps.
var _before := {}

@onready var _score: Label = $Score
@onready var _banner: Label = $Banner


func _physics_process(_delta: float) -> void:
	_before = {&"player": sim.player}
	for body in sim.rocks + sim.coins:
		_before[body.x] = body
	sim.step(Input.get_axis(&"ui_left", &"ui_right"), Input.is_action_pressed(&"ui_accept"))


func _process(delta: float) -> void:
	for event in sim.events:
		if event == &"hit":
			_shake = 10.0
	sim.events.clear()
	_shake = move_toward(_shake, 0.0, delta * 50.0)
	position = Vector2(randf_range(-_shake, _shake), randf_range(-_shake, _shake))
	_score.text = "%d / %d" % [sim.score, Sim.WIN_SCORE]
	match sim.phase:
		Sim.Phase.READY: _banner.text = "Catch the gold, dodge the rocks\nSpace to start"
		Sim.Phase.PLAYING: _banner.text = ""
		Sim.Phase.WON: _banner.text = "You won\nSpace to play again"
		Sim.Phase.LOST: _banner.text = "Hit!\nSpace to try again"
	queue_redraw()


## The rules go in 60 steps a second, and the screen at a pace of its own. Drawn as they are, everything trembles on a screen of 144 pictures.
## The physics interpolation of Godot does this for nodes that move. Here nothing is a node, so the view does it with the same share of a step.
## A body is known by its x, which never changes in this game. Give yours a number of its own.
func shown(key: Variant, now: Vector2) -> Vector2:
	var was: Vector2 = _before.get(key, now)
	return now if was.distance_to(now) > JUMP else was.lerp(now, Engine.get_physics_interpolation_fraction())


func _draw() -> void:
	for rock in sim.rocks:
		draw_circle(shown(rock.x, rock), Sim.ROCK_RADIUS, Color("8892a6"))
	for coin in sim.coins:
		draw_circle(shown(coin.x, coin), Sim.COIN_RADIUS, Color("ffd166"))
	draw_circle(shown(&"player", sim.player), Sim.PLAYER_RADIUS, Color("ef476f") if sim.phase == Sim.Phase.LOST else Color("4cc9f0"))
