# assets/

Art, audio and fonts for the game.

## Rules

1. **Original or properly licensed only.** No assets taken from other games, ripped from websites, or "found" without a clear license. No real brand logos or recognisable designs from other games.
2. **Record every third-party file** in [`CREDITS.md`](CREDITS.md) — file, author, source URL, license — **in the same commit** that adds it. If the license is unclear, don't add the file.
3. Prefer licenses that allow commercial use and modification (e.g. CC0, CC BY, OFL for fonts). Note attribution requirements.
4. Original work by the team doesn't need a CREDITS row, but may have one.

## Layout

| Folder | Contents |
|---|---|
| `source/` | Editable working files: Blender (`.blend`), PSD/Krita, Aseprite, audio project files, raw recordings |
| `source/models/`, `textures/`, `ui/`, `audio/` | By type |
| `export/` | Game-ready files the client loads |
| `export/models/` | e.g. `.glb` |
| `export/textures/` | e.g. `.png`, `.webp`, compressed textures |
| `export/ui/` | Icons, HUD elements, sprites |
| `export/audio/` | e.g. `.ogg` |
| `export/fonts/` | Licensed font files (+ license text) |

## Naming

- lowercase_snake_case, with a type prefix: `car_stock_01.glb`, `tex_asphalt_dark.webp`, `ui_icon_lock.png`, `sfx_contact_thud.ogg`, `mus_menu_theme.ogg`.
- Same base name in `source/` and `export/` so they can be matched.
- Large binary files: consider Git LFS before adding many (open question).

See [style-guide.md](../docs/art-and-audio/style-guide.md) and [audio-guide.md](../docs/art-and-audio/audio-guide.md).
