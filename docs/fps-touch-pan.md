# First-person panning with a stationary finger

**Why can an active touch yield no camera movement?** MapLibre tracks finger IDs and accumulates motion below the click tolerance. Its [touch transform](https://github.com/maplibre/maplibre-gl-js/blob/925b85e33790dd232570cff9fc5c5925d6a6cdc9/src/ui/handler/touch_pan.ts#L51-L85) returns `undefined` when no finger can be matched, motion cancels out or the accumulated distance is too small. Reading `panDelta` in any of these cases used to throw.

**What changes?** [Fps.apply](../src/module/fps.js) installs [FpsHandler.touch_pan_move](../src/module/fps_handler.js) on the map's touch handler. Keep the active-touch gate, default prevention and call into MapLibre in that order. When no transform is returned, stop before reading or moving the camera. The next accepted delta uses MapLibre's accumulated state. Provider errors continue to propagate.

## Reproduce the focused check

The [test](../test/fps-touch-pan.mjs) uses the actual OpenIndoor binding, MapLibre transform and point arithmetic. A map double records camera calls. Node 24 reads the donor TypeScript directly and the test checks SHA-256 before loading it. Fetch these three source files once into an empty directory outside the checkout. The check itself runs offline.

```sh
export FPS_FIXTURES="$(mktemp -d)"
maplibre=https://raw.githubusercontent.com/maplibre/maplibre-gl-js/925b85e33790dd232570cff9fc5c5925d6a6cdc9/src/ui/handler
point=https://raw.githubusercontent.com/mapbox/point-geometry/78cbc23de8a2a3cd4aa9d129b5c1b5e719813701
curl -fsSL "$maplibre/touch_pan.ts" -o "$FPS_FIXTURES/touch_pan.ts"
curl -fsSL "$maplibre/handler_util.ts" -o "$FPS_FIXTURES/handler_util.ts"
curl -fsSL "$point/index.js" -o "$FPS_FIXTURES/point.cjs"
node --check src/module/fps_handler.js
node --check test/fps-touch-pan.mjs
node --test test/fps-touch-pan.mjs
```

MapLibre GL JS 2.1.6 is the package's pinned peer. See [MapLibre and Mapbox notices](https://github.com/maplibre/maplibre-gl-js/blob/925b85e33790dd232570cff9fc5c5925d6a6cdc9/LICENSE.txt) and [Mapbox Point Geometry 0.1.0, ISC](https://github.com/mapbox/point-geometry/blob/78cbc23de8a2a3cd4aa9d129b5c1b5e719813701/LICENSE). The donor files remain external test inputs. Recheck this private MapLibre method before upgrading the dependency.

## Observed results

The same seven tests ran on Node 24.24.0 with the handler from [the baseline](https://github.com/hsoliwal/openindoor6/commit/d7027f9a5e6cbb14665afb5080ecea9923e7a0c4) and with the guard. Both changed files passed syntax checks.

| Scenario | Baseline | With guard |
| --- | --- | --- |
| Stationary finger | TypeError reading panDelta | Pass |
| Replaced finger | TypeError reading panDelta | Pass |
| Sub-threshold drag followed by accepted movement | TypeError reading panDelta | Pass |
| Normal drag, one camera update | Pass | Pass |
| Inactive or empty touch set | Pass | Pass |
| Return to the original GIS handler | Pass | Pass |
| Unexpected provider exception propagates | Pass | Pass |

The source SHA-256 changed from `e01b279fb50159da9cbdd4d7429c3c4ffd63f80c25845e145f04a8941fb9d4da` to `d2e0ee465e18dcf60875a1cdcd303c4532e71fbae382a7b2af25f99b2e9eb292`. Full Jest, webpack, lint, browser and physical touch checks were not run.
