# monGD Architecture and ABI Contract

This document is the single source of truth for the Blood WASM engine and the TypeScript web application.

## Verified Blood 0.0.26 Ground Truth
- Build WASM: `./scripts/build-wasm.sh` (`blood build --target wasm32-unknown-unknown --emit cdylib --release`).
- Zero WASM imports. Runtime exports: `memory`, `__wasm_call_ctors`, `blood_alloc(n, align)`, `blood_free(ptr, n)`, `__blood_last_trap_ptr`.
- Application exports:
  - `@export("mongd_solve_v1") pub fn solve(input: [u8], mut out: [u8]) -> i32`
  - `@export("mongd_frame_v1") pub fn frame(input: [u8], mut out: [u8]) -> i32`
- `@derive(std.Json)` enum serialization in Blood 0.0.26:
  - Unit variant `Foo` -> `"Foo"`
  - Struct variant `Bar { a: 1.0 }` -> `{"Bar":{"a":1.0}}`
  - Tuple variant `Baz(1.0)` -> `{"Baz":{"0":1.0}}`
  - Prefer **struct variants** on all JSON-facing enums so payloads are self-describing!
- Effects:
  - `pub service Tolerance { fn pos_eps() -> f64, fn ang_eps() -> f64 }`
  - `pub service Construction { fn emit_step(...), fn emit_primitive(...), fn emit_measurement(...), fn emit_handle(...), fn emit_warning(msg: str) }`
  - `layer Construction.Record(sink: view std.sync.Mutex<SceneDraft>): Construction`
  - `layer Construction.Discard: Construction`
  - Note: Blood syntax has NO semicolons (newline separated), `//` comments only (never `/* */`), dot paths (never `::`), `let x = ...` (mutable by default, never `let mut`), `mut`/`move` repeated at call sites, `.Some(x)`/`.None`, `std.f64.{sqrt, sin, cos, sin_cos, asin, acos, atan2, abs, is_finite, to_bits, from_bits, PI, HALF_PI}`, `std.bytes.{load_u32_le, load_u64_le, store_u32_le_slice}`.
  - Every Blood file in package `mongd` uses `namespace mongd` (or sub-namespaces like `namespace mongd.math`, `namespace mongd.problems` — remember Blood has no imports, so using `namespace mongd` across `src/` lets sibling files call `priv` helpers directly and avoids long paths, while organizing cleanly by file!). Let's use `namespace mongd` across `src/*.blood` and `tests/*_tests.blood` so everything in `mongd` resolves cleanly without boilerplate prefixes!

## Coordinate & Monge Convention
- Right-handed 3D Cartesian `(x, y, z)`:
  - `x`: abscissa along ground line `LT` (rightward)
  - `y`: afastamento / depth (positive in front of frontal plane Π₂)
  - `z`: cota / elevation (positive above horizontal plane Π₁)
- Reference planes:
  - Π₁ (Horizontal plane): `z = 0`
  - Π₂ (Frontal plane): `y = 0`
  - LT (Ground line / Linha de Terra): `y = 0, z = 0`
- Épure 2D coordinates `(x, v)` (positive `v` upward; JS inverts `v` to screen Y once):
  - Plan projection `A′ = (x, -y)` (Quadrant I lies BELOW LT)
  - Elevation projection `A″ = (x, z)` (Quadrant I lies ABOVE LT)
- Folding kinematics for fold angle `theta` in `[0, PI/2]`:
  - `theta = 0`: flat 2D épure (`H_0(x, y) = (x, 0, -y)`, `V(x, z) = (x, 0, z)`)
  - `theta = PI/2`: open 3D dihedral (`H_{PI/2}(x, y) = (x, y, 0)`, `V(x, z) = (x, 0, z)`)
  - Formula: `H_theta(x, y) = (x, y * sin(theta), -y * cos(theta))`
  - Emergence weight `e` in `[0, 1]`: spatial point emerges from `H_theta(x, y)` toward `(x, y, z)`:
    `E(x, y, z) = (x, lerp(y * sin(theta), y, e), lerp(-y * cos(theta), z, e))`
  - Note: for spatial points attached to a plane undergoing rabattement by angle `rab_angle` around hinge `(origin, unit_dir)`, first apply Rodrigues rotation `R(hinge_dir, rab_angle)` to `(P - hinge_origin) + hinge_origin`, then apply emergence if desired (rabattement is active in 3D space when dihedral is open, and rotates the polygon into the target reference plane!).
- Quadrant Visibility (`VisibilityMode`):
  - `OpaquePlanes` (default): looking down from `+z` onto Π₁ and from `+y` onto Π₂:
    - Q-I (`y>0, z>0`): Plan Solid, Elevation Solid
    - Q-II (`y<0, z>0`): Plan Solid, Elevation Dashed
    - Q-III (`y<0, z<0`): Plan Dashed, Elevation Dashed
    - Q-IV (`y>0, z<0`): Plan Dashed, Elevation Solid
  - `FirstQuadrantOnly`: Q-I is Solid in both views; Q-II/III/IV are Dashed in both views.
  - `AllSolid`: all segments solid.

## Binary Frame Protocol (`mongd_frame_v1`)
All integers and IEEE-754 floats are **little-endian**.
Return value:
- `> 0`: exact byte length written to `out` (`vertex_count * 32`)
- `< 0`: negative of required `out` capacity (`-(vertex_count * 32)`)
- `0`: malformed input (bad version, truncated buffer, invalid vertex count > 16384, non-finite camera params)

### Header (128 bytes total)
| Offset | Type | Field |
|---:|---|---|
| 0 | `u32` | `version` (= 1) |
| 4 | `u32` | `vertex_count` (0..=16384) |
| 8 | `u32` | `flags` (bit 0: perspective enabled) |
| 12 | `u32` | `reserved` (= 0) |
| 16 | `f64` | `fold_angle` (radians, `0..=PI/2`) |
| 24 | `f64` | `emergence` (`0..=1`) |
| 32 | `f64` | `rab_factor` (`0..=1`, multiplied by each vertex's target rabattement angle stored in `aux`, OR signed radians; specifically: `rab_factor` in `[0, 1]` scales the per-vertex target angle encoded in vertex `hinge_angle` — wait: even simpler! Header carries `rab_progress` in `[0, 1]`, and each rabattement vertex carries its own `hinge_origin`, `hinge_dir`, AND we can pass `rab_angle` directly in header since one active rabattement axis exists per scene! So header[32] = `rab_angle` in radians!) |
| 40 | `f64` | `yaw` (radians) |
| 48 | `f64` | `pitch` (radians) |
| 56 | `f64` | `perspective` (`0..=1`) |
| 64 | `f64` | `focal_distance` (`> 0`) |
| 72 | `f64` | `target_x` |
| 80 | `f64` | `target_y` |
| 88 | `f64` | `target_z` |
| 96 | `f64` | `scale` (pixels per world unit, `> 0`) |
| 104 | `f64` | `viewport_cx` (CSS pixels) |
| 112 | `f64` | `viewport_cy` (CSS pixels) |
| 120 | `f64` | `near_plane` (positive distance from camera) |

### Input Vertex (80 bytes each, starting at offset 128)
| Offset | Type | Field |
|---:|---|---|
| 0 | `u32` | `attachment`: `0`=FixedFrontal (`(x,0,z)`), `1`=FoldingHorizontal (`H_theta(x,y)`), `2`=EmergingSpatial (lerp `H_theta(x,y)` to `(x,y,z)` by `emergence`), `3`=RabattementSpatial (Rodrigues-rotate `(x,y,z)` around `(hinge_origin, hinge_dir)` by `rab_angle`, then emerge from `H_theta`), `4`=ProjectorFromPlan (same as `1`), `5`=ProjectorFromElevation (same as `0`), `6`=Fixed3D (`(x,y,z)` direct) |
| 4 | `u32` | `flags` (bit 0: fade with emergence, bit 1: fade with fold_angle/(PI/2), bit 2: fade out as 3D opens, bit 3: fade in with |rab_angle|) |
| 8 | `f64` | `x` |
| 16 | `f64` | `y` |
| 24 | `f64` | `z` |
| 32 | `f64` | `hx` (hinge origin x, for attachment 3) |
| 40 | `f64` | `hy` (hinge origin y, for attachment 3) |
| 48 | `f64` | `hz` (hinge origin z, for attachment 3) |
| 56 | `f64` | `dx` (unit hinge dir x, for attachment 3) |
| 64 | `f64` | `dy` (unit hinge dir y, for attachment 3) |
| 72 | `f64` | `dz` (unit hinge dir z, for attachment 3) |

### Output Vertex (32 bytes each)
| Offset | Type | Field |
|---:|---|---|
| 0 | `f64` | `screen_x` |
| 8 | `f64` | `screen_y` |
| 16 | `f64` | `depth` (camera-space depth; larger = closer to camera for painter's sort) |
| 24 | `f64` | `opacity` (`0..=1`, `0.0` if clipped behind near plane) |

## JSON Solve Protocol (`mongd_solve_v1`)
Input JSON (`SolveRequest`):
```json
{
  "version": 1,
  "problem": { ... },
  "edit": null,
  "extent": 8.0,
  "visibility_mode": "OpaquePlanes"
}
```
Output JSON (`SolveResponse`):
- Success: `{"Ok": { "scene": { ... } }}`
- Failure: `{"Err": { "code": "...", "message": "...", "field": null }}`

Return value of `mongd_solve_v1`:
- `> 0`: byte length written to `out`
- `< 0`: negative of required `out` buffer size (`-needed_bytes`)
- `0`: internal framing error (e.g. input > 256 KB)
