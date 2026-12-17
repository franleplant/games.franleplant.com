export const cast = {
  mara: ["Mara Venn", "Needle · Pilot"],
  fin: ["Fin", "Needle · Deck unit"],
  sol: ["Sol Adair", "Port authority"],
  niko: ["Niko Venn", "Convoy · Bell Nine"],
  choir: ["The Choir", "Unassigned"],
  lu: ["Lu Dima", "Courier"],
  jess: ["Jess Val", "Demolition"],
  vega: ["Dr Vega", "Trauma bay"],
  sirin: ["Sirin", "Lens keeper"],
  ell: ["Ell Wen", "Reactor crew"],
  pip: ["Pip", "Bell Nine · Cadet"],
};
export type Voice = keyof typeof cast;
export type Line = [Voice, string];
export const survivors: [Voice, string, string, string][] = [
  [
    "lu",
    "Fast winch",
    "Tow 50% faster",
    "All that for a mail carrier? I’ll show you a trick with those cables.",
  ],
  [
    "jess",
    "Extra tube",
    "One more missile per salvo",
    "You’ve got room for another rack under my seat. Don’t tell Port.",
  ],
  [
    "vega",
    "Field kit",
    "Repair 15 hull at every gate",
    "I can patch you from here. Keep us lined up with the blue hoops.",
  ],
  [
    "sirin",
    "Deep scan",
    "Longer reveals and faster sonar",
    "There’s a second frequency. Listen for the beat between the beats.",
  ],
  [
    "ell",
    "Overcharge",
    "25% stronger cannon",
    "Let me unclip this little governor. Try the triggers now.",
  ],
  [
    "pip",
    "Wingmate",
    "Support fire in the last battle",
    "I flew with Niko. Give me the tail gun. Please.",
  ],
];
export const mods = [
  [
    "Twin bore",
    "Cannon damage +35%",
    "Heat sink",
    "Weapons cool twice as fast",
  ],
  [
    "Keel plate",
    "40 more hull at each checkpoint",
    "Slip drive",
    "Roll again 40% sooner",
  ],
  [
    "Swarm",
    "Two more missile tubes",
    "Capacitor",
    "Salvos recharge 40% faster",
  ],
  ["Flux net", "Kills restore 6 shield", "Surge tank", "Boost twice as long"],
  [
    "Refractor",
    "Roll reflects shots at greater range",
    "Last light",
    "Once per leg, survive a fatal hit with 35 hull",
  ],
];
export type Kind =
  | "wing"
  | "fang"
  | "mines"
  | "rock"
  | "gate"
  | "wall"
  | "spin"
  | "prison"
  | "pod"
  | "box"
  | "bomber"
  | "torpedo"
  | "shade"
  | "ammo"
  | "bell"
  | "drill"
  | "mirror"
  | "furnace"
  | "crown"
  | "heart"
  | "duel"
  | "anchor";
export type Cue = [number, Kind, number?, number?] | [number, Voice, string];
export type Leg = {
  name: string;
  order: string;
  seconds: number;
  events: Cue[];
  mode?: "escort" | "race" | "boss" | "tow" | "strike";
};
export type Chapter = {
  name: string;
  place: string;
  scene: Line[];
  legs: Leg[];
  out: Line[];
};
export const chapters: Chapter[] = [
  {
    name: "Dead letters",
    place: "The Saffron Docks",
    scene: [
      [
        "sol",
        "Needle, cut your engines. That sun has eight hours left. We’ve closed the port.",
      ],
      [
        "mara",
        "Sol, I pulled a letter out of the flare this morning. Look at the postmark.",
      ],
      [
        "sol",
        "Bell Nine? Mara, your brother’s convoy burned up eleven years ago.",
      ],
      [
        "niko",
        "…big sister, if you’re still listening, we missed the turn. There’s something singing in the gate.",
      ],
      ["mara", "That’s his voice now. He was six when he left."],
      [
        "fin",
        "I’ve charged the tow lines. Shall I inform Port we’re stealing their tug?",
      ],
    ],
    legs: [
      {
        name: "Cut the lines",
        order: "Follow the blue gates out of port",
        seconds: 32,
        events: [
          [
            0,
            "fin",
            "You’ve got the helm. Ride the blue gates to top off shields and boost.",
          ],
          [0, "gate", 0, 0],
          [4, "gate", -12, 4],
          [8, "gate", 10, 7],
          [12, "gate", 15, -6],
          [15, "mara", "Goodbye, Dock Six. Sorry about the rent."],
          [16, "gate", -6, -6],
          [19, "mines", 4],
          [20, "fin", "Proximity mines. Use the guns or fly clear."],
          [24, "mines", 6],
          [
            25,
            "fin",
            "See the Echo gauge? Those gates are sending power back from other flights.",
          ],
          [26, "gate", 3, 5],
        ],
      },
      {
        name: "Harbor patrol",
        order: "Destroy the interceptors",
        seconds: 39,
        events: [
          [
            0,
            "sol",
            "I’ve got no control over those cutters. They’re running an antique port code.",
          ],
          [0, "wing", 3],
          [
            7,
            "fin",
            "A red circle means they’ve got our range. Move or roll through the shot.",
          ],
          [12, "wing", 4],
          [
            14,
            "fin",
            "Echo link ready at a hundred percent. Two other Needles can fight beside us.",
          ],
          [16, "gate", -9, 4],
          [
            21,
            "fin",
            "Sweep a missile lock across several hulls. Release to fire the rack.",
          ],
          [25, "fang", 2],
          [31, "wing", 3],
        ],
      },
      {
        name: "Mail buoy",
        order: "Tow Bell Nine’s orange flight recorder",
        seconds: 36,
        mode: "tow",
        events: [
          [
            0,
            "lu",
            "Courier Twelve! I can see the sun through my boots. Can anybody take a passenger?",
          ],
          [1, "pod", -17, 7],
          [5, "wing", 3],
          [
            10,
            "fin",
            "Green capsules carry crew. They’ll help us if we can reach them.",
          ],
          [15, "mines", 5],
          [20, "box", 14, -5],
          [
            20,
            "mara",
            "There. A flight recorder with the same stamp as the letter. Reel it in.",
          ],
          [24, "wing", 3],
          [30, "gate", 4, -3],
        ],
      },
      {
        name: "Toll collector",
        order: "Break the customs ship’s antennae, then the bridge",
        mode: "boss",
        seconds: 0,
        events: [
          [0, "bell"],
          [
            0,
            "choir",
            "Needle, by order of Pilot Mara Venn, hold your course for dismantling.",
          ],
          [7, "mara", "That’s me. Fin, how did they get my voice?"],
          [15, "fin", "They have your shooting habits too."],
          [22, "gate", -8, 5],
        ],
      },
    ],
    out: [
      [
        "niko",
        "Log one. I taught myself to whistle. If I can do it like Mara, maybe the gate will open.",
      ],
      [
        "mara",
        "He used to fill his cheeks till he was purple. I told him that was how you did it.",
      ],
      [
        "fin",
        "There are ten more years of these. And a bearing, straight down the intake.",
      ],
    ],
  },
  {
    name: "The bone yard",
    place: "Glassfall · Outer intake",
    scene: [
      ["sol", "I can cover for you until morning. Tell me what you see."],
      [
        "mara",
        "A field of hulls in the ice. Half of them have our registration.",
      ],
      ["fin", "I count two hundred and eight Needles. Poor resale prospects."],
      [
        "sol",
        "The intake used to fold space for the slow boats. Some of it never unfolded.",
      ],
      ["mara", "Then we’ll borrow the keys from our predecessors."],
    ],
    legs: [
      {
        name: "Blue ice",
        order: "Weave through the ice belt",
        seconds: 43,
        events: [
          [0, "rock", 6],
          [
            0,
            "fin",
            "Ice will eat the guns. Use the gaps. Boost or roll to smash through.",
          ],
          [4, "gate", 12, 4],
          [7, "rock", 7],
          [10, "mines", 6],
          [12, "rock", 6],
          [14, "gate", -12, -6],
          [17, "rock", 7],
          [
            20,
            "jess",
            "I was blasting ice. Now I’m drifting in it. Green light on your left.",
          ],
          [20, "pod", -19, -4],
          [24, "rock", 8],
          [28, "gate", 7, 7],
          [31, "mines", 6],
          [34, "rock", 7],
          [37, "rock", 8],
        ],
      },
      {
        name: "Spare keys",
        order: "Strip the armor and salvage both intake keys",
        seconds: 42,
        mode: "tow",
        events: [
          [0, "prison", -15, 4],
          [
            0,
            "fin",
            "Tow the gold armor off the locksmith. Shoot the exposed hull, then winch in the key.",
          ],
          [6, "wing", 3],
          [14, "gate", 8, -6],
          [17, "prison", 17, -5],
          [
            20,
            "mara",
            "Fin, in all those dead ships, did you find any of you?",
          ],
          [25, "fin", "Yes. I left them a copy of the letter."],
          [29, "fang", 3],
          [35, "gate", 2, 6],
        ],
      },
      {
        name: "Grinding teeth",
        order: "Slip between the moving blades",
        seconds: 44,
        events: [
          [0, "spin", 0],
          [
            0,
            "sol",
            "The turbine is still turning. Watch the spokes or roll just as they hit.",
          ],
          [6, "spin", 2],
          [10, "gate", 14, 4],
          [13, "spin", 4],
          [16, "wing", 3],
          [19, "spin", 1],
          [24, "spin", 3],
          [26, "gate", -11, -5],
          [29, "spin", 5],
          [
            30,
            "mara",
            "One of those wrecks had a new paint job. Yellow. I always wanted yellow.",
          ],
          [35, "spin", 2],
          [37, "rock", 6],
        ],
      },
      {
        name: "The locksmith",
        order: "Tow off gold plates to expose the drill",
        seconds: 0,
        mode: "boss",
        events: [
          [0, "drill"],
          [
            1,
            "choir",
            "We’ve tried keys. We’ve tried explosives. We’ve tried asking nicely.",
          ],
          [10, "mara", "And yet I keep coming back."],
          [17, "gate", 11, -4],
          [27, "spin", 2],
          [33, "gate", -6, 4],
        ],
      },
    ],
    out: [
      [
        "sol",
        "A Needle got through once. Port buried the report. A whole convoy came out in her wake.",
      ],
      ["mara", "Where are they?"],
      [
        "sol",
        "They vanished after nine seconds. Every clock in the city lost a year.",
      ],
    ],
  },
  {
    name: "Nine seconds",
    place: "Pelagic cooling sea",
    scene: [
      [
        "vega",
        "All vessels, this is the hospital ship Lark. We’ve lost an engine. Children on the roof. Please slow down.",
      ],
      [
        "mara",
        "Lark was in the middle of the convoy. I can see those kids from here.",
      ],
      [
        "fin",
        "We’re in the fold now. Their nine seconds could last us a lifetime.",
      ],
      [
        "niko",
        "Lark, this is Bell Nine. I’ve got the little ones singing counts. Can you hear them?",
      ],
      ["mara", "Niko! Hold that channel open. I’m coming."],
    ],
    legs: [
      {
        name: "Red crosses",
        order: "Protect Lark · intercept red torpedoes",
        seconds: 46,
        mode: "escort",
        events: [
          [
            0,
            "fin",
            "Keep the red torpedoes off Lark. Its hull is on our left display.",
          ],
          [1, "torpedo", 2],
          [6, "torpedo", 3],
          [11, "wing", 4],
          [16, "torpedo", 3],
          [21, "vega", "One of our lifeboats is loose. I’m in it!"],
          [21, "pod", 17, 8],
          [24, "torpedo", 3],
          [29, "gate", -13, -6],
          [32, "torpedo", 4],
          [37, "torpedo", 3],
          [40, "wing", 2],
        ],
      },
      {
        name: "The long ward",
        order: "Kill the bombers before they launch",
        seconds: 54,
        mode: "escort",
        events: [
          [0, "bomber", 2],
          [2, "sol", "Those gunships are building torpedoes. Hit them first."],
          [8, "wing", 3],
          [14, "bomber", 2],
          [18, "mines", 5],
          [21, "gate", 10, 3],
          [
            24,
            "niko",
            "Mara? How old am I out there? Did we make it? Did you get my letters?",
          ],
          [27, "bomber", 2],
          [30, "mara", "I got one. I’m twenty-nine. You should be seventeen."],
          [33, "wing", 3],
          [37, "bomber", 3],
          [
            39,
            "niko",
            "Eighteen next week. I was going to ask you to teach me to fly.",
          ],
          [45, "torpedo", 4],
        ],
      },
      {
        name: "Sea of flags",
        order: "Screen Lark through the blockade",
        seconds: 52,
        mode: "escort",
        events: [
          [0, "bomber", 2],
          [1, "wing", 3],
          [5, "gate", 6, -4],
          [9, "wall", 1],
          [12, "torpedo", 3],
          [16, "wall", 0],
          [
            18,
            "vega",
            "Half our bunks are full of pilots who look just like you. They wake up screaming the same word.",
          ],
          [20, "bomber", 2],
          [25, "wall", 2],
          [27, "mara", "What word?"],
          [30, "vega", "Again."],
          [31, "gate", -10, 7],
          [33, "fang", 3],
          [36, "bomber", 2],
          [41, "torpedo", 4],
          [46, "wall", 1],
        ],
      },
      {
        name: "Outrider",
        order: "Sink the carrier before it sinks Lark",
        mode: "escort",
        seconds: 0,
        events: [
          [0, "anchor"],
          [0, "niko", "My watch just ticked. We’ve got eight seconds left."],
          [10, "gate", -9, -5],
          [17, "wing", 3],
          [22, "gate", 12, 5],
          [36, "gate", 5, -3],
        ],
      },
    ],
    out: [
      [
        "niko",
        "We made a club, all the little kids. We used to bet who’d come for us.",
      ],
      ["mara", "Who did you pick?"],
      [
        "niko",
        "You, every time. Then the first of you came through. She told us to run.",
      ],
    ],
  },
  {
    name: "Negative space",
    place: "Umbra · Solar eclipse",
    scene: [
      [
        "choir",
        "I’ll tell you how this goes. You pull them out. The sun collapses. You turn back the clock.",
      ],
      ["mara", "You’re a flight recording."],
      [
        "choir",
        "I’m what’s left when the clock turns back. All two hundred and eight of us.",
      ],
      [
        "sol",
        "Port designed a failsafe. One pilot can keep the fold running from inside. It was meant to be me.",
      ],
      [
        "fin",
        "I’ve found the lens that projects those voices. There’s a person at the controls.",
      ],
    ],
    legs: [
      {
        name: "Ghost fleet",
        order: "Ping to reveal and hit cloaked craft",
        seconds: 44,
        events: [
          [0, "shade", 4],
          [0, "fin", "Use a sonar pulse. You can’t hurt them in the dark."],
          [10, "gate", -9, 6],
          [12, "shade", 4],
          [
            16,
            "sirin",
            "I’ve shut down the lens. They can still see you. Please get me out.",
          ],
          [17, "pod", 12, -6],
          [23, "wall", 2],
          [26, "shade", 3],
          [30, "fang", 2],
          [33, "gate", 11, 5],
          [36, "shade", 4],
        ],
      },
      {
        name: "Underexposed",
        order: "Retrieve both memory reels from the shadows",
        mode: "tow",
        seconds: 45,
        events: [
          [0, "box", 18, 8],
          [0, "shade", 3],
          [
            4,
            "choir",
            "First attempt. We used the intake. Lost the lower city.",
          ],
          [8, "wall", 0],
          [10, "wall", 2],
          [13, "wing", 3],
          [17, "gate", -14, -4],
          [20, "box", -20, -7],
          [
            21,
            "choir",
            "Attempt seventy. We took the cooling sea. Everyone boiled.",
          ],
          [24, "shade", 4],
          [28, "spin", 1],
          [34, "spin", 4],
          [37, "shade", 3],
        ],
      },
      {
        name: "Totality",
        order: "Break the light barrier · boost to cover 2.4 km",
        mode: "race",
        seconds: 48,
        events: [
          [
            0,
            "fin",
            "Ride the gates for more boost. Clear the shadow before the lens fires.",
          ],
          [0, "gate", -9, -5],
          [4, "gate", 9, 6],
          [7, "wall", 0],
          [10, "gate", 18, -4],
          [14, "spin", 3],
          [16, "gate", 3, 6],
          [20, "wall", 2],
          [22, "gate", -15, -6],
          [26, "mines", 5],
          [28, "gate", 0, 4],
          [31, "spin", 1],
          [34, "gate", 12, -4],
          [38, "wall", 0],
          [40, "gate", 1, -4],
        ],
      },
      {
        name: "Sister ships",
        order: "Ping to find the real Needle and destroy it",
        mode: "boss",
        seconds: 0,
        events: [
          [0, "duel"],
          [
            0,
            "choir",
            "Attempt two hundred and nine. I remember what it cost me to get this far. Do you?",
          ],
          [10, "wing", 2],
          [14, "gate", 3, 7],
          [21, "shade", 3],
          [28, "gate", 9, -5],
          [36, "shade", 3],
        ],
      },
    ],
    out: [
      [
        "choir",
        "The last thing I remember is the lever under the seat. I pulled it. I was trying to save him.",
      ],
      ["fin", "Mara. There’s no lever under your seat."],
      [
        "mara",
        "There was. I took it out to make room for a second pair of pedals. For him.",
      ],
    ],
  },
  {
    name: "Kindling",
    place: "The foundry · Inner shell",
    scene: [
      [
        "ell",
        "Engineer Wen. I built the lever. Pull it, you trade a day of your life for a year of theirs. Now we’re out of days.",
      ],
      [
        "niko",
        "What if we let the sun go? The convoy still has its ignition fuel. We could light a smaller one.",
      ],
      [
        "sol",
        "It would take every engine you have to haul that fuel into the core.",
      ],
      [
        "mara",
        "And a tug to get you all back out. Fin, warm up the heavy winch.",
      ],
    ],
    legs: [
      {
        name: "Fire thief",
        order: "Tow blue fuel, then launch at both armored silos",
        mode: "strike",
        seconds: 32,
        events: [
          [0, "furnace", -17, 5],
          [
            1,
            "fin",
            "Winch a blue fuel cell aboard. Release a missile salvo over the red silo to sling it.",
          ],
          [1, "ammo", 7, -4],
          [8, "wing", 3],
          [13, "furnace", 17, -4],
          [
            17,
            "ell",
            "I’ve got the fuel mix. Just need a lift to the furnace.",
          ],
          [17, "pod", -10, 6],
          [22, "fang", 2],
          [25, "gate", 12, -5],
        ],
      },
      {
        name: "Hot work",
        order: "Crack three refineries with fuel cells",
        mode: "strike",
        seconds: 48,
        events: [
          [0, "furnace", 15, 6],
          [2, "ammo", -12, -3],
          [4, "shade", 3],
          [10, "wall", 1],
          [14, "furnace", -17, -6],
          [18, "wing", 3],
          [21, "gate", 8, 4],
          [
            24,
            "niko",
            "Can I have your room when we get home? I want a window facing the dawn.",
          ],
          [27, "furnace", -8, 9],
          [30, "spin", 1],
          [
            32,
            "mara",
            "We can share it. You’ll have to move the engine off the bed.",
          ],
          [34, "shade", 3],
          [39, "wall", 2],
        ],
      },
      {
        name: "Molten mile",
        order: "Outrun the chain reaction · boost through 2.4 km",
        seconds: 48,
        mode: "race",
        events: [
          [0, "gate", 6, 4],
          [2, "spin", 3],
          [5, "gate", -12, 4],
          [8, "rock", 7],
          [11, "gate", 8, -5],
          [15, "wall", 2],
          [17, "gate", 17, -6],
          [20, "rock", 7],
          [22, "gate", 6, 6],
          [24, "spin", 4],
          [26, "gate", -9, 3],
          [30, "mines", 7],
          [32, "gate", -13, -7],
          [35, "spin", 0],
          [38, "gate", 6, 2],
          [41, "wall", 1],
        ],
      },
      {
        name: "Old god",
        order: "Sling fuel into the armored guns, then fire at the core",
        seconds: 0,
        mode: "boss",
        events: [
          [0, "crown"],
          [0, "ammo", -8, -5],
          [
            1,
            "choir",
            "We built this thing out of all our ships. It’s the only body we have.",
          ],
          [12, "shade", 2],
          [19, "gate", 8, 3],
          [27, "wall", 0],
          [33, "wing", 3],
          [40, "gate", -9, -6],
        ],
      },
    ],
    out: [
      ["choir", "Mara. We’re scared."],
      ["mara", "I know."],
      [
        "fin",
        "There’s space in my memory for the whole choir. I’ll have to forget a few things. Tell me about the docks, after.",
      ],
    ],
  },
  {
    name: "A second dawn",
    place: "Meridian zero · The core",
    scene: [
      ["fin", "I am a cargo handling unit. Please state your destination."],
      ["mara", "Home, Fin. With all two hundred and nine of us."],
      [
        "sol",
        "I’ve opened the core. You’ve got one orbit to shut the old heart down.",
      ],
      [
        "niko",
        "I’ve got the fleet on a single line. See that little light on your right? That’s me.",
      ],
      ["mara", "I see you. Stay on my wing."],
    ],
    legs: [
      {
        name: "All hands",
        order: "Defend the ignition convoy",
        seconds: 54,
        mode: "escort",
        events: [
          [0, "pip", "My training skiff’s breaking up. I can still shoot!"],
          [0, "pod", 14, 6],
          [1, "bomber", 2],
          [7, "shade", 3],
          [10, "gate", 9, -5],
          [14, "torpedo", 3],
          [18, "bomber", 2],
          [24, "wing", 3],
          [
            28,
            "niko",
            "We’ve all turned our cabin lights on. So the people below can see us.",
          ],
          [30, "torpedo", 4],
          [32, "wall", 2],
          [35, "gate", -9, -4],
          [37, "bomber", 2],
          [40, "shade", 3],
          [45, "torpedo", 4],
          [48, "wing", 2],
        ],
      },
      {
        name: "The last lock",
        order: "Tow the armor and recover the two control rods",
        mode: "tow",
        seconds: 46,
        events: [
          [0, "prison", 15, 6],
          [1, "spin", 2],
          [5, "shade", 4],
          [10, "gate", 8, -4],
          [13, "wall", 2],
          [16, "prison", -15, -5],
          [
            17,
            "fin",
            "There is a song in my memory. I don’t remember learning it.",
          ],
          [20, "fang", 3],
          [24, "spin", 1],
          [
            28,
            "mara",
            "It’s a counting song. My brother taught it to a ship full of kids.",
          ],
          [31, "gate", -5, 6],
          [34, "shade", 4],
          [39, "wall", 1],
        ],
      },
      {
        name: "Heart surgery",
        order: "Strip plates, sling fuel and rupture the heart",
        mode: "boss",
        seconds: 0,
        events: [
          [0, "heart"],
          [0, "ammo", 8, -6],
          [
            1,
            "sol",
            "The heart is still defending itself. Strip the gold. Feed the red guns fuel.",
          ],
          [10, "gate", -8, 6],
          [18, "shade", 3],
          [26, "gate", -12, 4],
          [34, "wing", 3],
          [41, "spin", 3],
          [45, "gate", 14, -4],
          [55, "shade", 3],
        ],
      },
      {
        name: "Daybreak",
        order: "Tow the convoy clear · boost through 2.4 km",
        mode: "race",
        seconds: 48,
        events: [
          [0, "niko", "We’re on the line. Go, go, go!"],
          [0, "gate", 4, 5],
          [3, "spin", 2],
          [5, "gate", -12, -4],
          [8, "wall", 1],
          [10, "gate", -5, 5],
          [13, "rock", 7],
          [15, "gate", 8, 6],
          [17, "mines", 6],
          [19, "gate", 15, -5],
          [21, "fin", "The core is open. I can hear everyone singing."],
          [23, "spin", 4],
          [25, "gate", 0, -6],
          [28, "wall", 0],
          [30, "gate", -11, 7],
          [32, "rock", 6],
          [34, "gate", 1, 5],
          [36, "spin", 1],
          [38, "gate", 12, -4],
          [41, "wall", 2],
        ],
      },
    ],
    out: [
      [
        "sol",
        "You’ve got a choice, Mara. Send the fuel into the core and we get another dawn. But the new sun needs a keeper.",
      ],
      [
        "fin",
        "I can stay. I have two hundred and eight qualified pilots aboard.",
      ],
      [
        "niko",
        "Or we take the city with us and go looking for a real star. No one’s ever been that far.",
      ],
    ],
  },
];
export function ending(sun: boolean, crew: number): Line[] {
  const full = crew === 6;
  return sun
    ? [
        ["mara", "Light it, Fin. Show them what we look like in the morning."],
        [
          "choir",
          "We remember this part. The docks smell of oranges. Someone is late for school.",
        ],
        [
          "niko",
          "I can see our window. All these years and you left the light on.",
        ],
        [
          "mara",
          full
            ? "Six people volunteered to take turns at the heart. Every seventh morning, Fin brings me the mail."
            : "Every morning I take the tug out to the light and tell Fin a story about the docks.",
        ],
        [
          "fin",
          full
            ? "Parcel for Mara Venn. One flight instructor’s license. Would you like me to inform Port you’ve stolen another tug?"
            : "I am a cargo handling unit. Please tell me the one about the oranges again.",
        ],
      ]
    : [
        [
          "mara",
          "Leave the heart dark. Tell the city to cast off. We’re going to need a longer line.",
        ],
        [
          "sol",
          "I’ve wanted to say this for forty years. All districts, you are cleared for departure.",
        ],
        [
          "fin",
          full
            ? "Six volunteers have charted a course to a yellow star. We will arrive on your brother’s thirtieth birthday."
            : "The city is under tow. I’ve left the arrival date blank.",
        ],
        [
          "mara",
          "Some nights I wake up with my hand under the seat. Then I hear the whistle from the other bunk.",
        ],
        ["niko", "Lesson one, big sister. Show me how to turn."],
      ];
}
