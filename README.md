# monGD

Interactive Descriptive Geometry (Monge projection) solver compiled from Blood to standalone WebAssembly (`wasm32-unknown-unknown`).

Live demo: [https://mongd.mycsina.xyz](https://mongd.mycsina.xyz)

## Features

- **Dual input**: Drag paired Monge projections (`A'`, `A''`), recall lines, and plane traces directly on the 2D épure, or edit coordinates, plane representations (`Traces`, `Implicit`, `Through`), and constructions in the inspector.
- **Animated 2D to 3D fold**: Scrub or play the reversible hinge transition (`0°` Épure to `90°` Dihedral) as the horizontal plane `Π₁` opens around the ground line `LT` and spatial geometry emerges along orthogonal projectors.
- **Three views**: Full-width `2D`, synchronized editable `Split` (`2D` + orbitable `3D`), and unified `Morph`.
- **Ten problem families (`28` presets)**: Line Study, Line-Plane Intersection, Plane-Plane Intersection, Point-Plane Distance, True Shape by Rabattement, Skew Lines Shortest Distance, Surface and Conic Sections (cone ellipse/parabola/hyperbola/generators, cylinder, sphere, regular pyramid, regular prism with true-shape rabattement), Cast Shadows (point, segment, polygon, pyramid folding across `LT`), Line-Solid Piercing (cone, cylinder, sphere), and Free Sandbox.
- **Plane translucency**: Gossamer glass defaults for `Π₁`, `Π₂`, and oblique/auxiliary planes with a live `Planes` opacity slider (`0–100%`, default `35%`).
- **Blood engine (`src/`)**: Pure incidence and Monge projection math, `Tolerance` and `Construction` effect services (`service` / `layer`), typed `GeomError` handling, `@derive(std.Json)` solve boundary (`mongd_solve_v1`), and an allocation-free packed binary frame kernel (`mongd_frame_v1`) verified with `@budget(max_heap_allocs: 0)` and seeded property tests.

## Quick start

Prerequisites: Blood `0.0.26`, `wasm-ld` (`brew install lld`), and Bun.

```sh
# Build the Blood WASM module and browser bundle
cd web && bun run build

# Serve locally on http://127.0.0.1:4173
bun run serve
```

## Verification

```sh
# Blood unit, property, type, and lint checks
blood test
blood test --seeds 200
blood check
blood lint

# Web protocol and live WASM integration tests
cd web && bun test

# Headless Chrome end-to-end verification
bun run scripts/verify-e2e.ts
```

## Deployment

Served behind Traefik on `mongd.mycsina.xyz` using the multi-stage Bun + Nginx container in `deploy/`:

```sh
docker compose -f deploy/docker-compose.yml up -d --build --wait
```
