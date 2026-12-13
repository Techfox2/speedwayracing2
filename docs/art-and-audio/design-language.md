# Design language

> **Status: Accepted (2026-12-09).** The owner chose the direction (prompt 07): a cel-shaded toon look, the nine-colour palette, toon treatment **B** (3 tone bands, 2 px ink outline) and the font pairing **Saira Condensed Black + Atkinson Hyperlegible**. This document is the rulebook for every car, prop, sign and screen. If something in the game disagrees with it, the game is wrong, or the doc needs a deliberate change in the same commit.

All values below come from one place, [`client/src/theme/tokens.ts`](../../client/src/theme/tokens.ts). A test ([`theme.test.ts`](../../client/src/theme/theme.test.ts)) fails if a colour literal turns up anywhere else in `client/src`. Rendering choices are recorded in [ADR 0009](../decisions/0009-cel-shaded-rendering-and-outlines.md). Run `pnpm dev` and open `/styleboard.html` to see the whole language on one page (dev only).

Contents: [League](#the-league-srl) · [Series](#the-series) · [Principles](#principles) · [Tokens](#tokens) · [Liveries](#liveries) · [Cel shading](#cel-shading) · [Outlines](#outlines) · [Shapes](#shape-rules) · [Decals](#decals) · [Numbers](#race-numbers) · [Sponsors](#sponsors) · [Signage](#signage) · [Type and UI](#typography-and-ui) · [HUD](#hud-layout) · [Accessibility](#accessibility) · [Do and don't](#do-and-dont) · [Performance](#performance) · [Open items](#open-items)

## The league (SRL)

The races in the game belong to a made-up league: the **Simulated Racing League (SRL)**. It gives the game a world to brand: badges on cars, the gantry sign, billboards, the start screen. The constants live in [`shared/src/league.ts`](../../shared/src/league.ts) (`LEAGUE`, `SERIES`); no string in the UI or the decals spells them out by hand.

- **SRL is not the game's name.** The game still has a working title ([open question #1](../../roadmap/open-questions.md)); UI text takes the game name from `GAME_NAME` only.
- "SRL" and "Simulated Racing League" still need a check that no real league or brand uses them in a way that clashes ([open question #38](../../roadmap/open-questions.md)).
- The league mark is our own SVG wordmark: italic "SRL" in yellow with three speed strokes in teal, cyan and pink ([`assets/source/ui/srl-wordmark.svg`](../../assets/source/ui/)). It is a league mark, **not a game logo**; no game logo is designed yet.

## The series

| Series | Placeholder name | Car | Status | Badge colour |
|---|---|---|---|---|
| Stock cars on ovals | **SRL Stock** (SRL Stock Series) | The stock car (`car_stock_01`, 4.6 × 2.0 m) | In the game | Teal plate, "STOCK" |
| Open-wheel | **SRL Open** (SRL Open-Wheel Series) | The open-wheel car (`car_open_01`, 5.0 × 2.0 m, open cockpit; [proportions](../../assets/source/models/reference/open-wheel-proportions.md), [cars.md](../game-design/cars.md)) | In the game since prompt 10 | Periwinkle plate, "OPEN" |
| GT | **SRL GT** (SRL GT Series) | Four GT makes, one model each (`car_gt_<make>_01`, 4.51–5.03 m; [proportions](../../assets/source/models/reference/gt-proportions.md), [cars.md](../game-design/cars.md#the-gt-class-srl-gt-prompt-17)) | Cars since prompt 17 part B | Pink plate, a coupé with a wing |

The series share the palette, the toon rules, the sponsors and the number style. Per series, the badge colour and word, the car model and the AI livery set change (below); the start screen, HUD, results screen and timing tower show the series badge. The series names are placeholders until the owner confirms them.

## Principles

1. **One look, everywhere.** Every object in a category is shaded and outlined the same way, with no exceptions (the [category table](#outlines) is checked by a test). Consistency per category is the hard rule.
2. **Flat colour, hard edges.** Three hard tone bands, no gradients, no noise textures, no soft shadows, no specular highlights. A colour on screen is a token colour or that colour in shadow.
3. **Real proportions, slender parts.** Things have their real-world size. Thin things stay thin: the ink outline makes them readable, so nothing needs to be thickened. This is what keeps the look from going chunky.
4. **Detail lives in decals, not in geometry.** Headlights, grilles, logos, numbers and sidewall lettering are flat decals. Triangles go to the silhouette.
5. **The player is yellow.** Yellow means "you" (the player's car, row, position and countdown) and the main UI accent. No AI car is yellow.
6. **The UI is drawn like the game.** The same ink, the same line weight as the 3D outline, the same slant as the race numbers, hard offset shadows instead of blur.
7. **Readable first.** Contrast at least 4.5:1 for all text and 7:1 for HUD numbers; never colour alone for meaning; nothing smaller than 14 px during a race.

## Tokens

### The palette

The owner's nine colours. Every other colour is derived from them by one rule: a **tint** mixes a swatch with white, a **shade** mixes it with ink, a **blend** mixes two swatches (all in sRGB, by an amount). The only colours outside this rule are the natural environment colours below (grass, leaves, skin), and those are blended towards the palette.

| Token | Hex | Role |
|---|---|---|
| `ink` | `#272931` | Panels, every outline (3D and UI), hard shadows |
| `deepRed` | `#671109` | Loss and warnings (with ⚠ / ▼), tail lights, start lights |
| `yellow` | `#FCF551` | Main accent, focus, **the player** (car, row, countdown) |
| `teal` | `#5CC2B0` | Gain, best lap (with ★ / ▲); stock series badge |
| `cyan` | `#75E8F1` | Second accent: draft meter; sky base |
| `periwinkle` | `#9082F7` | Secondary buttons, panel shadow, track stripe; open-wheel series badge |
| `pink` | `#D35FAA` | Livery and signage accent |
| `purple` | `#BA32C6` | Livery and signage accent |
| `warmGrey` | `#CFC5C1` | Text on dark, environment base (asphalt, concrete, metal) |

### UI roles

| Role | Value | Used for |
|---|---|---|
| `panel` | ink `#272931` | Panels, HUD blocks |
| `panelRaised` | ink + 10 % warm grey `#38393F` | Focused row, table stripes |
| `rule` | ink + 22 % warm grey `#4C4B51` | Lines between rows |
| `text` | warm grey + 50 % white `#E7E2E0` | Body text on ink |
| `textMuted` | warm grey `#CFC5C1` | Labels, hints |
| `textOnLight` | ink | Text on yellow, teal, periwinkle |
| `accent` | yellow | Primary button, focus ring, player |
| `accent2` | cyan | Draft meter |
| `gain` / `loss` | teal / deep red | Best lap / invalid lap, warnings |
| `secondary` | periwinkle | Secondary buttons, panel shadow |

### Environment

Natural colours tuned to sit with the palette (`ENV` in the tokens). The sky is **four flat bands** from the top down, with hard edges and a small flat sun disc: `skyTop #5EBAB7`, `skyMid #95E5E4`, `skyLow #CCE9EA`, `haze #D8E8E9`. Ground: asphalt `#565559` (warm dark grey, clearly lighter than ink so car outlines read on it), racing groove `#49484E`, painted lines `#F1EEEC`, apron `#A09999`, concrete `#BBB2B0`, grass `#6BB267` (infield `#7EBA76`), hills `#6AA476` fading to `#9FCBD9` far away, leaves `#458C52` / `#6EA346`. Road courses (prompt 14): kerbs in red `kerbRed #984154` (deep red blended 35% towards pink, 10% tint, so it reads at speed against the asphalt) with white blocks `kerbWhite #F1EEEC` every 2 m; gravel run-off `gravel #C5B5A1`; paved run-off `runoffPaved #7B7779` (lighter and flatter than the asphalt, so the edge of the racing surface reads); grass run-off in the environment's ground colour; barriers use the oval wall's padded face and ink cap. Venue props take their colours from `PROP_COLOURS` by material name: seats in teal with every fifth row in yellow, metal in light warm grey, roofs in pale warm grey with a darker underside, building accents in periwinkle, pit awnings in pink; marshal posts (prompt 14) in yellow blended 35% towards pink (`marshal`), so they read as trackside staff, not seating; city block walls near white (`city_wall`, tinted per block) with windows in ink blended 30% towards periwinkle (`window`).

### Venue themes (prompt 08)

Each track names one of six **environments** in its data (`venue.environment`; `woodland` since prompt 17); `ENVIRONMENTS` in the tokens holds the colours, each built from a natural colour blended towards the palette by the same rule as above. All six are daytime: same sun, same four-band sky layout, same categories and outlines. Only the colours change.

| Environment | Track | Ground and infield | Sky and haze | Scenery mix |
|---|---|---|---|---|
| `parkland` | Proving Oval | grass `#6BB267`, infield `#7EBA76` (unchanged) | as above | conifers, broadleaf trees, bushes |
| `desert` | Dustvale Bowl | sand, a dry olive infield, rust-red dry patches and hills | warm, pale yellow haze | cactus, rocks, dry bushes |
| `coastal` | Brinecliff Speedway | lush teal-green grass, a beach and flat sea bands (lighter at the shore) behind the back stretch; no hills over the sea | bright cyan | palms, some broadleaf trees and bushes |
| `plains` | Larkmoor Superspeedway | yellow-green grass with straw patches | soft | conifers, broadleaf trees, bushes |
| `parkland` | Fernhallow Park (prompt 14) | as the Proving Oval, with gravel traps `gravel` | as above | clumps of conifers and broadleaf trees, bushes, a few rocks |
| `woodland` (prompt 17) | Copperbeck Ridge | deep moss-green grass (`#4F8A4C` towards teal), darker greener hills, grey-blue ridges far off | cyan towards periwinkle, a soft green-grey haze | a forest: 2.2× the trees of an open venue of its size (`WOODLAND_DENSITY`), a little closer to the track (10 m against 12), dark pine-green conifers and broadleaf trees, some grey rocks; still within the Low budget (worst view 86 draw calls, 572k triangles) |
| `city` (prompt 14) | Port Vellamy | warm grey paving (`ground` the warm grey 20% darker), darker kerbside | cyan, a touch cooler and greyer near the horizon | city blocks instead of trees: low, mid and tall boxes (flat roofs, window bands, a shop front at street level), each tinted with one of eight light palette tints (`CITY_TINTS`) so the street reads as a row of separate buildings |

`propColoursFor(env)` gives foliage, trunks, rocks and cactus their environment colours; seats, metal, roofs and accents stay the same everywhere, so every venue reads as the same league. Each venue also lists **six of the made-up sponsors** for its billboards (`venue.sponsors`) and its **grandstand sizes** (front, each turn and back, in 24 m sections; `tall` uses the two-tier stand). Big venues thin the crowd so the seat count stays under the Low budget.

**Street signage (prompt 14).** Each city block's shop front carries one of 16 made-up shop names (`SHOP_NAMES` in `client/src/render/signage.ts`: MOLLO BAKERY, PIER & PAGE BOOKS, FENWICK CYCLES, SALT ROW CAFE, TALLOW LAMPS, QUAYSIDE FLOWERS, BRASSLING HATS, OKRA & ONION, NIMBLE NOODLE, HARBOUR TAILOR, VELLAMY GELATO, TICKWELL REPAIRS, LUMEN OPTICS, TIDEMARK RECORDS, PEBBLE PHARMACY, KITEFOLD TOYS) in display type on a palette plate, drawn into one 16-cell atlas texture. Billboards and the start gantry at an SRL Open venue carry the SRL Open mark, and at SRL GT's Copperbeck Ridge the SRL GT mark (prompt 17). Along every barrier closer than 5 m to the road stands a 3.2 m catch fence (posts always, the mesh only at High).

### Light, sizes and motion

| Token | Value |
|---|---|
| Sun | one directional light, yellow + 82 % white, from the upper left |
| Ambient | flat teal-grey fill (never a gradient) |
| Shadow level | 0.62: a face in shadow shows 62 % of its lit colour |
| Text sizes | 14 (small, the race minimum) / 16 / 20 / 34 (heading) / 40 (HUD big) / 132 px (countdown) |
| Slant | 8° on buttons, HUD blocks and race numbers |
| Corner radius | 4 px |
| Hard shadow | 4 px offset, no blur |
| Focus ring | 3 px |
| Line weight | 2 px: the 3D outline and every UI border |
| Motion | 0.12 s (fast), 0.2 s (normal), 0.25 s (countdown pop); all skipped with reduced motion |

## Liveries

Twelve schemes, one per grid slot. Each has a **main** colour (body), a **second** colour (the swoosh, rocker band and spoiler) and a **number** colour; the number always has a thick ink outline. Three derived colours (navy, coral, deep teal) extend the nine so that twelve cars stay apart.

| Car | Main | Second | Number |
|---|---|---|---|
| **Player (00)** | yellow `#FCF551` | ink | yellow |
| 1 Periwinkle | `#9082F7` | ink | yellow |
| 2 Pink | `#D35FAA` | ink | light `#ECE8E6` |
| 3 Teal | `#5CC2B0` | deep red | light |
| 4 Deep red | `#671109` | yellow | yellow |
| 5 Purple | `#BA32C6` | cyan | cyan |
| 6 Cyan | `#75E8F1` | purple | purple |
| 7 Warm grey | `#CFC5C1` | deep red | deep red |
| 8 Navy | periwinkle shade `#514D80` | pink | light |
| 9 Coral | pink–yellow blend `#E5A382` | ink | ink |
| 10 Deep teal | teal shade `#427671` | cyan | light |
| 11 Ink | `#272931` | pink | yellow |

Rules:

- **The player is the easiest car to spot**: the only yellow car, the brightest main colour, ink accents, number "00". Under a deuteranopia simulation, the nearest AI car to the player is Coral at a distance of 98 (sRGB units; above 60 reads as different). The closest pair of AI cars is Navy / Deep teal at 42, which their second colours (pink and cyan) separate.
- Every car carries the same set of decals in the same places (below); only colours, number and sponsors change.
- AI cars get sponsors by grid slot (hood sponsor `(slot × 3 + 2) mod 20`, side sponsor nine further on), so the field looks varied but stays the same every race.

### SRL Open liveries (prompt 10)

The open car shows less body and more wing, so its schemes pair a body colour with a contrasting **wing colour** (the second colour also paints the nose tip and the driver's helmet). The player keeps the stock scheme: yellow body, ink wings, number 00, so "you" is yellow in both series. No AI scheme repeats a stock scheme's main/second pair (`OPEN_LIVERIES` in `client/src/theme/tokens.ts`; a theme test checks it).

| Car | Main (body) | Second (wings, helmet) | Number |
|---|---|---|---|
| **Player (00)** | yellow | ink | yellow |
| 1 | cyan | ink | ink |
| 2 | ink | yellow | yellow |
| 3 | pink | cyan | cyan |
| 4 | teal | ink | yellow |
| 5 | periwinkle | pink | ink |
| 6 | deep red | warm grey | light |
| 7 | purple | yellow | yellow |
| 8 | warm grey | teal | ink |
| 9 | navy (periwinkle shade) | cyan | cyan |
| 10 | coral (pink–yellow blend) | purple | ink |
| 11 | deep teal (teal shade) | pink | light |

Decals on the open car: numbers on the nose (reads from the front), the engine-cover sides and the rear wing's upper element (reads from the chase camera), sponsors on the sidepods, rear-wing endplates and front wing, the SRL Open badge on the nose sides, tyre lettering. Shape rules as for the stock car: lofted rounded sections for the tub, sidepods and engine cover; bevelled plates for wings and endplates; the helmet is the one round shape so the open cockpit reads at a glance.

### SRL GT makes (prompt 17)

Four original GT bodies, one parametric script (`assets/source/models/car_gt_01.py`), each built from its make's size (`GT_DIMENSIONS` in `shared/src/car/gt.ts`, the numbers in the proportions file, nothing else from the reference models). They share the shape rules (one lofted body of rounded sections with flared arches and a pinched waist, a greenhouse loft, chamfered plates for the splitter, diffuser and wing) and the decal set, and differ in everything that makes a car recognisable. Each make reads at a glance and from the chase camera by its **silhouette** (roofline and tail), its **rear** (wing and tail lamps, which glow when braking) and, close up, its **nose**:

| Make | Silhouette | Nose (lamps and mouth) | Side | Rear |
|---|---|---|---|---|
| **CFT Racing** (set A, front engine) | The longest: a long bonnet with two raised ridges, a tall upright cabin set well back, a notchback with a short flat boot | Three slanted lamp dashes per side; a low letterbox mouth with one light blade across it | Three diagonal gills behind the front wheel | A wide wing high on two straight pylons with square endplates; two stacked bar lamps per side |
| **Brennvik** (set B, front engine) | Compact and wide: round fat arches, a long bonnet with a central vented dome, a short cabin, a long fastback glass ending in a ducktail lip | A hooded slit lamp per side; a wide rounded mouth with two small ducts | One rounded vent with a single strake | A low wing on angled endplates over the ducktail; a triangular lamp per side |
| **Ostvald** (set C, rear engine) | A low, short nose, the cabin forward, an upright rear window and a raised flat engine deck with louvres behind it; the widest rear arches | Two stacked square lamps per side; three small separate intakes | A single slot; intakes in the rear quarters, ahead of the rear wheels | A wing on tall endplates standing on the deck; a vertical bar lamp per side |
| **Ilvane** (set D, mid engine) | Cab-forward: the windscreen starts just behind the front wheels, a roof scoop, a flat louvred engine cover to a short tail | An arrowhead lamp per side; a pointed duct mouth | A deep scoop in the doors | A wing on two outboard pylons from the rear arches; one full-width lamp bar |

What they avoid (gt-proportions.md, "Signature features to avoid"): no split kidney grilles, no round lamps on upright wings, no fastback running in one curve down to a rear engine lid (Ostvald has a notch: an upright rear window, then the deck), no vertical-slat trapezoid grilles (no grille has slats), no contrasting blade panels behind the doors (every vent sits in body-coloured panels), no real make's badge, lamp shape or name. Each make's **mark** is our own SVG (`assets/source/ui/gt-make-*.svg`: CFT a slanted plate with three dashes, Brennvik two peaks on a rounded plate, Ostvald an open ring with wind lines, Ilvane a quill on a pointed oval), drawn into the decal atlas; the names come from `GT_MAKES` in `shared/src/car/gt.ts` only.

Budget: 6.5k triangles near and 1.3k far per make (the stock car: 6.3k / 1.2k). The side windows are open on the near level, so the driver's helmet (light grey with a dark visor band, the same in every livery) shows against the dark cabin; the cabin is a decal slot (`decal_cabin`, no outline), because the outline copy of its near wall would otherwise fill the window with ink.

### SRL GT liveries (prompt 17)

A GT car shows a lot of body, so its main colour carries the car and the second colour picks out the wing, splitter lip, mirrors and the swoosh. Twelve schemes for the AI field plus each make's **works** scheme, worn by the first car of that make on the grid (the make's lead driver in a championship). The player keeps yellow and 00. No scheme repeats a stock or open main/second pair (`GT_LIVERIES` and `GT_WORKS_LIVERIES` in `client/src/theme/tokens.ts`; a theme test checks it).

| Scheme | Main | Second | Number |
|---|---|---|---|
| **Player (00)** | yellow | ink | yellow |
| 1 | light (warm grey tint) | purple | ink |
| 2 | teal | pink | ink |
| 3 | periwinkle | cyan | ink |
| 4 | deep red | ink | light |
| 5 | ink | cyan | cyan |
| 6 | purple | pink | light |
| 7 | cyan | periwinkle | ink |
| 8 | pink | navy (periwinkle shade) | light |
| 9 | warm grey | ink | ink |
| 10 | navy | yellow | yellow |
| 11 | coral (pink–yellow blend) | deep teal (teal shade) | ink |
| 12 | deep teal | warm grey | light |
| CFT Racing works | light | ink | deep red |
| Brennvik works | deep teal | yellow | yellow |
| Ostvald works | purple | light | ink |
| Ilvane works | deep red | cyan | cyan |

Decals on a GT car: the number on both doors and on the roof (reads from the chase camera), a sponsor on the bonnet and on the lower doors, the SRL GT badge on the front wings, the make's mark on the nose and the tail, the make's lamps on the front wings, its mouth on the nose and its vent behind the front wheels, the league banner on the windscreen, the tail panel line and the tyre lettering.

## Cel shading

- **Material:** every lit mesh uses a toon material on one shared tone ramp (`TOON` in the tokens). Sky and effects are unlit.
- **Bands:** three hard bands at 0 / 55 / 100 % of the sun's light, switching at dot(normal, sun) = 0.02 and 0.42. Lit faces show the **exact token colour**; the shadow side shows it at the shadow level (62 %); the middle band sits between them.
- **One light:** one sun and a flat ambient fill. No hemisphere light, no point lights, no environment maps, no specular, no metalness, no tone mapping.
- **Cast shadows:** hard-edged shadow maps on High (the same 62 %); on Low a hard blob under each car, multiplied at the same level.
- **No texture noise:** surfaces are flat colour. Textures are only for things that are drawn (decals, signs, lines, the fence mesh) and are flat-coloured too.

## Outlines

**Technique: an inverted hull baked into the mesh** ([ADR 0009](../decisions/0009-cel-shaded-rendering-and-outlines.md)). Each outlined mesh carries a second, reversed copy of its triangles in the **same geometry and the same draw call**. The vertex shader pushes that copy out along smoothed normals by a fixed number of **screen pixels**, and the fragment shader paints it ink. No post-processing pass and no extra draw calls; it works with instancing and with WebGL 2 on integrated GPUs.

- **Width:** 2 px at near range (CSS pixels, scaled by the pixel ratio), the same as the UI's line weight.
- **Distance falloff:** full width up to 35 m, thinning to 45 % at 320 m, so far objects don't fill in.
- **Low preset:** 75 % width, and no outlines beyond 260 m.
- **Colour:** always ink `#272931`.

Every mesh is tagged with one category. `checkCategories()` walks the scene, and [`toon.test.ts`](../../client/src/render/toon.test.ts) builds the real world with 12 cars on Low and High and fails on any mesh that breaks this table:

| Category | Shading | Outline | Examples |
|---|---|---|---|
| `object` | toon | **yes** | cars, props, buildings, people, trees, posts, gantry, tower |
| `ground` | toon | no | track, apron, grass, paddock, car park, hills, walls along the track |
| `decal` | toon | no | numbers, sponsor decals, signs, painted lines, fence mesh, glass |
| `sky` | unlit | no | sky dome and sun disc |
| `fx` | unlit | no | blob shadows, particles, in-world UI text |

## Shape rules

Models are generated by scripts ([ADR 0008](../decisions/0008-script-generated-gltf-models.md)); these rules apply to every script.

1. **Real sizes first.** Model in metres from real references (table below). Sizes that the game rules use (car length and width, track width) are read from `shared/` at build time.
2. **Chamfer the silhouette.** The long edges of main masses (car body, plinths, slabs, roofs, frames, housings) get a chamfer of 3–15 cm, about 5–10 % of the smaller side. The toon bands then catch a thin highlight on the edge, as on a real cast or folded part. Parts thinner than about 15 cm stay square: the outline already rounds them.
3. **Slender, not chunky.** Thin members keep their real thickness (rail tubes 3.5–6 cm, truss chords 18 cm, gantry legs 32 cm). Prefer two slim members to one fat one. Never thicken a part "so it reads": the outline does that.
4. **Planes for the bands.** Use clear, flat faces with crisp angle changes so each band lands on a whole plane. Round parts use 8–14 segments (wheels 28–32 on the near car model). No subdivision or noise for its own sake.
5. **Details belong.** Every detail is attached to or set into something; nothing floats. Faces nobody can see (undersides on the ground, backs against walls) are left out.
6. **Flat detail is a decal.** Headlights, grilles, logos, numbers, lettering and window frames are decals or flat colour, not geometry.

| Object | Real dimensions in the game |
|---|---|
| Stock car | 4.6 m long, 2.0 m wide, roof at 1.21 m; tyres 0.66 m across, 0.27 m wide; track (wheel centres) 1.6 m; wheelbase 2.72 m |
| Grandstand | rows 0.85 m deep and 0.42 m high; seat pan 0.40–0.47 m above the tread, back up to 0.85 m; aisles 1.2 m; front wall 2.4 m; railing 1.1 m above the walkway; roof sheet 0.18 m |
| Start/finish gantry | 8 m clear under the truss; truss 2 m deep, 0.9 m wide; legs 0.32 m; chords 0.18 m; sign 1.5 m tall; start lamps 0.34 m across |
| Light tower | 32 m mast, 0.9 m at the base tapering to 0.52 m; lamp frame 6.4 × 3 m |
| Pit stall | three 4 m bays, 7 m deep, 4 m high; roof slab 0.24 m; dividers 0.2 m |
| Garage block | 36 × 12 × 5.5 m; six doors 4.8 × 3.8 m |
| Billboard | panel 12 × 3.6 m, 2.4 m off the ground, on two 0.22 m legs |
| Catch fence | posts 0.12 m, 3.6 m tall, top 0.9 m leaning 35° over the track |
| Footbridge | deck at 7.6 m, 3 m wide; towers 4 × 4 m |
| Spectator | seated, about 0.78 m tall |
| Tall grandstand | two tiers of 16 and 14 rows with a concourse between them; 24 m long, 29.3 m deep |
| Palm | 9–11 m trunk with a slight lean, six fronds |
| Cactus | 3–4.5 m column with two arms |
| Team truck | cab with a roof fairing, side skirts, mirrors, grille, bumper and rear doors; 16.5 m long |

Triangle budgets: car under 10k on the near model (6.3k) and 1.2k on the far model; most props 50–500 triangles; the grandstand section 2.3k, the tall section 4.0k and the gantry 1.4k (one or a few of each). Spectators are 48 triangles each (blocky torso, arms and a six-sided head) because there are thousands. The gantry and footbridge are built once per track width (`gantry_w14` … `gantry_w24`), read from the track data at model build time. The outline hull doubles every outlined mesh's triangles on the GPU (see [Performance](#performance)).

## Decals

All decals come from **one 1024² atlas drawn in code at load time** (`client/src/render/decals.ts`): nothing is downloaded, everything is flat colour with crisp edges, and the fonts are loaded first. On the car, body, glass and decals share one material and one draw call; the livery colours come from vertex colours and decals sit in a white cell so they can be tinted.

Every stock car wears, in the same places:

| Slot | What |
|---|---|
| Doors (both sides) | race number, slanted |
| Roof | race number, readable from the chase camera |
| Hood | main sponsor |
| Quarter panels | side sponsor |
| Lower doors | contingency strip: a row of small sponsor stickers |
| Fenders | SRL Stock badge |
| Windscreen | banner "SRL STOCK SERIES" |
| Nose | printed headlights and grille (stock cars wear stickers, not lamps) |
| Tail panel | bumper line, tow marks, "SIMULATED RACING LEAGUE" |
| Sides | the livery swoosh in the second colour, rising to the rear |
| Tyres | sidewall lettering: two made-up tyre brands and their marks |

Decals are realistic in placement and density, like a real stock car, but every name and mark is made up.

## Race numbers

- Display font (Saira Condensed Black), slanted 8°, fill in the number colour inside a **thick ink outline**, so a number reads at speed on any paint.
- Numbers on the doors and roof; the player is always **00**, AI cars carry their grid slot (1–11).
- Numbers 1–15 and "00" are pre-drawn in the atlas.

## Sponsors

Twenty made-up sponsors, each with a flat mark, a wordmark in the display font and colours from the palette. None is meant to be a real brand; if one turns out to clash with a real, well-known name, rename it.

| Sponsor | Line | Sponsor | Line |
|---|---|---|---|
| ZOOMBERRY | soda | BUBBLECRATE | snacks |
| GRITMORE | tyres | TORQMOSS | spark plugs |
| HALVIK | tools | GLIMMERJAR | candy |
| PELLARO | engine oil | COBALTINE | fuel |
| MAPLEFLUX | radio | SNAPRIDGE | cameras |
| BRIGHTWICK | bank | DUNEHOLT | outdoor gear |
| TOVELLO | pizza | PLINKWAVE | internet |
| HAULVANE | trucks | RUSTBELL | hardware |
| VOLTWREN | batteries | ORBITOAST | cereal |
| QUILLFAST | shipping | KESTRAFIN | insurance |

## Signage

Track signs use the decal style: ink plates, palette colours, the display font and the league marks (`client/src/render/signage.ts`).

- **Start/finish gantry:** an ink sign on both faces with chequered ends, the SRL wordmark, the track name, the SRL Stock badge and a yellow underline. Five deep-red start lamps hang under it on each face.
- **Timing tower:** an ink tower with the SRL wordmark on a periwinkle head, a yellow lap band ("GRID", "LAP n/N", "FINISH"), and the **live running order** of the top ten (positions in yellow, car numbers in light grey, the player's 00 in yellow) in the display font. In SRL GT each row also shows the car's make mark between position and number (prompt 17). It redraws only when the text changes.
- **Billboards:** one atlas per venue of 8 boards: the venue's six sponsors, one league board, one series board. The footbridge carries the league board.
- Signs are `decal` category (no outline); the structures carrying them are `object` (outlined).

## Typography and UI

### Fonts

| Use | Font | Notes |
|---|---|---|
| Display: headings, buttons, HUD numbers, race numbers, decals | **Saira Condensed Black** (900) | Slanted 8° in decals and numbers; tracking +0.03 em; uppercase for headings |
| Text: labels, body, tables, hints | **Atkinson Hyperlegible** (Regular, Bold) | Clear I / l / 1 and O / 0 |

Both are SIL OFL 1.1, committed in `assets/export/fonts/` with a [CREDITS](../../assets/CREDITS.md) row each, and loaded locally with the FontFace API (no font CDN). Fallback: `system-ui, sans-serif`.

### UI shapes

- **Panels:** ink at 94 % opacity, with a hard periwinkle shadow (4 px, no blur) on the lower right.
- **Buttons and choices:** slanted blocks (8°), 2 px border, hard shadow. Primary is yellow with ink text, secondary is periwinkle, unselected choices are raised ink.
- **Slanted blocks with rows or tall content** (standings, the position/lap panel, the debug overlay): a slant moves each edge sideways by its distance from the block's centre × tan 8°, so upright rows in a tall slanted outline drift out of it (a 12-car list drifts about 19 px at each end). Such a block is skewed **as a whole** and each text cell is skewed back upright about its own centre: every row shifts along the slant by its own offset, the text's left edge runs parallel to the outline with even padding at any length, and highlight bars (the player's row) are slanted like the outline. A block that grows with the field (the standings) is slanted from its bottom edge, so a longer list leans further right at the top instead of past the window edge. One-line blocks (speed, draft meter, wrong way) keep the simple form: a skewed outline layer behind upright content. Menu panels holding long content (start, results, pause, loading) stay upright; their buttons, choices and bars carry the slant. `tests/e2e/hud-slant.e2e.mjs` checks that every HUD block's text stays at least 6 px inside its slanted outline with 6, 8 and 12 cars at 1280 × 720, 1920 × 1080 and 800 × 600. Since prompt 12 it also checks that **no two HUD blocks come closer than 12 px** (the wrong-way warning, the tyre panel and the standings included), and that the start screen fits (below).
- **Focus:** a 3 px yellow ring outside the outline, plus a yellow accent bar on the left of the focused row. Focus never relies on colour change alone.
- **Tables:** the player's row is a yellow block with ink text; best lap is teal with "★ best"; a lap that doesn't count is deep red with "⚠ not counted" and a strike-through time.
- **Copy tone:** short, friendly, uppercase only for headings and buttons.
- `style.css` holds no colour or size of its own: it reads the custom properties that `applyTheme()` writes from the tokens (`--ui-*`, `--font-*`, `--size-*`, `--outline`, `--motion-*`).

- <a id="championship-screens-prompt-16"></a>**Championship screens (prompt 16):** one upright menu panel (760 px wide at most) like the results screen. Head: the series tag and the heading on one line. The hub has the series as two tabs (secondary buttons; the chosen one a yellow block), a muted status line ("Round 2 of 5 · Easy"), then two columns: the **calendar** (a row per round: "R1", track, laps in small text, and "✓ winner" or "▶ Next"; the next round is a yellow block with ink text, so it never relies on colour alone) and the **standings** table (pos, driver, number, points, wins; the player's row yellow). The buttons sit below: the primary action (Start season / Race round N: track / New season) and Back. The round result swaps the calendar for the race result (pos or "DNF", driver, best lap, "+points"); the fastest lap is a teal cell with a "★"; the standings show each car's gain as a teal "+N". The final screen heads with "Champion: name" (or "You are the champion!"), the player's season in one summary line (position, points, wins, podiums, best finish, fastest laps) and the final standings. The **New season** confirmation names what is lost ("Your SRL Stock season (1 of 5 rounds raced) will be lost.") with "Keep my season" first. Focus works as everywhere: ← → or ↑ ↓ (D-pad) move a ring between the buttons in order, Enter / Ⓐ presses, Esc / Ⓑ goes back. On the start screen the two modes, **Quick race** and **Championship**, are the last focusable row. Every championship screen fits a 1280 × 720 and an 800 × 600 window without scrolling (checked by `tests/e2e/championship.e2e.mjs`); below 700 px tall the rows are tighter.

## HUD layout

At 1280 × 720 and up, everything is kept to the corners so the centre of the screen stays clear for racing:

| Place | What |
|---|---|
| Top left | Standings: position, car, gap; the player's row in yellow (L or gamepad Y hides it). In SRL GT each car's make mark sits before its label (prompt 17), as in the results and championship tables (a text-height mark, so a row is no taller) |
| Top right | Position "P3 / 12" (display, 40 px, yellow), then lap, current time, last and best lap |
| Bottom right | Draft meter (cyan bar) and speed (display figures and a small "km/h" unit); above them the tyre panel (prompt 12, T or gamepad X hides it); in the pit lane the pit panel, or before the entry the "Box this lap?" hint (prompt 15) |
| Centre | Countdown digits (132 px, yellow with an ink outline, pop-in), "GO!"; the "⚠ WRONG WAY" warning on a deep-red block; on road courses (prompt 14) the track-limits banner, 18% from the top: "⚠ TRACK LIMITS · WARNING 1/3" or "⚠ TRACK LIMITS · +3 S PENALTY" in display type on a yellow block (`--ui-accent`, dark text `--ui-text-on-light`), shown for 3 s and hidden while "WRONG WAY" shows; yellow because it is a caution, not an error, and the "⚠" and the words carry it without colour |

The HUD blocks are slanted ink panels like the menus; numbers use tabular figures so they don't jitter.

- **Tyre panel (prompt 12):** a one-line slanted block (the simple form: a skewed outline behind upright content) with the four tyres as seen from above (12 × 20 px slanted shapes in a 2 × 2 grid, front on top), each filled from the bottom to its remaining life in a colour mixed from gain (fresh) to loss (worn), a muted "TYRES" label and the most worn tyre's life in display figures ("72%"). Past the wear cliff the figure gets a "⚠" and the block turns deep red, so the warning never relies on colour alone.
- <a id="pit-panel-prompt-15"></a>**Pit panel and box hint (prompt 15):** in the pit lane a one-line slanted block at the bottom right, above the tyre panel (clear of it; the e2e HUD check measures it with the timer shown): a yellow "PIT" tag (display type on `--ui-accent`, dark text), "⏲ LIMITER" while the limiter holds, the chosen service ("4 TYRES · R" / "RIGHT SIDE · R" on an oval, the "· R" only while it can still be changed) and, during the service, a timer: a slanted 70 px bar filling in `--ui-gain` and the seconds left in display figures. The "Box this lap?" hint uses the same block with normal-case text, shown before the pit entry when the tyres are near their cliff; it never shows in the lane. Both stay out of the centre of the screen, and the words (not colour) carry the meaning. In the venue the pit lane is drawn from the shared lane data (`client/src/render/pit-mesh.ts`): paved lane, a white fast-lane line and box outlines, white pit-in and pit-out lines across the lane, the concrete pit wall and the garage wall; the pit buildings stand behind the boxes.
- **Wrong way in a narrow window:** below 1100 px wide the "⚠ WRONG WAY" block uses the large text size (20 px) and less padding, so at 800 × 600 it sits clear of the standings and the position panel (it overlapped them by 6–7 px before prompt 12's gap check).
- **Make row (SRL GT, prompt 17):** under the series, only for SRL GT: four cards sharing the row, each the make's mark (24 px) beside its name over a one-line strengths line in the small text size. The row's label sits beside the cards like the small rows, and while it shows the series row does the same, so the SRL GT start screen is no taller than the others (580 px at 800 × 600; the HUD slant e2e measures all three series). The championship hub lists the four makes under the calendar ("Your make") before a season, and the makes' table there once it runs.
- **Start screen:** the league mark (96 px) and the title share one line, and the small rows (laps, opponents, difficulty, tyre wear, graphics) put their label beside the choices, two to a line, so the whole panel fits a 1280 × 720 window (567 px tall) and an 800 × 600 window without scrolling, for both series, with no text under 14 px and every row label whole and clear of its choices. The e2e check covers 1280 × 720, 1920 × 1080 and 800 × 600. Prompt 15's tyre-wear row added a line: its buttons read "Normal 1×" and "High 3×" with the multiplier in small type so they stay on one line, and in a window under 700 px tall the graphics row shares its line with Start.

## Accessibility

Contrast ratios (WCAG; target 4.5:1 for text, 7:1 for HUD numbers):

| Pair | Ratio | |
|---|---|---|
| Body text on panel | 11.3 : 1 | AAA |
| Muted labels on panel | 8.6 : 1 | AAA |
| Accent (position, titles) on panel | 12.7 : 1 | AAA |
| Draft (accent 2) on panel | 10.1 : 1 | AAA |
| Text on raised block | 9.0 : 1 | AAA |
| Ink on accent (player row, primary button) | 12.7 : 1 | AAA |
| Ink on gain (best lap) | 6.8 : 1 | AA |
| Light text on loss (warning, invalid lap) | 9.9 : 1 | AAA |
| Ink on secondary button | 4.6 : 1 | AA |
| Painted lines on asphalt | 6.4 : 1 | |

- **Colour blindness:** gain and loss stay apart under a deuteranopia simulation (distance 239) and always carry a symbol (★ ▲ / ⚠ ▼). Car liveries are checked the same way (see [Liveries](#liveries)).
- **Text size:** never below 14 px during a race.
- **Focus:** visible ring and bar on every focusable control; full keyboard and gamepad navigation.
- **Motion:** with `prefers-reduced-motion`, the countdown pop and button transitions are off.

## Do and don't

| | |
|---|---|
| ![Do: the stock car in the chosen look](images/design-language/do-car.jpg) | **Do:** flat token colours in three hard bands and a crisp 2 px ink outline. Chamfered body edges catch a thin highlight; lights and grille are decals. |
| ![Do: the 12-car grid](images/design-language/do-grid.jpg) | **Do:** twelve distinct liveries from the palette, the player yellow and easiest to spot; every car outlined the same way. |
| ![Do: the venue corner](images/design-language/do-venue.jpg) | **Do:** real proportions and slender parts (truss, railings, posts); props outlined, ground and signs not. |
| ![Do: the race HUD](images/design-language/do-hud.jpg) | **Do:** UI drawn like the game: ink panels, slanted blocks, 2 px lines, hard shadows, display figures. |
| ![Don't: soft realistic shading](images/design-language/dont-soft-shading.jpg) | **Don't:** soft, realistic shading with fog and tone mapping (the look before prompt 07): cars and props blur into the asphalt and the scene loses its graphic read. |
| ![Don't: thick outlines and two bands](images/design-language/dont-thick-outline.jpg) | **Don't** (right): thick 3 px outlines with only two bands (variant A on the style board). Next to the chosen look (left), the car goes flat and heavy and loses its rounded volume; far away, cars and fences fill in. This is where the chunky look starts. |
| ![Don't: outlines in local colour](images/design-language/dont-local-outline.jpg) | **Don't** (right): outlines in a darker shade of each object's own colour (variant C). Next to ink outlines (left), the crowd turns to brown mush and cars lose their separation from the track. Outlines are always ink. |

Also don't:

- Thicken thin parts, add bevels to everything, or use oversized wheels and rounded "toy" blocks.
- Use colours outside the token rule, gradients, or textures with noise or photos.
- Give one object in a category a different treatment (an unoutlined prop, a lit sky).
- Use real brands, league names, logos, car designs or track layouts, or copy the mood references.
- Put text below 14 px on the HUD, or show gain or loss by colour alone.

## Performance

Measured with 12 cars at 1280 × 720 (renderer numbers include the shadow pass). Frame times come from software rendering (SwiftShader, pixel ratio 1) on a machine without a GPU, so they only compare before and after; see [platforms.md](../technical/platforms.md).

| | Before (prompt 06) | After |
|---|---|---|
| Low: chase view, draw calls / triangles | 74 / 148k | 64 / 272k |
| High: chase view, draw calls / triangles | 94 / 308k | 68 / 740k |
| Low: frame time (software, mean of two runs) | 70.5 ms (14.2 fps) | 74.3 ms (13.5 fps) |
| High: frame time (software, mean of two runs) | 196 ms (5.1 fps) | 249 ms (4.0 fps) |

The outline hull doubles the triangles of every outlined mesh (mostly the crowd on High) but adds no draw calls, and the merged car material cut draw calls. Low stays within its budget: draw calls went down and frame time is about 5 % slower than before. High is about 27 % slower in software rendering, mostly from the doubled crowd triangles. The download grows by the three font files (about 0.2 MB).

## Tyre smoke and skid marks (prompt 09)

When a car slides sideways faster than 2.5 m/s (full strength at 8 m/s), its rear tyres leave **smoke** and **skid marks** (`client/src/render/tyre-fx.ts`). Both follow the rules above:
- **Smoke** is `fx`: unlit low-poly puffs (icosahedrons) in a light warm grey (warm grey tinted halfway to white), no outline, no texture. Each puff grows from 0.35 to 1.5 m and rises 0.7 m over 0.9 s, then is reused. No transparency: puffs shrink away instead of fading, so there is no sorting cost.
- **Skid marks** are `decal`: flat toon strips 0.28 m wide in a darkened warm grey, laid every 0.5 m under each rear wheel and lifted 4 cm with a polygon offset so they don't flicker. The oldest strip is reused when the pool is full.
- **One draw call each**: both are instanced pools shared by all cars. Low: 32 puffs (emitted at a third of the rate) and 200 skid strips; High: 96 puffs and 600 strips (`quality.ts`).

## Open items

- **Game name and logo:** the game still has a working title ([open question #1](../../roadmap/open-questions.md)); no game logo is designed until the name is final. The SRL wordmark is the league's mark, not the game's.
- **SRL name check:** confirm that "SRL" / "Simulated Racing League" doesn't clash with a real league or brand ([open question #38](../../roadmap/open-questions.md)). Series names "SRL Stock" and "SRL Open" are placeholders.
- **More environments:** the themes list (city, mountain, industrial, winter) in [tracks.md](../game-design/tracks.md) has five built (city since prompt 14); new ones follow the same table.
- **Night variant:** night races need their own sky bands, a moon instead of the sun, warm floodlight pools and a night shadow level. Not designed yet; it must keep the same categories, outlines and palette.
- **Open-wheel car:** planned ([cars.md](../game-design/cars.md), [proportions](../../assets/source/models/reference/open-wheel-proportions.md)), not built; it follows these rules when it is.
- **Real-GPU frame time:** measure on a mid-range laptop ([open question #32](../../roadmap/open-questions.md)).
