## A fair player, shared by the balance test and the capture script. Returns -1, 0 or 1.
extends RefCounted

const Sim := preload("res://sim.gd")


static func choose(sim: Sim) -> float:
	var threat := Vector2.INF
	for rock in sim.rocks:
		var close := absf(rock.x - sim.player.x) < 60.0 and rock.y > sim.player.y - 190.0 and rock.y < sim.player.y + 10.0
		if close and (threat == Vector2.INF or rock.y > threat.y):
			threat = rock
	if threat != Vector2.INF:
		var away := 1.0 if sim.player.x >= threat.x else -1.0
		var wall := sim.player.x > Sim.SIZE.x - 50.0 if away > 0.0 else sim.player.x < 50.0
		return -away if wall else away
	var coin := Vector2.INF
	for c in sim.coins:
		if coin == Vector2.INF or c.y > coin.y:
			coin = c
	if coin == Vector2.INF or absf(coin.x - sim.player.x) < 6.0:
		return 0.0
	return signf(coin.x - sim.player.x)
