# monGD

[![CI](https://github.com/Mycsina/monGD/actions/workflows/ci.yml/badge.svg)](https://github.com/Mycsina/monGD/actions/workflows/ci.yml)
[![Live Studio](https://img.shields.io/badge/studio-mongd.mycsina.xyz-c45316)](https://mongd.mycsina.xyz/)

Interactive Descriptive Geometry (Monge projection) studio compiled from [Blood](https://github.com/anomalyco/blood) to standalone WebAssembly (`wasm32-unknown-unknown`). Drag projections in 2D épure, edit parameters live, and watch the horizontal plane unfold smoothly into 3D space.

**[Open studio](https://mongd.mycsina.xyz/)** · **[Browse all 28 exercises](https://mongd.mycsina.xyz/exercises/)**

[![monGD split view showing a parabolic cone section in 2D épure and 90° dihedral space](docs/preview-split.png)](https://mongd.mycsina.xyz/exercises/cone-parabola/)

### Featured interactive exercises

- **Conic sections:** [The Inclined Ellipse](https://mongd.mycsina.xyz/exercises/cone-ellipse/), [Parallel to a Generator (Parabola)](https://mongd.mycsina.xyz/exercises/cone-parabola/), [The Hyperbolic Cut](https://mongd.mycsina.xyz/exercises/cone-hyperbola/)
- **Cast shadows across `LT`:** [The Floating Triangle](https://mongd.mycsina.xyz/exercises/shadow-triangle/), [Pyramid in Sunlight](https://mongd.mycsina.xyz/exercises/shadow-pyramid/)
- **True shape by rabattement:** [Inclined Triangle on α](https://mongd.mycsina.xyz/exercises/triangle/), [Piercing a Cone](https://mongd.mycsina.xyz/exercises/pierce-cone/)

### Multilingual guides

monGD covers classical orthographic projection across international curricula: **Descriptive Geometry / Monge Projection** ([EN](https://mongd.mycsina.xyz/exercises/)), **Sistema Diédrico / Abatimientos** ([ES](https://mongd.mycsina.xyz/es/)), **Geometria Descritiva / Rebatimento** ([PT](https://mongd.mycsina.xyz/pt/)), **Géométrie Descriptive / Épure & Rabattement** ([FR](https://mongd.mycsina.xyz/fr/)), and **Darstellende Geometrie / Zweitafelprojektion** ([DE](https://mongd.mycsina.xyz/de/)).

## Features

- **Dual input:** Drag paired Monge projections (`A′`, `A″`), recall lines, and plane traces directly on the 2D épure, or edit coordinates, plane representations (`Traces`, `Implicit`, `Through`), and constructions in the inspector.
- **Animated 2D to 3D fold:** Scrub or play the reversible hinge transition (`0°` Épure to `90°` Dihedral) as the horizontal plane `Π₁` opens around the ground line `LT` and spatial geometry emerges along orthogonal projectors.
- **Three views:** Full-width `2D`, synchronized editable `Split` (`2D` + orbitable `3D`), and unified `Morph`.
- **Ten problem families (`28` presets):** Line Study, Line-Plane Intersection, Plane-Plane Intersection, Point-Plane Distance, True Shape by Rabattement, Skew Lines Shortest Distance, Surface and Conic Sections (cone ellipse/parabola/hyperbola/generators, cylinder, sphere, regular pyramid, regular prism with true-shape rabattement), Cast Shadows (point, segment, polygon, pyramid folding across `LT`), Line-Solid Piercing (cone, cylinder, sphere), and Free Sandbox.
- **Plane translucency:** Gossamer glass defaults for `Π₁`, `Π₂`, and oblique/auxiliary planes with a live `Planes` opacity slider (`0–100%`, default `35%`).
- **Blood engine (`src/`):** Pure incidence and Monge projection math, `Tolerance` and `Construction` effect services (`service` / `layer`), typed `GeomError` handling, `@derive(std.Json)` solve boundary (`mongd_solve_v1`), and an allocation-free packed binary frame kernel (`mongd_frame_v1`) verified with `@budget(max_heap_allocs: 0)` and seeded property tests.

## Quick start

Prerequisites: Blood `0.0.26`, `wasm-ld` (`brew install lld`), and Bun.

```sh
# Build the Blood WASM module, browser bundle, and 44 static pages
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

# Web protocol, live WASM, and SEO generation tests
cd web && bun test

# Headless Chrome end-to-end verification
bun run scripts/verify-e2e.ts
```

## Deployment

Served behind Traefik on `mongd.mycsina.xyz` using the multi-stage Bun + Nginx container in `deploy/`:

```sh
docker compose -f deploy/docker-compose.yml up -d --build --wait
```
