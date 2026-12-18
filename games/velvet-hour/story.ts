import type { RecordBook } from "./engine.ts";

export type Line = [number, string];
export type Script = {
  lines: Line[];
  find: string;
  issue: string;
  choices: [string, string];
  letter: [string, string];
};
export const speakers = ["Nico", "Teo", "Iva", "Orsa"];
export const acts: Script[] = [
  {
    lines: [
      [
        0,
        "A boy handed me my death warrant at supper. I gave him a pear for his trouble.",
      ],
      [1, "It’s stamped for midnight at the Clock of Saints. Who signed it?"],
      [
        0,
        "I did. Even dotted the i with a little fish. The postmaster keeps a black book of every delivery. Let’s see who paid the boy.",
      ],
    ],
    find: "Sixty deliveries to Nico, all at eleven ten. She remembers none of them. Tonight a hand has crossed out the hour. “Pay the boy double to go before supper. Iva Argenti, soprano.”",
    issue: "A bailiff is coming up the steps. What happens to the book?",
    choices: [
      "Let Teo forge a fresh page to pay the boy a pension.",
      "Leave the singer’s page in the stove. Hide her trail.",
    ],
    letter: [
      "The pear",
      "You asked me how I knew you’d be at the fish stall. Signora, it’s the only place left that trades in pears. You always give me one. My sister saves the seeds.",
    ],
  },
  {
    lines: [
      [2, "You’re early. We usually do this with twelve minutes to spare."],
      [0, "Did you send me this?"],
      [
        2,
        "I found the order in my own score. Every night at twelve the clock takes the last hour from us. Listen to the duet we sang last night.",
      ],
      [1, "The brass men are already packing up the cylinders. Hurry."],
    ],
    find: "The duet ends in a whisper. “Barges nine and twelve. They’re taking locksmiths out in chains to crack the bank vaults. Iva, get me to Customs before the next auction.” Nico knows her own voice.",
    issue: "One cylinder can travel safely in Iva’s padded coat.",
    choices: [
      "Keep the prison barge numbers for Teo’s missing guild.",
      "Save Iva’s duet with Nico. She’s kept a promise for sixty nights.",
    ],
    letter: [
      "A soprano’s rider",
      "My contract ends at eleven. Last week the stagehand found a second set of my costumes in the cellar, every hem soaked in brine. I have never set foot on a barge. Have I?",
    ],
  },
  {
    lines: [
      [
        2,
        "The Regent auctions an hour of perfect alibis. You could rob the mint in front of a thousand witnesses. Let me sing the watch off your backs.",
      ],
      [1, "I fitted every one of those cages. The contract said livestock."],
      [
        0,
        "Then you know how to open them. Find the buyers’ seals on the bills.",
      ],
    ],
    find: "Each bill names a buyer, a vault and the locksmith hired to open it. Teo finds his own name on tomorrow’s list. Under the glassmaker’s seal is a tiny fox. Nico’s family crest.",
    issue: "The customs skiff has room for one shipment.",
    choices: [
      "Send Teo’s stolen keys to the barge crews.",
      "Give the chorus copies of the names to read on stage.",
    ],
    letter: [
      "Freight class B",
      "The forms say twelve hands per cage. My little boy was too small to count. I put him in the basket with the lamp oil and told him it was a trip to the moon.",
    ],
  },
  {
    lines: [
      [
        0,
        "Orsa Riva built the clock. When I was small I used to sleep under her bench. It was the only way to see my mother.",
      ],
      [
        1,
        "My father sailed with a glass locket she made. He could press it to his ear and hear me reading at the kitchen table.",
      ],
      [
        0,
        "She used to photograph her inventions on blue glass. Find those plates before the furnaces melt them down.",
      ],
    ],
    find: "The clock stores every stolen hour in a brass heart. Orsa built a way to send a memory home, matching a voice to the loops of its owner’s handwriting. The Regent crossed it out in red.",
    issue: "The glass begins to split in the heat.",
    choices: [
      "Help Teo trace the gears on his shirtsleeve.",
      "Help Iva copy the voice patterns onto her fan.",
    ],
    letter: [
      "Orsa’s field notes",
      "First trial. A deckhand in the Arctic heard his daughter lose a tooth in an apple. He sent her the sound of ice breaking up against the hull. She insists he has met a dragon.",
    ],
  },
  {
    lines: [
      [
        2,
        "The Regent’s guests have paid to remember tonight. See the rings? They can look our mothers in the face tomorrow and know what they did.",
      ],
      [0, "I’ll take three. One for each of us."],
      [
        1,
        "The gold captain has wax in his ears. I’ve got a spring in my pocket with his name on it.",
      ],
    ],
    find: "The ring gives Nico back a minute. She is bent over a desk at eleven fifty-nine, writing her own death warrant. Orsa presses a seal into the wax. “Promise me you’ll come armed this time.”",
    issue: "A fourth ring falls from a servant’s sleeve.",
    choices: [
      "Leave it with the men who built the prison locks.",
      "Give it to the stagehand who found Iva’s wet skirts.",
    ],
    letter: [
      "The price of entry",
      "To the bearer of this ring, a private hour of perfect discretion. Any person who offers testimony against you will be unable to repeat it by morning. Music and supper included.",
    ],
  },
  {
    lines: [
      [
        3,
        "The Regent paid me to take an hour of grief from the bereaved. By the time I saw the barges, he had the keys.",
      ],
      [0, "Mother, why a death warrant?"],
      [
        3,
        "You tried letters first. The watch burns every word I send. A warrant has to reach the condemned with the seal intact.",
      ],
      [
        2,
        "They’ve flooded the street to cut us off. Get those wheels back on the pumps. We can still reach the tower.",
      ],
    ],
    find: "The wheels fit. Teo tests the last one while Iva calls the count from the roofs. Across the canal a hundred hands rise to follow hers. The bell strikes eleven. For once, the crew will remember what comes next.",
    issue:
      "The flood has knocked out the lights. Where will the last lantern go?",
    choices: [
      "Light Teo’s route down into the pump housing.",
      "Hoist it where every balcony can see Iva’s count.",
    ],
    letter: [
      "Instructions for a flood",
      "Knock three times on a copper pipe and your neighbours will hear. If the answer comes from below, open the cellar door. I don’t care what you’ve hidden down there.",
    ],
  },
  {
    lines: [
      [
        1,
        "Three retaining pins. One heart. Pull them free before the watch winds the clock.",
      ],
      [
        2,
        "If that heart breaks, every secret in it will ring out across the square. Some of those voices belong to people in hiding.",
      ],
      [
        0,
        "Sixty nights I’ve climbed these stairs alone. Teo, take the west stair. Iva, sing me in.",
      ],
    ],
    find: "Nico holds sixty nights of evidence in her palm. Through the brass she hears a man naming the buyers, a woman whispering an address, a child learning to read. The hammer lifts.",
    issue: "",
    choices: ["", ""],
    letter: [
      "In my own hand",
      "I taught the boy to look for the fish over the i. If he brings this to you at supper, buy him another pear. He’s been doing this longer than either of us can remember. Yours, Nico.",
    ],
  },
];
export function favor(book: RecordBook) {
  const prior = book.jobs.at(-1)?.side;
  if (!prior) return "";
  const answers = [
    [
      "The boy buys a whole basket of pears with his first payment.",
      "Iva’s dressing room is the only one the bailiffs missed.",
    ],
    [
      "Teo marks four barges on the customs chart with a shaking hand.",
      "Iva hums Nico’s part of the duet on the crossing.",
    ],
    [
      "A chorus of locks springs open in the water behind you.",
      "The names are already chalked on every wall in the foundry.",
    ],
    [
      "Teo wears the shirtsleeve pinned over his heart.",
      "Iva’s fan passes from balcony to balcony on a silk cord.",
    ],
    [
      "Three locksmiths have come down to help with the pumps.",
      "The stagehand leads the stranded chorus out through a skylight.",
    ],
    [
      "Teo has copper grease on his face. The last pump is turning.",
      "Seven streets are singing in time under Iva’s light.",
    ],
  ];
  return answers[book.jobs.length - 1]?.[prior - 1] ?? "";
}
export const verdicts = [
  {
    name: "Break the heart",
    action:
      "Let the whole city hear the evidence, including every private word.",
    end: "The Long Morning",
    text: "The clock strikes once and cracks. The Regent’s voice carries to the last fishing boat in the lagoon. By dawn the line of witnesses stretches all the way to the bridge. Nico spends the morning finding new rooms for the people whose hiding places rang out with the bells.",
  },
  {
    name: "Seal the hour",
    action:
      "Melt the heart in the foundry. Destroy the recordings and end the auctions.",
    end: "A City of Ash",
    text: "The heart burns blue until morning. The barges empty. The Regent sails home to his villa before a magistrate can name a charge. On Monday Orsa takes a seat on the courthouse steps. Every day she tells a little more of what she saw.",
  },
  {
    name: "Return to sender",
    action:
      "Use the letters to send each stolen memory back to its owner in private.",
    end: "The Morning Post",
    text: "Teo sets the tiny wheels by the loops in the letters. Iva sings each voice its note. All over the city people wake to the sound of their own lost hour. By noon the postmaster has hired six more boats to carry sealed testimony to the court.",
  },
];
export function support(book: RecordBook) {
  const teo = book.jobs.filter((j) => j.side === 1).length;
  return {
    teo,
    iva: book.jobs.filter((j) => j.side === 2).length,
    letters: book.jobs.filter((j) => j.letter).length,
  };
}
export function secret(book: RecordBook) {
  const { teo, iva, letters } = support(book);
  return teo >= 2 && iva >= 2 && letters >= 5;
}
export function coda(book: RecordBook) {
  const { teo, iva } = support(book);
  return [
    teo >= 2
      ? "Teo melts down the prison locks and casts a bell for every street."
      : "Teo stays aboard the barges until the last missing locksmith comes home.",
    iva >= 2
      ? "Iva opens the theatre doors to anyone who knows a verse."
      : "Iva tours the coast with a wax cylinder and a pocketful of names.",
    "At the fish stall Nico buys two pears. She and the boy sit on the steps, comparing notes about last night.",
  ];
}
