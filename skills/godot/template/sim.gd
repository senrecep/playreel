## The rules of the game. No nodes, no Input, no clock: a script can play it without a window.
extends RefCounted

const STEP := 1.0 / 60.0
const SIZE := Vector2(960, 540)

# Tuning. Every number a designer would change is here.
const PLAYER_SPEED := 420.0
const PLAYER_RADIUS := 18.0
const ROCK_RADIUS := 22.0
const ROCK_SPEED := 220.0
const ROCK_SPEED_PER_SECOND := 6.0
const ROCK_EVERY := 0.7
const ROCK_EVERY_MIN := 0.25
const COIN_RADIUS := 12.0
const COIN_EVERY := 1.6
const WIN_SCORE := 20

enum Phase { READY, PLAYING, WON, LOST }

var phase := Phase.READY
var time := 0.0
var score := 0
var player := Vector2.ZERO
var rocks: Array[Vector2] = []
var coins: Array[Vector2] = []
## Events since the last frame: "start", "coin", "hit", "win". The view reads and clears them.
var events: Array[StringName] = []

var _rng := RandomNumberGenerator.new()
var _next_rock := 0.5
var _next_coin := 1.0


func _init(game_seed: int = 1) -> void:
	restart(game_seed)


func restart(game_seed: int) -> void:
	_rng.seed = game_seed
	_next_rock = 0.5
	_next_coin = 1.0
	phase = Phase.READY
	time = 0.0
	score = 0
	player = Vector2(SIZE.x / 2.0, SIZE.y - 48.0)
	rocks.clear()
	coins.clear()
	events.clear()


func step(move: float, start: bool) -> void:
	if phase != Phase.PLAYING:
		if not start:
			return
		if phase != Phase.READY:
			restart(_rng.randi())
		phase = Phase.PLAYING
		events.append(&"start")
		return
	time += STEP
	player.x = clampf(player.x + move * PLAYER_SPEED * STEP, PLAYER_RADIUS, SIZE.x - PLAYER_RADIUS)

	_next_rock -= STEP
	if _next_rock <= 0.0:
		rocks.append(_spawn(ROCK_RADIUS))
		_next_rock = maxf(ROCK_EVERY_MIN, ROCK_EVERY - time * 0.01)
	_next_coin -= STEP
	if _next_coin <= 0.0:
		coins.append(_spawn(COIN_RADIUS))
		_next_coin = COIN_EVERY

	var fall := (ROCK_SPEED + time * ROCK_SPEED_PER_SECOND) * STEP
	for i in range(rocks.size() - 1, -1, -1):
		rocks[i].y += fall
		if rocks[i].distance_to(player) < ROCK_RADIUS + PLAYER_RADIUS:
			phase = Phase.LOST
			events.append(&"hit")
			return
		if rocks[i].y > SIZE.y + 40.0:
			rocks.remove_at(i)
	for i in range(coins.size() - 1, -1, -1):
		coins[i].y += fall * 0.8
		if coins[i].distance_to(player) < COIN_RADIUS + PLAYER_RADIUS:
			coins.remove_at(i)
			score += 1
			events.append(&"coin")
		elif coins[i].y > SIZE.y + 40.0:
			coins.remove_at(i)
	if score >= WIN_SCORE:
		phase = Phase.WON
		events.append(&"win")


func _spawn(radius: float) -> Vector2:
	return Vector2(_rng.randf_range(radius, SIZE.x - radius), -radius)
