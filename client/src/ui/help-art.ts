/**
 * The pictures of How to play (prompt 22): small scenes from above in the game's own shapes and
 * colours, each telling its rule at a glance; a few move, slowly, unless the player asked for
 * less motion (help.css). Drawn as SVG in code; the colours are classes in help.css.
 */
const NS = "http://www.w3.org/2000/svg";

/** The picture's own units; what matters stands in the middle 180. */
const LEFT = -66;
const W = 312;
const H = 104;

type Shape = readonly [
  tag: string,
  attributes: Readonly<Record<string, string | number>>,
  ...children: Shape[],
];

function make([tag, attributes, ...children]: Shape): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  node.append(...children.map(make));
  return node;
}

const rect = (cls: string, x: number, y: number, width: number, height: number): Shape => [
  "rect",
  { class: cls, x, y, width, height },
];
const path = (cls: string, d: string): Shape => ["path", { class: cls, d }];
const group = (cls: string, transform: string, ...children: Shape[]): Shape => [
  "g",
  { class: cls },
  ["g", { transform }, ...children],
];

/** A car from above, 44 × 20, its nose to the right, its centre at 0, 0. */
function car(cls: string, x: number, y: number, turn = 0, wheels = 0, motion = ""): Shape {
  const wheel = (wx: number, wy: number, steer: number): Shape => [
    "rect",
    {
      class: "ha-tyre",
      x: -5,
      y: -2.5,
      width: 10,
      height: 5,
      transform: `translate(${wx} ${wy}) rotate(${steer})`,
    },
  ];
  return group(
    motion,
    `translate(${x} ${y}) rotate(${turn})`,
    wheel(-13, -10, 0),
    wheel(-13, 10, 0),
    wheel(13, -10, wheels),
    wheel(13, 10, wheels),
    path(`ha-body ${cls}`, "M-22 -9 H12 L22 -6 V6 L12 9 H-22 Z"),
    path("ha-glass", "M-9 -6.5 H4 L9 -5 V5 L4 6.5 H-9 Z"),
    path(`ha-body ${cls}`, "M-7 -5 H1 V5 H-7 Z"),
  );
}

const arrow = (cls: string, x: number, y: number, turn: number): Shape => [
  "path",
  {
    class: cls,
    d: "M-12 -4 H2 V-10 L13 0 L2 10 V4 H-12 Z",
    transform: `translate(${x} ${y}) rotate(${turn})`,
  },
];

const ROAD = [rect("ha-ground", LEFT, 0, W, H), rect("ha-road", LEFT, 18, W, 68)] as const;
const EDGES = [rect("ha-line", LEFT, 20, W, 3), rect("ha-line", LEFT, 81, W, 3)] as const;

/** What is in each picture. */
const PICTURES = {
  steer: [
    ...ROAD,
    ...EDGES,
    path("ha-trace", "M8 66 L40 66 L56 58 L74 58 L90 46 L112 44"),
    car("ha-you", 130, 42, -8, -26, "ha-sway"),
    arrow("ha-mark", 118, 13, -90),
    arrow("ha-mark ha-dim", 146, 94, 90),
  ],
  brake: [
    rect("ha-ground", LEFT, 0, W, H),
    path("ha-road", "M-66 26 H96 A60 60 0 0 1 156 86 V104 H100 V92 A10 10 0 0 0 90 82 H-66 Z"),
    path("ha-line-stroke", "M-66 29 H96 A57 57 0 0 1 153 86 V104"),
    rect("ha-brake-zone", 18, 30, 46, 50),
    car("ha-you", 74, 55),
    rect("ha-light", 46, 47, 6, 5),
    rect("ha-light", 46, 58, 6, 5),
  ],
  draft: [
    ...ROAD,
    ...EDGES,
    path("ha-wake", "M116 44 L30 32 V72 L116 60 Z"),
    path("ha-wake ha-wake-2", "M116 47 L62 40 V64 L116 57 Z"),
    car("ha-rival", 136, 52),
    car("ha-you", 62, 52, 0, 0, "ha-tow"),
  ],
  limits: [
    rect("ha-ground", LEFT, 0, W, H),
    path("ha-road", "M-66 14 H112 A58 58 0 0 1 170 72 V104 H116 V80 A14 14 0 0 0 102 66 H-66 Z"),
    path("ha-kerb", "M80 69 H102 A11 11 0 0 1 113 80 V98"),
    path("ha-trace ha-bad", "M10 50 L60 60 L96 86 L126 100"),
    car("ha-you", 88, 84, 34),
    ["path", { class: "ha-warn", d: "M34 74 L52 102 H16 Z" }],
    rect("ha-ink", 32, 83, 4, 9),
    rect("ha-ink", 32, 95, 4, 4),
  ],
  wear: [
    rect("ha-plain", LEFT, 0, W, H),
    ...[0, 1, 2, 3].flatMap((i): Shape[] => {
      const x = 14 + i * 41;
      const left = [64, 44, 22, 8][i] ?? 0;
      const cls = i < 2 ? "ha-good" : i === 2 ? "ha-worn" : "ha-gone";
      return [
        ["rect", { class: "ha-tyre-big", x, y: 16, width: 30, height: 74, rx: 7 }],
        ["rect", { class: cls, x: x + 6, y: 21 + (64 - left), width: 18, height: left, rx: 2 }],
      ];
    }),
  ],
  pit: [
    rect("ha-ground", LEFT, 0, W, H),
    rect("ha-road", LEFT, 0, W, 34),
    rect("ha-line", LEFT, 30, W, 3),
    path("ha-road", "M0 34 L38 58 H142 L180 34 V44 L148 94 H32 L0 44 Z"),
    rect("ha-box", 66, 60, 56, 30),
    car("ha-you", 94, 75, 0, 0, "ha-stop"),
    arrow("ha-mark", 26, 50, 32),
    arrow("ha-mark", 158, 50, -32),
  ],
  service: [
    rect("ha-plain", LEFT, 0, W, H),
    car("ha-you", 48, 52, -90),
    ...[
      [38, 39],
      [58, 39],
      [38, 65],
      [58, 65],
    ].map(([x = 0, y = 0]): Shape => rect("ha-new", x - 3, y - 6, 6, 12)),
    car("ha-you", 132, 52, -90),
    ...[
      [142, 39],
      [142, 65],
    ].map(([x = 0, y = 0]): Shape => rect("ha-new", x - 3, y - 6, 6, 12)),
    rect("ha-line", 89, 14, 2, 76),
  ],
  season: [
    rect("ha-plain", LEFT, 0, W, H),
    ...[0, 1, 2, 3, 4].map((i): Shape => {
      const next = i === 2;
      return [
        "path",
        {
          class: next ? "ha-poster ha-next" : i < 2 ? "ha-poster ha-done" : "ha-poster",
          d: next ? "M-14 -34 H20 L14 34 H-20 Z" : "M-10 -20 H14 L10 26 H-14 Z",
          transform: `translate(${20 + i * 35} ${next ? 50 : 58})`,
        },
      ];
    }),
  ],
  points: [
    rect("ha-plain", LEFT, 0, W, H),
    rect("ha-step ha-first", 66, 34, 48, 60),
    rect("ha-step", 18, 54, 48, 40),
    rect("ha-step", 114, 66, 48, 28),
    [
      "path",
      { class: "ha-star", d: "M90 6 l4 8 9 1 -6.5 6 1.5 9 -8 -4.5 -8 4.5 1.5 -9 -6.5 -6 9 -1 Z" },
    ],
  ],
  retire: [
    rect("ha-ground", LEFT, 0, W, H),
    rect("ha-road", LEFT, 50, W, 44),
    rect("ha-line", LEFT, 50, W, 3),
    rect("ha-box", 100, 6, 58, 32),
    car("ha-you", 129, 22),
    car("ha-rival", 60, 74),
    car("ha-rival", 118, 74),
    rect("ha-ink", 26, 6, 4, 38),
    ...[0, 1, 2, 3, 4, 5].map(
      (i): Shape =>
        rect(i % 2 ? "ha-ink" : "ha-line", 30 + (i % 3) * 11, 6 + Math.floor(i / 3) * 10, 11, 10),
    ),
  ],
} as const satisfies Record<string, readonly Shape[]>;

export type HelpPicture = keyof typeof PICTURES;

export function helpPicture(name: HelpPicture): SVGElement {
  const svg = make([
    "svg",
    { class: `help-art art-${name}`, viewBox: `${LEFT} 0 ${W} ${H}`, "aria-hidden": "true" },
    ...PICTURES[name],
  ]);
  return svg;
}
