## Draws the rules in sim.gd and feeds them input. Replace the circles with sprites later.
extends Node2D

const Sim := preload("res://sim.gd")

var sim := Sim.new(int(Time.get_unix_time_from_system()))
var _shake := 0.0

@onready var _score: Label = $Score
@onready var _banner: Label = $Banner


func _physics_process(_delta: float) -> void:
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


func _draw() -> void:
	for rock in sim.rocks:
		draw_circle(rock, Sim.ROCK_RADIUS, Color("8892a6"))
	for coin in sim.coins:
		draw_circle(coin, Sim.COIN_RADIUS, Color("ffd166"))
	draw_circle(sim.player, Sim.PLAYER_RADIUS, Color("ef476f") if sim.phase == Sim.Phase.LOST else Color("4cc9f0"))
