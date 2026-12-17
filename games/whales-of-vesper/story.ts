export type Speech = [string, string];
export const intro: Speech[][] = [
  [
    ["Vesper Radio", "Altitude loss, nine hundred feet. All keepers to your bells."],
    ["Unknown · channel 7", "Rowan? Pick up. I can see your little red roof from here."],
    ["Rowan", "Kit? We buried an empty coat for you seven years ago."],
  ],
  [
    [
      "Kit",
      "Take the line across the orchard. Aim for the brass hoops. Remember how we used to steal pears up here?",
    ],
    ["Rowan", "You'd shake the whole branch. I'd have to catch them in my shirt."],
    [
      "Kit",
      "I need the sun on the lift. Turn those three mirrors till you can see the light run all the way through.",
    ],
  ],
  [
    ["Vesper Radio", "Lightning front. Blue canopies are grounded. Cross in the quiet after each flash."],
    ["Kit", "Cut both breakers. Then set the rod at the junction and get back to the lift."],
    ["Rowan", "What's drawing all this power?"],
    ["Kit", "You signed the order for it. Year of the hard frost. Look at the plates on the breakers."],
  ],
  [
    ["Rowan", "That's a baby. They've driven six pins into its harness."],
    ["Kit", "That's my little August. I used to feed him through a pipe. He'd sing when he was full."],
    [
      "Kit",
      "Open the red levers out on the wings. Shoot each pin while it's bright. Hurry, before the gears pull them back in.",
    ],
  ],
  [
    [
      "August · Kit's voice",
      "All the adults are coming back for August. The Crown can send them one last order.",
    ],
    ["Rowan", "There are twelve thousand people in this city. I can't choose for them."],
    ["August · Kit's voice", "Then give them the channel. Let them hear what we did."],
    [
      "Vesper Radio",
      "Signal floor, you're live. Start the heart. Release the brake at the upper station.",
    ],
  ],
];
export const speech: Record<string, Speech[]> = {
  radio: [
    [
      "Kit",
      "Our old signal key! I left you a full sun cell in the west garden. Put it in the bridge motor.",
    ],
    ["Rowan", "Where are you? The whole city's sinking."],
    ["Kit", "Below the weather. Bring the key to the Nursery. I need your hands."],
  ],
  cell: [
    ["Rowan", "It's still warm. Someone's been tending the garden."],
    ["Kit", "Dad comes on Sundays. Has he told you?"],
  ],
  socket: [["Kit", "Now wind the regulator on the other side. Hold the needle inside the gold mark."]],
  tune: [
    ["Vesper Radio", "Orchard service interrupted. Sound the three bells to summon a car."],
    ["Kit", "Middle, low, high. Like when Mum used to call us home for tea."],
  ],
  song0: [["Kit", "There. See her turning? The whales can still hear you."]],
  a: [
    [
      "Kit",
      "See the flecks of gold on their backs? That's pollen. Those trees won't set fruit without the herd.",
    ],
  ],
  b: [
    ["Rowan", "There's a rope burn all the way round that one's throat."],
    ["Kit", "She's been pulling the western district since before we were born."],
  ],
  c: [
    [
      "Kit",
      "We used to think the whales chose us. Did you ever wonder why they'd choose to stay in winter?",
    ],
  ],
  song1: [
    ["Rowan", "I can hear something crying in the cables."],
    ["Kit", "Keep the channel open. It helps him sleep."],
  ],
  west: [
    ["Rowan", "WINTER RESERVE. Infant capture. One requisitioned."],
    ["Rowan", "I signed for a reserve engine. They handed me a pen in the dark."],
  ],
  east: [
    ["Kit", "His mother circles this tower every day. She pulls half the city with her when she turns."],
    ["Rowan", "That explains the tilt. We've been shimming the dinner table with books."],
  ],
  ground: [
    ["Vesper Radio", "Lightning conductors grounded. Access to the Nursery is a capital offence."],
    ["Rowan", "Kit, tell me you're there."],
    ["Kit", "Bring my boy home."],
  ],
  freed: [["Kit", "Gently, Rowan. Put your hand against his cheek. He knows the sound of your pulse."]],
  eye: [
    ["August", "A slow thrum travels up your arm. For a moment you can feel every whale in the sky."],
    ["Rowan", "He's showing me the ground. There's a whole white plain under the clouds."],
    ["Kit", "The flats. We could land the city there. Play him the way out."],
  ],
  song3: [
    ["Rowan", "Kit, come up with us. There's room beside me."],
    ["Kit", "I went over the edge in that coat. Dad found it snagged on a wire."],
    ["Kit", "August caught my voice as I fell. All day he's been singing it back to you."],
    ["Rowan", "August? Can you still hear me?"],
    ["August", "Two short notes. One long. The knock at your bedroom door."],
  ],
  last: [
    [
      "Rowan",
      "Vesper, I signed the order that chained a calf beneath us. I am opening the keeper's channel.",
    ],
    [
      "The baker",
      "My ovens are sliding. I have forty people in here and half are children. Call the herd back.",
    ],
  ],
  brake: [
    [
      "The surveyor",
      "We can land on the flats. We'll lose the lower streets. Give us time to get everyone up.",
    ],
    ["Rowan", "And the whales?"],
    ["The surveyor", "Once the cables are off, they can go anywhere they like."],
  ],
  song4: [
    ["Vesper Radio", "Every receiver in the city goes quiet."],
    ["Rowan", "The three old orders. Hold. Set down. Follow."],
    ["August · Kit's voice", "I can see your little red roof from here."],
  ],
};
export const recordings: Speech[][] = [
  [
    [
      "Kit · sounding 01",
      "Rowan, a field lesson. Think of the city as a ship. If we ran out enough silk, how much wind could we catch?",
    ],
    ["Kit · sounding 01", "I've stitched the first sail from our old red curtains. Dad hasn't noticed."],
  ],
  [
    [
      "Kit · sounding 02",
      "At dusk the pollen goes sideways. There's a river of air in the valley. The whales sleep on it with their fins spread.",
    ],
    [
      "Kit · sounding 02",
      "A city with sails could do that too. We'd have to leave the mountains behind.",
    ],
  ],
  [
    [
      "Kit · sounding 03",
      "Seven hundred and twelve silk awnings in the market alone. I drew a rig for each one and hid the drawings in the storm cabinet.",
    ],
    ["Dad · in the distance", "Kit! Someone's been at the curtains!"],
  ],
  [
    [
      "Kit · sounding 04",
      "West by south, into the evening. That's where the current runs. If I go missing, follow the mothers.",
    ],
    ["Rowan", "Four soundings. I've got the rigging plan, the wind and the course. Vesper can sail."],
  ],
];
export const endings = [
  {
    title: "The keeper",
    subtitle: "Seven winters later",
    lines: [
      "Vesper rises. At the sound of your order the mothers turn in harness. August swims free beside them.",
      "The baker brings a warm loaf to your door every Sunday. You share the heel with the whale who pulls your street.",
      "In the new school you teach the children to sew. The sail in the yard is almost large enough to lift a house.",
      "Every night you leave channel seven open. Sometimes you ask about the pears.",
    ],
  },
  {
    title: "Salt garden",
    subtitle: "The first rain",
    lines: [
      "The bottom of the city folds like paper. You lose the railway and the house where you grew up. The surveyor counts every last person down the steps.",
      "By spring the market awnings stretch over a town on the salt. The children invent a word for the feeling of stillness underfoot.",
      "A pear seedling comes up beside your door. One morning, gold dust falls on its leaves.",
      "High above you, August sings in a voice of his own.",
    ],
  },
  {
    title: "A moving address",
    subtitle: "West by south",
    lines: [
      "Seven hundred and twelve awnings take the wind. Then the sheets, the laundry, even the baker's apron. The last cable falls away.",
      "Vesper rolls so hard the bells ring all at once. By evening you are travelling at the speed of a sleeping whale.",
      "Dad brings you the other half of the curtains. Together you stitch them into a little red flag.",
      "On clear days you run it up the mast. Two short pulls. One long. A whole horizon answers.",
    ],
  },
];
