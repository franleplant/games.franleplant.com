export const cast = ["Lia Cruz", "Ren Mori", "Keeper Ada", "Eclipse"];
export type Line = readonly [speaker: number, words: string];
export const bosses = [
  "Leviathan",
  "Bastion",
  "Vesper",
  "Razor",
  "Cathedral",
  "Eclipse",
];
export const sectors = [
  "The Lantern Coast",
  "The Glass Sea",
  "Port Ten",
  "The Sun Dial",
];
export const tasks = {
  light: ["Light the buoys", "Hold the line across the green circle"],
  escort: ["Guard the beacon", "Destroy marked ships before they ram"],
  intercept: ["Stop the runners", "Cut down marked ships before they escape"],
  survive: ["Ride the current", "Dodge the red minefields"],
  reflect: ["Return fire", "Dash as bullets touch the line"],
  hunt: ["Hunt the guardian", "Sweep the line across the guardian"],
  boss: ["Destroy the guardian", "Cut across the core and pull away"],
  classic: ["Survive the swarm", "Tether kills score double"],
};
export type Task = Exclude<keyof typeof tasks, "boss" | "classic">;
type Chapter = {
  name: string;
  sea: number;
  boss: number;
  tasks: [Task, Task, Task];
  intro: [Line, Line];
  waves: [Line, Line, Line, Line];
  victory: Line;
};

export const chapters: Chapter[] = [
  {
    name: "Last Watch",
    sea: 0,
    boss: 1,
    tasks: ["light", "survive", "light"],
    intro: [
      [
        0,
        "At six this morning every lighthouse went dark. My mother was on watch at the last one.",
      ],
      [
        1,
        "Her lamp just blinked, Lia. Three short, three long. Get your wings out.",
      ],
    ],
    waves: [
      [1, "Stretch our line across the green buoys. Hold it till they light."],
      [0, "Watch the red circles. Mines under the chop."],
      [1, "More buoys. Pass the wire right over them."],
      [0, "Bastion is sitting on the cable. Cut across its back!"],
    ],
    victory: [
      2,
      "Lia? If you can hear me, follow the little red boat. I left you the key.",
    ],
  },
  {
    name: "Red Boat",
    sea: 2,
    boss: 2,
    tasks: ["escort", "light", "escort"],
    intro: [
      [0, "That's her launch. I know the patch on the bow. I put it there."],
      [1, "Someone's steering it from shore. Let's get it past the reef."],
    ],
    waves: [
      [0, "Keep the marked raiders off the beacon."],
      [1, "The channel's dark ahead. Light a path."],
      [0, "Boat's moving again. Cover her bow."],
      [1, "Vesper's out of the deep. Watch those tentacles."],
    ],
    victory: [
      0,
      "The key is a strip of paper. Twelve names, all scratched out. Mine's the last one.",
    ],
  },
  {
    name: "Paper Fleet",
    sea: 0,
    boss: 3,
    tasks: ["intercept", "survive", "intercept"],
    intro: [
      [1, "Those names belong to the old rescue crew. My dad flew with them."],
      [
        0,
        "The raiders just turned for the mainland. If one gets through, they'll find the families.",
      ],
    ],
    waves: [
      [1, "Cut off the marked runners before they reach the far side."],
      [1, "Current's turning. Stay clear of the mines."],
      [0, "Another pack of runners. Take the gaps between them."],
      [0, "Razor at full speed. Keep your dash in reserve."],
    ],
    victory: [
      1,
      "Dad's name had a number next to it. It's a radio frequency. Listen.",
    ],
  },
  {
    name: "White Noise",
    sea: 3,
    boss: 0,
    tasks: ["survive", "hunt", "light"],
    intro: [
      [
        2,
        "Keepers of the north station. This is Ada Cruz. I need a volunteer to hold the sun down.",
      ],
      [0, "That's a recording. I was eight when she made that call."],
    ],
    waves: [
      [0, "Ice moving fast. Drift with it, then dash clear."],
      [1, "Bastion's covering the station. Take out the shell."],
      [0, "Run the line over those frozen relays."],
      [1, "Leviathan, dead ahead. Keep the wire sawing."],
    ],
    victory: [
      2,
      "Ren, your father answered that night. I'm sorry it took me this long to tell you.",
    ],
  },
  {
    name: "Ice Mirror",
    sea: 3,
    boss: 4,
    tasks: ["reflect", "intercept", "reflect"],
    intro: [
      [1, "All those years they told me he got lost in a whiteout."],
      [
        2,
        "He took his fighter inside the weather engine. For thirteen years he's been keeping it asleep.",
      ],
    ],
    waves: [
      [0, "Dash as their shots touch the line. Send them back."],
      [1, "Stop those runners. I want every second of this tape."],
      [0, "We need more return fire. Let the bullets get close."],
      [1, "Cathedral carries a whole fleet in its ribs. Bring it down."],
    ],
    victory: [
      3,
      "Keeper Mori has completed his watch. His replacement is overdue.",
    ],
  },
  {
    name: "The Spare Key",
    sea: 2,
    boss: 1,
    tasks: ["light", "escort", "hunt"],
    intro: [
      [0, "You scratched out my name. You went in there instead of me."],
      [2, "I had the key, love. Somebody had to open the door."],
    ],
    waves: [
      [1, "Trace the buoys to find the door."],
      [2, "Guide the beacon under the ice. Don't let them touch it."],
      [0, "Vesper has the gate. Break it loose."],
      [1, "A second shell, bigger than the first. Watch for the volley."],
    ],
    victory: [
      2,
      "There are two sockets here. The second one's been painted over. Find the plans at Port Ten.",
    ],
  },
  {
    name: "The Shipwrights",
    sea: 4,
    boss: 2,
    tasks: ["survive", "intercept", "hunt"],
    intro: [
      [1, "Port Ten still has power. Look at the lights along the cranes."],
      [
        0,
        "They're welding by hand. Every yard in the city is building the same little red boat.",
      ],
    ],
    waves: [
      [1, "Stay above the mines. This tide will drag us sideways."],
      [0, "Runners inbound. Hold them outside the yards."],
      [1, "Razor's coming back around. Cut across the nose."],
      [0, "Vesper is above the shipyard. Let's give the welders some room."],
    ],
    victory: [
      1,
      "Found the plans. The engine was meant to run on a thousand little generators, all linked.",
    ],
  },
  {
    name: "Copper Choir",
    sea: 4,
    boss: 4,
    tasks: ["escort", "reflect", "escort"],
    intro: [
      [
        0,
        "Each boat carries a coil from an old lighthouse. We can string them across the bay.",
      ],
      [1, "Like the wire between our ships. Let's see how much they can take."],
    ],
    waves: [
      [1, "First coil in the water. Protect the green beacon."],
      [0, "Dash to turn their shots into power for the coils."],
      [1, "Last boat is running slow. Stay with it."],
      [0, "The carrier's back. Get the line under its wings."],
    ],
    victory: [
      3,
      "One thousand keepers. One thousand chances for the wire to break.",
    ],
  },
  {
    name: "Open Circuit",
    sea: 1,
    boss: 3,
    tasks: ["hunt", "light", "hunt"],
    intro: [
      [
        2,
        "A wave took out the western pier. We've got a gap in the circuit, two miles wide.",
      ],
      [1, "That's a long way to stretch a wire. Good thing we brought wings."],
    ],
    waves: [
      [0, "Leviathan is in the gap. Hit the core."],
      [1, "Line up the new relays before the current shifts."],
      [0, "Here comes the carrier. Pull its guns away from the boats."],
      [1, "Razor on our tail. Break left on my mark. Now!"],
    ],
    victory: [
      2,
      "The gap is closed. Every lamp on the coast just turned toward the same point in the sea.",
    ],
  },
  {
    name: "False Dawn",
    sea: 5,
    boss: 0,
    tasks: ["reflect", "survive", "hunt"],
    intro: [
      [0, "There's a sunrise under the water. Ren, I can see the bottom."],
      [3, "You have come to relieve the keeper. Which of you will stay?"],
    ],
    waves: [
      [1, "Feed its fire back into the ring. Dash now."],
      [0, "The whole sea is turning. Mind the red zones."],
      [1, "Bastion's on the hinge. Crack it open."],
      [0, "Leviathan's between us and the dial. Take another pass."],
    ],
    victory: [
      1,
      "I can see Dad's fighter down there. The canopy's open. His chute is gone.",
    ],
  },
  {
    name: "Long Way Home",
    sea: 5,
    boss: 4,
    tasks: ["intercept", "hunt", "reflect"],
    intro: [
      [
        2,
        "Ren, there's a man here who wants to hear your voice. He's got your laugh.",
      ],
      [1, "Tell him to hang on. Tell him I kept the house."],
    ],
    waves: [
      [0, "Runners headed for the escape pods. Cut them off."],
      [1, "Razor. I'll take the nose, you take the tail."],
      [0, "Dash through the fire. Give the boats one last charge."],
      [1, "Cathedral is blocking the exit. Both engines, full burn."],
    ],
    victory: [
      2,
      "The pods are clear. When the black sun opens its eye, put your wire through it.",
    ],
  },
  {
    name: "The Last Sunrise",
    sea: 5,
    boss: 5,
    tasks: ["hunt", "hunt", "hunt"],
    intro: [
      [3, "I was built to weather every storm. I have never seen one end."],
      [0, "Then stay on the line. We'll watch the sky clear together."],
    ],
    waves: [
      [1, "Bastion. One last shell to break."],
      [0, "Vesper's holding the second lock. Cross the core."],
      [1, "Last guardian. Light up Leviathan."],
      [3, "The eye is open. Let me see the morning."],
    ],
    victory: [
      2,
      "I can hear a thousand boats calling at once. Lia, who gets the first word?",
    ],
  },
];
export const endings: { choice: string; title: string; lines: Line[] }[] = [
  {
    choice: "Call the families",
    title: "Open channel",
    lines: [
      [
        0,
        "Mum, put everybody on. Start with the names on that piece of paper.",
      ],
      [
        2,
        "The harbor heard thirteen years of birthday messages before the tide came in.",
      ],
      [
        1,
        "Dad asked if the porch still creaks. I told him I saved that repair for him.",
      ],
      [
        0,
        "Every morning at six, a thousand people turn their lamps toward the sea. I take the first watch.",
      ],
    ],
  },
  {
    choice: "Answer Eclipse",
    title: "A light of its own",
    lines: [
      [
        0,
        "Keep the channel open for one more voice. Eclipse, what can you see?",
      ],
      [3, "A man holding his son. Salt on a window. The shadow of a bird."],
      [
        2,
        "We put the last piece of the engine in the lighthouse lens. It turns twice a minute.",
      ],
      [
        1,
        "When a boat comes in after dark, the light follows it all the way home.",
      ],
    ],
  },
];
export const alerts = {
  ready: [1, "Overload ready."],
  down: [0, "I'm hit. Get inside the green ring."],
  other: [1, "Lost an engine. Bring it in close!"],
  saved: [1, "Back on the line!"],
  critical: [2, "The beacon's failing. Get those ships off it!"],
  loss: [2, "Signal lost. Pilots, do you copy?"],
  time: [0, "Ten seconds. Make it count."],
} satisfies Record<string, Line>;
export const allLines = [
  ...chapters.flatMap((c) => [...c.intro, ...c.waves, c.victory]),
  ...endings.flatMap((e) => e.lines),
  ...Object.values(alerts),
];
