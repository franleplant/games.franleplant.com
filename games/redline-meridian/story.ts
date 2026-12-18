export const crew = {
  inez: ["Inez Vega", "Driver • Jackal", "#91d4ff"],
  sol: ["Sol Reyes", "Captain • Saint Agnes", "#64f6d6"],
  kit: ["Kit Benn", "Mechanic • North Well", "#ffdc65"],
  ash: ["Marshal Ash", "Meridian Authority", "#ff957f"],
} as const;
export type Voice = keyof typeof crew;
export type Line = [Voice, string];
export type Job = "run" | "guard" | "race" | "link" | "hunt" | "boss";
export type Boss = "bailiff" | "crawler" | "kite" | "marshal";
export type Bandit = "buggy" | "miner" | "sheriff" | "torch" | Boss;
export const names: Record<Bandit, string> = {
  buggy: "Jackrabbit",
  miner: "Sapper",
  sheriff: "Ranger",
  torch: "Firebug",
  bailiff: "The Bailiff",
  crawler: "Lockjaw",
  kite: "High Kite",
  marshal: "Marshal Ash",
};
type Leg = {
  name: string;
  job: Job;
  length: number;
  target?: number;
  boss?: Boss;
  waves: [number, string][];
  comms: [number, Voice, string][];
  tape: string;
  tip: string;
};
export type Choice = { name: string; text: string; effect: string; line: Line };
type Chapter = {
  title: string;
  region: string;
  hour: string;
  intro: Line[];
  out: Line[];
  picks?: [Choice, Choice];
  legs: [Leg, Leg, Leg];
};

export const pilotSafe: Line = ["inez", "Pilot’s out. I see his chute."];

// Wave scores are read from left to right, one letter per car.
// B = buggy, M = minelayer, R = ranger, T = tanker hunter, X = headliner.
export const book: Chapter[] = [
  {
    title: "Borrowed time",
    region: "Rust Basin",
    hour: "18.12",
    intro: [
      ["sol", "Inez. I stole a tanker. You still have my spare key?"],
      ["inez", "You got Saint Agnes out of impound?"],
      [
        "sol",
        "And your Jackal. Come get us before they put a boot on the wheel.",
      ],
    ],
    legs: [
      {
        name: "The getaway",
        job: "run",
        length: 1220,
        target: 3,
        tip: "Take down the raiders before the exit. Aim for the ramp on the left or boost straight through the barricade.",
        waves: [
          [1, "BB"],
          [333, "M"],
          [590, "BB"],
          [830, "R"],
          [966, "B"],
        ],
        comms: [
          [
            85,
            "kit",
            "I rewired your guns. Get behind those red cars and the sights will lock on.",
          ],
          [530, "inez", "Who’s the new voice on the radio?"],
          [
            850,
            "kit",
            "Kit. My sister’s well went dry on Tuesday. We could use that water.",
          ],
        ],
        tape: "Impound slip, 08.35. One blue coupe, twelve unpaid fines. Glovebox contains a tin of peach drops and a photograph of two girls on a diving board.",
      },
      {
        name: "Saint Agnes",
        job: "guard",
        length: 1610,
        tip: "Tail a hunter at speed to charge Deadeye. Time a pulse just before it shoots for a free counter and tanker repair.",
        waves: [
          [70, "T"],
          [450, "TB"],
          [895, "MT"],
          [1290, "B"],
        ],
        comms: [
          [
            125,
            "sol",
            "They’re cutting my hoses! Take those orange wrecks off me.",
          ],
          [
            580,
            "ash",
            "Vega. Return the last water in the basin and I’ll clear your debt.",
          ],
          [
            1120,
            "inez",
            "When you said a tanker, Sol, I pictured an empty one.",
          ],
        ],
        tape: "North Well tally. 4,130 people. Tuesday allotment, zero. Wednesday allotment, zero. Thursday, handwritten in pencil, bring pots to the freight office.",
      },
      {
        name: "Seizure order",
        job: "boss",
        length: 1390,
        boss: "bailiff",
        tip: "The Bailiff slams the brakes after firing. Evade the red lane or meet him head-on with boost.",
        waves: [
          [10, "B"],
          [240, "X"],
        ],
        comms: [
          [25, "ash", "The Bailiff will escort you back to the yard."],
          [480, "kit", "His cannon takes a second to turn. Watch that stripe."],
          [1040, "sol", "That was the last turnoff. North Well dead ahead."],
        ],
        tape: "Bailiff crew sheet. Tuesday shift cancelled. Half the yard walked out when the ration locks went on. The gun drivers got double.",
      },
    ],
    out: [
      [
        "kit",
        "That’s my sister at the front of the line. She’s wearing both my good boots.",
      ],
      [
        "sol",
        "We’ve got enough for one night here. Or a clear run to the capital if we sell the first compartment.",
      ],
      [
        "inez",
        "My old job was fitting ration locks. There’s one on this tap with my initials on it.",
      ],
      ["kit", "Then you get to tell her."],
    ],
    picks: [
      {
        name: "Fill the pots",
        text: "Leave the first compartment at North Well.",
        effect: "Earn a vote. Kit fits a faster pulse relay.",
        line: [
          "kit",
          "She gave us her hand crank. Now your pulse charges on every turn.",
        ],
      },
      {
        name: "Buy clearance",
        text: "Trade the water to the border crew for a pass.",
        effect: "Get 8 scrap. The salt crossing has a longer deadline.",
        line: ["sol", "I wrote down every house number. We’ll come back."],
      },
    ],
  },
  {
    title: "Names in salt",
    region: "Mirror Flats",
    hour: "19.03",
    intro: [
      ["sol", "Under the seat, Inez. Look at the leather book."],
      ["inez", "A deed to the Meridian spring. Forty-seven signatures."],
      [
        "sol",
        "Every town on the road owns a share. Ash buried the original. Get it to the spring by dawn and we can force a vote.",
      ],
      ["kit", "Ash owns the radio towers. Let’s borrow a few."],
    ],
    legs: [
      {
        name: "Outrun the tide",
        job: "race",
        length: 1650,
        target: 33,
        tip: "Beat the flood clock. Hold throttle to go faster. Boost across the open salt and ride blue ramps for free nitro.",
        waves: [
          [200, "M"],
          [830, "RB"],
        ],
        comms: [
          [30, "sol", "Brine coming in behind us. Floor it!"],
          [550, "kit", "Those blue kickers feed straight into the bottle."],
          [1240, "ash", "The floodgates stay shut for a reason, Vega."],
        ],
        tape: "A surveyor’s notebook. Under the white crust the river still runs east. A motorboat went down here in forty feet of water forty years ago.",
      },
      {
        name: "Pirate radio",
        job: "link",
        length: 1870,
        target: 4,
        tip: "Drive through the cyan arches to put the deed on the air. Aim for the center of each arch.",
        waves: [
          [390, "B"],
          [870, "MB"],
          [1280, "R"],
        ],
        comms: [
          [75, "kit", "Each arch buys us another frequency."],
          [720, "sol", "I can hear the fishing docks. And the hills."],
          [
            1430,
            "inez",
            "North Well, if you can hear us, send a delegate to the spring.",
          ],
        ],
        tape: "Field recording, tower six. The hiss of an empty frequency. Two voices counting out a waltz, followed by applause from an entire shift.",
      },
      {
        name: "A narrow place",
        job: "guard",
        length: 1810,
        tip: "Rangers take two shots in quick succession. Pulse through the first to cancel both. Keep the tanker alive.",
        waves: [
          [70, "TT"],
          [490, "R"],
          [900, "TM"],
          [1350, "BT"],
        ],
        comms: [
          [
            110,
            "ash",
            "Keep reading the deed. Try the small print on the back.",
          ],
          [620, "kit", "There’s a map. Half the wells are crossed out."],
          [
            1410,
            "sol",
            "Years ago the spring went salty. One bad opening and it happens again.",
          ],
        ],
        tape: "Water report. The red ticks are dated in the same hand as the deed. They mark the old brine channels. Someone has been drilling through the seals.",
      },
    ],
    out: [
      ["inez", "You knew about the brine and still let me call a vote?"],
      [
        "sol",
        "I poured the concrete on those channels. Ash tested it herself.",
      ],
      [
        "kit",
        "Somebody should check. I found a crew with a drill and two working headlights.",
      ],
    ],
    picks: [
      {
        name: "Send a survey",
        text: "Pay the salt miners in clean water to inspect the seals.",
        effect: "Earn a vote. Get a field repair at every halfway mark.",
        line: [
          "sol",
          "They’re packing a wrench for us too. Look for them halfway down each road.",
        ],
      },
      {
        name: "Strip the drill",
        text: "Give Kit the drill motor to machine tungsten rounds.",
        effect: "Every gun hit deals 22% more damage.",
        line: [
          "kit",
          "I kept the brass plate. In case they ever want the thing back.",
        ],
      },
    ],
  },
  {
    title: "The high-water line",
    region: "Port of Bells",
    hour: "20.46",
    intro: [
      ["kit", "Port of Bells. That row of lights used to be the marina."],
      [
        "inez",
        "I learned to swim here with my cousin. We’d race to the bell and back.",
      ],
      ["ash", "I always won."],
      ["sol", "You two are family?"],
      ["inez", "She’s the one who taught me to fit those locks."],
    ],
    legs: [
      {
        name: "Dry dock",
        job: "hunt",
        length: 1890,
        target: 5,
        tip: "Disable the patrol cars before the bridge ends. Get directly behind your target to tighten the spread.",
        waves: [
          [30, "BB"],
          [370, "M"],
          [690, "RB"],
          [1070, "BB"],
          [1450, "R"],
        ],
        comms: [
          [80, "ash", "They called me Lita down here."],
          [
            660,
            "inez",
            "I called you every Tuesday for two months. You never picked up.",
          ],
          [
            1360,
            "ash",
            "I was downstairs in the pump room. I’ve been sleeping there.",
          ],
        ],
        tape: "Diving club times. Lita, 43 seconds. Inez, 44. The second time was scratched out, then written back in by somebody else.",
      },
      {
        name: "Bell rope",
        job: "link",
        length: 2020,
        target: 5,
        tip: "Hit the ferry relays to lower the bridge. Brake and turn for a controlled drift if you are wide.",
        waves: [
          [250, "M"],
          [740, "BR"],
          [1310, "M"],
          [1610, "B"],
        ],
        comms: [
          [
            60,
            "sol",
            "The bridge is still up. Get those ferrymen on the radio.",
          ],
          [740, "kit", "They want a song. Something to prove we’re locals."],
          [1270, "inez", "Four fathoms and a broken bell… you finish it."],
          [1730, "ash", "…and a penny for the man who fell."],
        ],
        tape: "A silver bell clapper, stamped in block letters. On loan to the Port Authority until the river comes back.",
      },
      {
        name: "Scrap king",
        job: "boss",
        length: 1690,
        boss: "crawler",
        tip: "Lockjaw carries a rear shield and drops mines. Shoot from a side lane or pulse to disable its shield.",
        waves: [
          [10, "M"],
          [200, "X"],
          [930, "B"],
        ],
        comms: [
          [85, "kit", "That dredger’s got my old shield. The sides are bare."],
          [790, "sol", "Someone’s been dredging on dry land."],
          [1340, "inez", "There’s a valve down there. And it’s open."],
        ],
        tape: "An invoice for unmetered flow to the glassworks. Approved by the port council for the duration of the emergency. Renewed seventeen times.",
      },
    ],
    out: [
      [
        "sol",
        "They cut through my seal to feed the glassworks. The whole port knew.",
      ],
      ["ash", "I shut their taps. Give people a vote and they’ll do it again."],
      [
        "kit",
        "Give us a day to plug the leak and we could keep a hundred families in work.",
      ],
    ],
    picks: [
      {
        name: "Patch the canal",
        text: "Leave the spare armor plates to plug the leak.",
        effect: "Earn a vote. The ferry crew reinforces Saint Agnes by 50 HP.",
        line: ["sol", "They’ve welded three bells to my bumper. Hear that?"],
      },
      {
        name: "Shut the mill",
        text: "Seal the gates with concrete and keep the armor.",
        effect: "Fit 50 extra HP to the Jackal.",
        line: [
          "inez",
          "I used to get a bonus for every hundred taps I shut. That was two.",
        ],
      },
    ],
  },
  {
    title: "The second signature",
    region: "Black Glass",
    hour: "23.29",
    intro: [
      ["kit", "Sol. The second name on the deed. Is this your father?"],
      ["sol", "Mine. I was nineteen. We signed on the hood of this truck."],
      ["inez", "You have a vote."],
      [
        "sol",
        "I sold it for the first ration contract. That’s how Ash got a majority.",
      ],
    ],
    legs: [
      {
        name: "Blue shift",
        job: "guard",
        length: 2050,
        tip: "Each pulse gives Saint Agnes a little armor back. Drift through a bend to recharge.",
        waves: [
          [50, "BT"],
          [390, "TR"],
          [790, "MT"],
          [1240, "TT"],
          [1640, "RB"],
        ],
        comms: [
          [20, "inez", "How much did you get for it?"],
          [
            670,
            "sol",
            "Enough to keep eleven drivers on the road. For a month.",
          ],
          [1290, "kit", "My mother drove number nine. I remember that month."],
        ],
        tape: "Roster. Eleven trucks named for saints. Ten are crossed out. Beside number nine, a note reads, driver walked home with the plugs.",
      },
      {
        name: "Open circuit",
        job: "link",
        length: 2100,
        target: 5,
        tip: "Tag the substations to print a copy of the contract. Check the horizon for the next cyan beacon.",
        waves: [
          [40, "M"],
          [390, "R"],
          [890, "RB"],
          [1450, "MM"],
        ],
        comms: [
          [90, "kit", "Relay stations keep a copy of every sale on the road."],
          [
            790,
            "sol",
            "If you’re going to put my name on the air, spell it right.",
          ],
          [
            1590,
            "inez",
            "Here it is. One vote leased to the Authority until the next rainfall.",
          ],
        ],
        tape: "Laboratory ledger. Rainfall is defined as one millimeter in a certified gauge. Even the condensation on the solar mirrors gets counted.",
      },
      {
        name: "Heat lightning",
        job: "race",
        length: 2170,
        target: 42,
        tip: "Beat the rolling blackout. Chain blue ramps and save your boost for the gaps between them.",
        waves: [
          [130, "B"],
          [510, "R"],
          [1020, "MB"],
          [1490, "R"],
        ],
        comms: [
          [45, "kit", "Power going out behind us. Race the dark!"],
          [760, "sol", "Rain gauge at the pass. If we can get a reading…"],
          [
            1480,
            "ash",
            "Nine years of blue skies, Sol. I buy pretty good odds.",
          ],
        ],
        tape: "A letter from the pass. We have six snow fences and a kettle on the stove. The gauge is clean. The operator is bored.",
      },
    ],
    out: [
      ["inez", "Here’s your contract. The radio’s live."],
      ["sol", "Is that really necessary?"],
      ["kit", "My mother’s listening."],
    ],
    picks: [
      {
        name: "Read it out",
        text: "Ask Sol to tell the towns why he sold his vote.",
        effect: "Earn a vote. Open roadside workshops give 4 scrap per leg.",
        line: [
          "sol",
          "This is Sol Reyes, truck eleven. I’d like to start with an apology.",
        ],
      },
      {
        name: "Cut the feed",
        text: "Let Sol tell his drivers in private.",
        effect:
          "Sol marks a shortcut through the pass and doubles your drift charge.",
        line: [
          "sol",
          "I’ll call her now. Take the old postal road. No one’s watching it.",
        ],
      },
    ],
  },
  {
    title: "A millimeter",
    region: "Spine Pass",
    hour: "03.41",
    intro: [
      [
        "ash",
        "It’s snowing at the pass, Inez. If that gauge thaws the lease is over.",
      ],
      ["inez", "You know what we’re here for, Lita."],
      [
        "ash",
        "I remember swallowing a mouthful of salt by the diving board. My mother was in the hospital for a week. You were little.",
      ],
      ["inez", "I remember who pulled me out."],
    ],
    legs: [
      {
        name: "White knuckles",
        job: "hunt",
        length: 2180,
        target: 6,
        tip: "The iced road holds a slide for longer. Clear the patrols before the crest.",
        waves: [
          [40, "BB"],
          [350, "M"],
          [680, "RB"],
          [1040, "BM"],
          [1520, "RR"],
          [1810, "B"],
        ],
        comms: [
          [20, "kit", "Ice under the powder. Leave some room to slide."],
          [770, "sol", "I can see a little orange light up there."],
          [1550, "inez", "A kettle in the window. We’re close."],
        ],
        tape: "Pass register. One package of tea, eighteen letters, four hand warmers, a newspaper dated three months ago. Collected by the rain keeper.",
      },
      {
        name: "The rain keeper",
        job: "guard",
        length: 2170,
        tip: "Protect Saint Agnes while Sol warms the gauge with his radiator. Pulse before a hunter fires.",
        waves: [
          [10, "TR"],
          [360, "BT"],
          [760, "TT"],
          [1110, "MR"],
          [1430, "TT"],
          [1760, "B"],
        ],
        comms: [
          [90, "sol", "I’ve got the gauge strapped to the radiator."],
          [720, "kit", "Half a millimeter. Keep her warm."],
          [
            1420,
            "ash",
            "Stand down, Vega. My pilot can’t see through the snow.",
          ],
          [1820, "inez", "Then tell him to land."],
        ],
        tape: "Rain keeper’s log. First reading above zero since the school closed. Keeper requests a new gauge and the address of the nearest school.",
      },
      {
        name: "Dead air",
        job: "boss",
        length: 1870,
        boss: "kite",
        tip: "High Kite dives low after firing. Use those windows to shoot it or pulse to bring it down.",
        waves: [
          [65, "B"],
          [220, "X"],
          [1010, "R"],
        ],
        comms: [
          [25, "sol", "One point two. You hear that, Ash? One point two."],
          [630, "kit", "When the rotor tips red it’s coming down!"],
        ],
        tape: "Flight recorder. Repeat, the target is a rain gauge. A long silence, followed by someone laughing until they cry.",
      },
    ],
    out: [
      ["sol", "The pilot landed two miles back. His beacon’s still on."],
      ["ash", "Please. His heater won’t last till morning."],
      [
        "kit",
        "We can give him our last battery pack. Or keep it for the sprint to the spring.",
      ],
    ],
    picks: [
      {
        name: "Turn back",
        text: "Leave a charged battery with the pilot.",
        effect: "Earn a vote. His wingmates stand down at the last gate.",
        line: ["ash", "His name is Luis. I taught him to swim too."],
      },
      {
        name: "Keep driving",
        text: "Pass his coordinates to the rain keeper.",
        effect: "Keep the battery. Boost recharges 75% faster.",
        line: [
          "kit",
          "The keeper’s got a sled. I’ll stay on the line with them.",
        ],
      },
    ],
  },
  {
    title: "All the way down",
    region: "Meridian Spring",
    hour: "05.58",
    intro: [
      [
        "kit",
        "Delegates on the north terrace. They’ve been waiting all night.",
      ],
      [
        "sol",
        "I’ve got my vote back. We need four towns with us to run the spring together.",
      ],
      [
        "ash",
        "You want these keys? Come to the pump room and take them from me.",
      ],
    ],
    legs: [
      {
        name: "Roll call",
        job: "link",
        length: 2220,
        target: 6,
        tip: "Light the voting towers to wake the pumps. The arches are wide enough to catch at an angle.",
        waves: [
          [50, "B"],
          [420, "M"],
          [920, "BR"],
          [1530, "R"],
          [1840, "B"],
        ],
        comms: [
          [60, "kit", "North Well, present. Mirror Flats, present."],
          [830, "sol", "Port of Bells. Black Glass. I hear the keeper too."],
          [1650, "inez", "Open the doors, Lita. Everyone’s here."],
        ],
        tape: "Minutes from the first meeting. Motion to install locks on the taps passes by a single vote. The meeting adjourns to let the school swim team practice.",
      },
      {
        name: "Last water",
        job: "guard",
        length: 2360,
        tip: "Keep the tank intact. Target the hunters before they get a second shot.",
        waves: [
          [25, "TT"],
          [385, "RT"],
          [740, "MT"],
          [1090, "TB"],
          [1450, "TT"],
          [1750, "R"],
          [2050, "T"],
        ],
        comms: [
          [80, "sol", "Last tank of water in the basin. Let’s put it to work."],
          [710, "kit", "Pumps are dry. It’ll take every drop to prime them."],
          [
            1570,
            "inez",
            "Nine years of ration slips. And now we pour it all back in.",
          ],
        ],
        tape: "A photograph of Saint Agnes on her first day. The truck bed is full of children in bathing suits. Nobody could find a hose long enough.",
      },
      {
        name: "Blood relative",
        job: "boss",
        length: 2080,
        boss: "marshal",
        tip: "Shoot past Ash’s shield from the side. Save your pulse for her triple salvo, then ram when she closes in.",
        waves: [
          [30, "R"],
          [250, "X"],
          [820, "B"],
          [1380, "M"],
        ],
        comms: [
          [45, "ash", "Last race to the bell, Inez."],
          [620, "inez", "If you beat me, will you open the taps?"],
          [1190, "ash", "If you beat me, will you taste the water first?"],
          [1730, "inez", "Deal."],
        ],
        tape: "An envelope marked Inez. Inside is a diving medal and a tiny paper boat folded from a ration slip. On the bow, in pencil, next Tuesday.",
      },
    ],
    out: [
      ["inez", "Cold. A little iron. No salt."],
      [
        "ash",
        "You’ve got the keys. I could stay on, test every line and open the taps one street at a time.",
      ],
      ["kit", "Or crack every lock tonight. My sister could run a bath."],
      [
        "sol",
        "There’s a third motion on the table if we have the votes. Give each town a key and a gauge.",
      ],
    ],
  },
];

export const resolutions = [
  {
    name: "The long pour",
    text: "Keep Ash at the pumps. Open each district after a test.",
    lines: [
      ["ash", "I’ll need somebody to taste the second glass."],
      ["inez", "I’m free on Tuesdays."],
      [
        "sol",
        "Six months later the last ration office closed. Kit put a swimming school in the yard.",
      ],
      [
        "kit",
        "The Marshal comes by every week. Never misses a lesson. Still counts the towels.",
      ],
    ],
  },
  {
    name: "Every lock",
    text: "Give Kit the master key. Let the whole basin drink tonight.",
    lines: [
      ["kit", "North Well? Take the pots outside. It’s going to rain."],
      [
        "sol",
        "The fountains ran for three nights. On the fourth the glassworks tasted salt.",
      ],
      [
        "inez",
        "We drove clean water to the port until the canal was sealed. Ten trucks and Saint Agnes.",
      ],
      [
        "ash",
        "My cousin gets here every Tuesday. Always brings me a peach drop for the ride.",
      ],
    ],
  },
  {
    name: "Forty-seven keys",
    text: "Ratify the deed. Let the towns share the work and the water.",
    lines: [
      [
        "sol",
        "All in favor? I can’t count that many hands. Let’s call it carried.",
      ],
      [
        "ash",
        "I’ll teach them how to test for brine. After that I think I’ll go home.",
      ],
      [
        "kit",
        "Next summer we hung a new bell over the water at the port. My sister rang it first.",
      ],
      [
        "inez",
        "I made it there in forty-two seconds. Lita swears the current was with me.",
      ],
      ["inez", "We’re trying again on Tuesday."],
    ],
  },
] satisfies { name: string; text: string; lines: Line[] }[];

export const recall: Line[][] = [
  [
    ["kit", "My sister says the potatoes are boiling. Thank you."],
    ["ash", "I’ve extended your salt pass. A deal’s a deal."],
  ],
  [
    ["sol", "Survey team spotted an old cut under the bridge. Stay high."],
    [
      "kit",
      "The drill’s running. Tungsten’s hard on a gun. Harder on a ranger.",
    ],
  ],
  [
    ["sol", "Listen to the bells on that bumper. Just like Sunday."],
    ["kit", "The mill’s shut. My cousin’s filling out driver papers."],
  ],
  [
    ["kit", "My mother called. Says she’s proud of you, Sol."],
    ["sol", "Here’s the old postal road. Saves us half a mile."],
  ],
  [
    ["ash", "Luis is home. I’ve pulled two patrols off your road."],
    ["kit", "Keeper found him. Two cold feet, ten good toes."],
  ],
];
