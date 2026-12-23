class_name Viewmodel extends Node3D
## The arms and the gun of the player: make it a child of the Camera3D. The gun leads and the hands follow with
## two-bone IK, so one clip with a gun pose is enough for every gun, and recoil and reload need no clips at all.
## View only: the rules live in sim.gd.

## Made by character.py: `--only "body=left upper arm+right upper arm"` and a clip that holds and aims a gun.
@export var arms: PackedScene
@export var clip := "Rifle_Fire"
## Metres, barrel along -Z.
@export var gun_scene: PackedScene
## Where the palms are, in the space of the gun.
@export var grip := Vector3(0, -0.045, -0.01)
@export var fore := Vector3(0, 0.015, -0.35)
## The top of the rear and of the front sight, in the space of the gun. When the player aims, both are on the middle of the picture.
@export var rear := Vector3(0, 0.077, -0.22)
@export var front := Vector3(0, 0.074, -0.56)
## Metres from the eye to the rear sight when the player aims.
@export var eye := 0.4
## Where the gun is when the player does not aim, in the space of the camera.
@export var hip := Vector3(0.11, -0.17, -0.3)
## For the reload: the part that comes out, and where the hand takes it.
@export var magazine_name := "magazine"
@export var magazine_at := Vector3(0, -0.1, -0.14)
## The bones of Rocketbox bodies. Godot keeps the spaces in their names. Print the names of your own body and change these.
@export var bones := {"head": "Bip01 Head", "upper": "Bip01 %s UpperArm", "lower": "Bip01 %s Forearm", "hand": "Bip01 %s Hand", "middle": "Bip01 %s Finger2"}

var gun := Node3D.new()
var _skeleton: Skeleton3D
var _hands: Array[Dictionary] = []
var _magazine: Node3D
var _magazine_home: Vector3
var _level: Quaternion
var _aim := 0.0
var _back := 0.0
var _speed := 0.0
var _walked := 0.0
var _turned := Vector2.ZERO


func _ready() -> void:
	var body: Node3D = arms.instantiate()
	add_child(body)
	_skeleton = body.find_children("*", "Skeleton3D")[0]
	var player: AnimationPlayer = body.find_children("*", "AnimationPlayer")[0]
	assert(player.has_animation(clip), "No clip %s. There are: %s" % [clip, player.get_animation_list()])
	player.play(clip)
	player.seek(0.05, true)
	player.pause()
	for mesh: MeshInstance3D in body.find_children("*", "MeshInstance3D"):
		mesh.extra_cull_margin = 2.0

	# glTF bodies look along +Z and cameras along -Z. The eyes are a little above and before the head bone.
	var about := Basis(Vector3.UP, PI)
	var space := global_transform.affine_inverse() * _skeleton.global_transform
	for side: String in ["R", "L"]:
		var hand := _bone(bones.hand % side)
		var pose := space * _skeleton.get_bone_global_pose(hand)
		var turn := pose.basis.get_rotation_quaternion()
		_hands.append({
			"upper": _bone(bones.upper % side), "lower": _bone(bones.lower % side), "hand": hand,
			"turn": Quaternion(about) * turn, "left": side == "L",
			"palm": turn.inverse() * ((space * _skeleton.get_bone_global_pose(_bone(bones.middle % side))).origin - pose.origin) * 0.85,
		})
	var eyes := (space * _skeleton.get_bone_global_pose(_bone(bones.head))).origin + Vector3(0, 0.08, 0.09)
	body.transform = Transform3D(about, about * -eyes)

	_level = Quaternion((front - rear).normalized(), Vector3.FORWARD)
	add_child(gun)
	var model: Node3D = gun_scene.instantiate()
	gun.add_child(model)
	_magazine = model.find_child(magazine_name, true, false)
	if _magazine:
		_magazine_home = _magazine.position


## Call it for each shot.
func kick(strength := 1.0) -> void:
	_speed += 2.2 * strength


## Call it in each frame. `aiming` 0 to 1, `walk` in m/s, `reload` 0 to 1 while it lasts, `turned` how far the look moved, in radians.
func update(delta: float, aiming := 0.0, walk := 0.0, reload := 0.0, turned := Vector2.ZERO) -> void:
	_aim += (aiming - _aim) * (1.0 - exp(-delta * 14.0))
	# A spring brings the gun back. Small steps keep it stable when a frame is late.
	var left := minf(delta, 0.1)
	while left > 0.0:
		_speed += (-420.0 * _back - 26.0 * _speed) / 240.0
		_back += _speed / 240.0
		left -= 1.0 / 240.0
	_walked += walk * delta
	var loose := 1.0 - 0.85 * _aim
	_turned += ((turned * 1.5).clamp(Vector2(-0.06, -0.06), Vector2(0.06, 0.06)) - _turned) * (1.0 - exp(-delta * 10.0))
	var bob := minf(1.0, walk / 4.0) * loose
	var tilt := sin(PI * smoothstep(0.0, 1.0, reload))
	var sights := -(_level * rear)
	sights.z = -eye - rear.z
	gun.position = hip.lerp(sights, _aim) + Vector3(
		sin(_walked * 2.2) * 0.012 * bob - tilt * 0.05, tilt * 0.08 - absf(cos(_walked * 2.2)) * 0.012 * bob, _back * lerpf(1.0, 0.6, _aim))
	var moved := Basis.from_euler(Vector3(_back * lerpf(0.9, 0.12, _aim) + tilt * 0.35 + _turned.y * loose, _turned.x * loose, -tilt * 0.6))
	gun.basis = moved * Basis(Quaternion.IDENTITY.slerp(_level, _aim))

	# The left hand during a reload: to the magazine, down to the belt, back with a new one, back to the gun.
	var belt := magazine_at + Vector3(-0.08, -0.35, 0.12)
	var path := [[0.0, fore], [0.18, magazine_at], [0.4, belt], [0.62, magazine_at], [0.72, magazine_at], [1.0, fore]]
	var palm := fore
	for i in path.size() - 1:
		if reload >= path[i][0] and reload < path[i + 1][0]:
			palm = path[i][1].lerp(path[i + 1][1], smoothstep(path[i][0], path[i + 1][0], reload))
	if _magazine:
		_magazine.position = _magazine_home + (palm - magazine_at if reload > 0.18 and reload < 0.62 else Vector3.ZERO)
	for h in _hands:
		var turn: Quaternion = gun.quaternion * h.turn
		_reach(h, gun.transform * (palm if h.left else grip) - turn * h.palm, turn, Vector3(-0.45 if h.left else 0.5, -1, 0))


## Bends the arm until the hand is at `target` with the rotation `turn`. The elbow goes towards `pole`. All in the space of the camera.
func _reach(h: Dictionary, target: Vector3, turn: Quaternion, pole: Vector3) -> void:
	var space := global_transform.affine_inverse() * _skeleton.global_transform
	var at := func(bone: int) -> Vector3: return (space * _skeleton.get_bone_global_pose(bone)).origin
	var a: Vector3 = at.call(h.upper)
	var ab := a.distance_to(at.call(h.lower))
	var bc: float = at.call(h.lower).distance_to(at.call(h.hand))
	var to := a.direction_to(target)
	var d := clampf(a.distance_to(target), absf(ab - bc) + 0.001, ab + bc - 0.001)
	var side := (pole - a).slide(to).normalized()
	var c := (ab * ab + d * d - bc * bc) / (2.0 * ab * d)
	_point(h.upper, h.lower, a + to * c * ab + side * sqrt(1.0 - c * c) * ab, space)
	_point(h.lower, h.hand, a + to * d, space)
	_turn(h.hand, turn, space)


func _point(bone: int, child: int, want: Vector3, space: Transform3D) -> void:
	var pose := space * _skeleton.get_bone_global_pose(bone)
	var now := (space * _skeleton.get_bone_global_pose(child)).origin - pose.origin
	_turn(bone, Quaternion(now.normalized(), pose.origin.direction_to(want)) * pose.basis.get_rotation_quaternion(), space)


func _turn(bone: int, turn: Quaternion, space: Transform3D) -> void:
	var parent := space * _skeleton.get_bone_global_pose(_skeleton.get_bone_parent(bone))
	_skeleton.set_bone_pose_rotation(bone, parent.basis.get_rotation_quaternion().inverse() * turn)


func _bone(bone_name: String) -> int:
	var found := _skeleton.find_bone(bone_name)
	assert(found >= 0, "No bone %s" % bone_name)
	return found
