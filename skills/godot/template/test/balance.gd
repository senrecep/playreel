## Plays 100 seeded games without a window. Run it through scripts/godot-check.mjs.
extends SceneTree

const Sim := preload("res://sim.gd")
const Bot := preload("res://test/bot.gd")
const GAMES := 100


func _initialize() -> void:
	var wins := 0
	var idle_wins := 0
	var unfinished := 0
	for game_seed in range(1, GAMES + 1):
		var played := _play(game_seed, true)
		wins += int(played.phase == Sim.Phase.WON)
		unfinished += int(played.phase == Sim.Phase.PLAYING)
		idle_wins += int(_play(game_seed, false).phase == Sim.Phase.WON)
	print("BALANCE ", JSON.stringify({"games": GAMES, "wins": wins, "idle_wins": idle_wins, "unfinished": unfinished}))

	var problems: Array[String] = []
	var a := _play(7, true)
	var b := _play(7, true)
	if a.time != b.time or a.score != b.score:
		problems.append("the same seed must replay the same game")
	if unfinished > 0:
		problems.append("every game must end")
	if wins == 0 or wins == GAMES:
		problems.append("a fair bot should win some games and lose some")
	if idle_wins > 0:
		problems.append("doing nothing must not win")
	for problem in problems:
		printerr("FAILED: ", problem)
	quit(1 if problems else 0)


func _play(game_seed: int, use_bot: bool) -> Sim:
	var sim := Sim.new(game_seed)
	sim.step(0.0, true)
	while sim.phase == Sim.Phase.PLAYING and sim.time < 180.0:
		sim.step(Bot.choose(sim) if use_bot else 0.0, false)
	return sim
