# Pore clinic

A realistic 3D blackhead-removal game for phones. It runs in the browser, with no build step.

## Run it

```bash
cd game
python3 -m http.server 8000
```

Open `http://localhost:8000`, or your computer's IP address on a phone on the same Wi-Fi. Any static host works too.

## Controls

| Action | Touch | Mouse |
|---|---|---|
| Use a tool | One finger on skin (the tip sits just above your finger) | Click and hold |
| Turn the head | Drag from the towel or background | Drag from the towel |
| Zoom and pan | Two fingers | Wheel |

## Files

- `js/main.js`: clients, tool rules, input, scoring
- `js/head.js`: head loading, skin shader, paintable skin state
- `js/tools.js`: the 14 tool models
- `js/fx.js`: plugs, steam, peel-off sheets, gauze, towels
- `js/audio.js`: synthesised sound
- `scripts/build_assets.py`: rebuilds `assets/` from the source data

## Credits

- Heads, skins, brows and lashes: MakeHuman data (CC0), via the `ara3d-data` npm package. See `assets/LICENSE.txt`. The faces are synthetic, not real people.
- Rendering: three.js (MIT). See `vendor/three-LICENSE`.
