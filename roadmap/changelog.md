# Changelog

All notable player-facing changes to the game are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html) (scheme to be confirmed, see [conventions.md](../docs/technical/conventions.md)).

Write entries for players, not developers ("Added night races on all ovals", not "Refactored lighting system").

## [Unreleased]

### Added

- **Levels and XP:** every race you finish now earns XP: for the time you raced, your finishing position, a clean race, overtakes, laps led and the fastest lap, plus a bonus for your first win of the day. Championship rounds earn a little extra, and the end of a season more. After the race you see where every point came from and watch your bar fill; a level-up gets its own moment. Your level, your XP bar and (one day) your prestige badge sit on a player card on the main menu. Reach level 50 and you can prestige: back to level 1 with a badge, keeping everything you've unlocked. Nothing in the game is locked: levels only add cosmetics. Your progress stays on your computer.
- **The garage:** make your car your own. Pick a paint, a livery pattern, a number style, a helmet and your sponsor, separately for SRL Stock, SRL Open and each SRL GT make, and watch it turn on the stand. Every level unlocks something new, and level 50 and each prestige rank have their own exclusives. Whatever you choose, your car keeps a yellow **00** plate so you can always find it, and no rival wears your colour. You can also set your name (it shows on the results and championship standings), a title and a badge.
- **Daily and weekly challenges:** three new challenges every day and three every week, such as "Lead a lap", "Make a two-tyre pit stop on an oval" or "Win a championship round". Each daily is worth 400 XP and each weekly 1500 XP. See them under **Challenges** on the main menu; the results tell you when a race completes one, and it's ticked off. Every challenge can be done against Easy opponents. New dailies come at midnight, new weeklies on Monday.
- **Time trial:** a new mode next to Race and Championship. Take any track, any series and any GT make out alone, with no rivals and no tyre wear, and chase the clock. The HUD shows your personal best and, at every timing gate, how far ahead of or behind your ghost you are; a lap where you cut the track doesn't count. Your best lap comes back as a see-through **ghost** car to race against. Your personal bests show when you pick the track, and a new one earns XP (once per track each day). If a game update changes how the cars drive, older ghosts are marked **Outdated** and your next lap replaces them.

- **Change your controls:** Settings has a new **Controls** tab where you can give every driving and race action your own keys (two each) and gamepad buttons. If the key is already taken, the two swap and the game tells you. **Reset to defaults** brings the usual controls back. Esc always pauses. How to play and the tips in a race show your own keys.
- **Controller vibration:** your gamepad now rumbles when you touch another car, hit the wall, or run over kerbs and gravel (in browsers and pads that support it). Turn it off in Settings → Controls.
- **Ultra graphics** for strong PCs: sharper edges, finer shadows, more detail further away and a fuller crowd and venue. Choose it in Settings → Graphics. If the game runs slowly on Ultra, it suggests High or Low.

### Changed

- **Menus that fill the screen:** no more boxes in the middle of a window. Your own car stands in the academy's pit garage behind every menu, and the camera moves to a new angle for each page.
- **A new way into a race:** a title with a race running behind it, a main menu around your own car, then one choice per page: three cars side by side for the series, the four makes with their strengths as bars, a look at the real track before you pick it, and a race setup on the grid.
- **Race again in two presses:** the main menu remembers your last race and puts you back on its grid.
- **Your race gets a title:** a short shot of the grid with the track, the series and the distance before the start lights. Any key skips it.
- **The pause menu leaves the race in view** and tells you your position and lap.
- **Championship asks for the series first** and shows where each of your seasons stands.
- **The garage is all about your car:** it fills the screen, and every paint, pattern, number, helmet and decal is a picture tile. Move over one and your car tries it on, even one you haven't unlocked yet; the tile says which level unlocks it.
- **A season you can see:** the five rounds of a championship are five posters, each with its track and, once raced, its winner. The standings show the leaders and the drivers around you, with the full table one press away.
- **Results one step at a time:** your place over your own car, then the finishing order, then your XP counting up, and on a level-up your car wearing what you just unlocked. Press to skip ahead.
- **Challenges as cards** that turn teal when you've done them.
- **How to play in pictures:** small drawings and demos for steering, the draft, dirty air, pit stops and points, and your own keys as key caps.
- **A new race display:** your position and your speed are the two big things, at the lower corners next to your car. The speed has a dial, and the draft lights up on it when you're in one. Lap times appear when you cross the line and the tyres stay small until they're worn, so there's more room for the road.
- **Moments:** the game calls out a place gained and who you passed, the fastest lap, the last lap and the finish.
- **Your rivals have names** in every race, not only in a championship, and carry their own numbers. The gaps in the standings hold still long enough to read.
- **Bigger text and buttons on bigger screens:** the whole interface now grows with your window. Settings has a new **Text and buttons** choice, from 80% to 130%.
- **One bar of keys at the bottom:** it shows what the keys or buttons do on this page, for the keyboard, the gamepad or the mouse, whichever you used last. Esc or Ⓑ always goes back exactly one page.

### Fixed

- Buttons, their shadows and the text around them no longer overlap on any screen, at any window size or browser zoom. Track facts keep each number with its unit, long names wrap instead of being cut off, and warnings and tips in a race never cover each other.
- In a small window, a page that doesn't fit now scrolls and says that there's more.
- The race HUD no longer shows an empty **Penalty** line when you have no penalty.
- Championship rivals with numbers above 15 no longer carry the player's **00** on their doors and roof: they show their own numbers.
- No more seeing through the bottom of the world at the edge of a kerb: kerbs are now solid blocks, and the track, kerbs, run-off, oval aprons, infields and pit lanes meet without gaps on every track.
- The page shown on phones, tablets and browsers without 3D graphics now shows its panel clearly.
- How to play: the gamepad column for Mute now reads "In Settings".
- Windows tablets and 2-in-1s such as a Surface no longer get the "desktop browsers only" page: they open the game as before. Phones and tablets that show the page can now choose **Play anyway** if they have a keyboard or a gamepad.

### Removed

## [0.1.0] – 2026-12-14

The first release of **CFT Academy**: free to play in a desktop browser, with no ads, purchases, accounts or cookies. Your settings and championships stay on your computer.

### Added

- **Three series to race in the SRL:** SRL Stock (heavy stock cars that love to draft), SRL Open (light open-wheel cars with downforce and sharp brakes) and SRL GT, with four GT makes (CFT Racing, Brennvik, Ostvald and Ilvane), each with its own strengths and engine note.
- **Seven tracks:** the Proving Oval, Dustvale Bowl, Brinecliff Speedway and Larkmoor Superspeedway on the ovals; Fernhallow Park and Copperbeck Ridge on the road courses; and the Port Vellamy street circuit. Each venue has its own look.
- **Quick races** against up to 11 AI drivers at Easy or Medium, with your choice of laps, field size and tyre wear.
- **Championships:** a five-round season for each series against the same eleven rivals, with points, a bonus for the fastest lap, standings after every round and a champion at the end. Your season is saved after every round. If a round goes wrong you can retire from it in the pause menu: no points for that round, and the season carries on.
- **Racing that rewards skill:** drafting on the straights, tyres that wear and lose grip, pit stops (four tyres, or only the right side on an oval), track limits on the road courses, and reverse to get out of trouble.
- **Sound:** every car has its own engine note with gear changes; you hear the cars around you pass left and right, the tyres squeal when you slide, kerbs rumble, gravel crunches, the wind rushes (and quiets in a draft), the crowd cheers by the main grandstand, the pit limiter beeps and the air guns rattle at your stop, with countdown beeps, a finish fanfare, menu music and menu clicks. Press M to mute or unmute the sound anywhere.
- **Keyboard and gamepad** controls, both at once if you like; tap the steering keys to steer.
- **How to play:** every control for keyboard and gamepad, and short pages on driving, drafting, track limits, tyres and pit stops, and championship points, from the title screen or the pause menu.
- **Settings:** master, engine, effects and music volume, mute, graphics (Low or High) and first-race hints. Changes apply at once and are remembered.
- **First-race hints:** a few short tips during your first races (steering by tapping, drafting, worn tyres, reversing out of trouble), each shown once.
- **About:** the version, the credits and what the game keeps on your computer.
- If the game runs slowly on High graphics, it suggests switching to Low.
- On a phone or tablet, or in a browser without 3D graphics (WebGL2), a page explains that the game runs in a desktop browser for now and that an iPhone version is planned.
