import {
  activities,
  basics,
  body,
  commands,
  courtesy,
  directions,
  itfTerms,
  kukkiTerms,
  moves,
  numbers,
  same,
  techniques,
  tenets,
  titles,
  type Card,
  type Pair,
} from "./vocabulary.ts";

export type Track = "itf" | "kukki";
export const colors: Pair[] = [
  ["Blanco", "White"],
  ["Amarillo", "Yellow"],
  ["Verde", "Green"],
  ["Azul", "Blue"],
  ["Rojo", "Red"],
  ["Negro", "Black"],
];
export function belt(i: number): Pair {
  const [es, en] = colors[Math.floor(i / 2)];
  if (i % 2 === 0) return [es, en];
  const [tip, tipEn] = colors[Math.ceil(i / 2)];
  return [
    es + " punta " + tip.toLowerCase().replace(/o$/, "a"),
    en + " · " + tipEn.toLowerCase() + " tip",
  ];
}
export const grade = (i: number, track: Track) =>
  i === 10 ? (track === "itf" ? "1 Dan" : "1 Poom / Dan") : 10 - i + " Gup";
function fact(
  prompt: Pair,
  answer: Pair,
  wrong1: Pair,
  wrong2: Pair,
  why: Pair,
  cue?: Card["cue"],
): Card {
  return { prompt, answer, wrong: [wrong1, wrong2], why, cue };
}
function count(prompt: Pair, n: number, a: number, b: number, why: Pair) {
  return fact(
    prompt,
    same(String(n)),
    same(String(a)),
    same(String(b)),
    why,
    n <= 40 ? n : undefined,
  );
}

const roots = [
  fact(
    ["¿Dónde nació el taekwondo?", "Where did taekwondo begin?"],
    ["Corea", "Korea"],
    ["China", "China"],
    ["Japón", "Japan"],
    ["Por eso usamos palabras coreanas en clase.", "That’s why we hear Korean words in class."],
    "korea",
  ),
  ...["Tae", "Kwon", "Do"].map((name, i) => {
    const parts: Pair[] = [
      ["Pie", "Foot"],
      ["Puño", "Fist"],
      ["Camino", "Way"],
    ];
    return fact(
      [`¿Qué significa «${name}» en taekwondo?`, `What does “${name}” mean in taekwondo?`],
      parts[i],
      parts[(i + 1) % 3],
      parts[(i + 2) % 3],
      [
        "Tae es pie, kwon es puño y do es el camino. Aprendemos con el cuerpo y la mente.",
        "Tae is foot, kwon is fist and do is the way. We learn with body and mind.",
      ],
      ["발", "주먹", "path"][i],
    );
  }),
];
const examples: Pair[] = [
  ["Invitá a jugar a alguien nuevo.", "Invite a newcomer to play."],
  ["Si contaste un punto de más, avisá.", "Speak up if you counted an extra point."],
  ["Probá otra vez con una palabra difícil.", "Try a tricky word again."],
  ["Cuando estés por gritar, respirá despacio.", "When you feel like yelling, take a slow breath."],
  ["Si molestan a alguien, pedí ayuda.", "If someone is being picked on, get help."],
];
const values = tenets.map((w, i) =>
  fact(
    [`¿Qué principio mostrás? ${w.why[0]}`, `Which tenet are you showing? ${w.why[1]}`],
    w.answer,
    tenets[(i + 1) % 5].answer,
    tenets[(i + 3) % 5].answer,
    [
      `${w.prompt[0]} significa ${w.answer[0].toLowerCase()}. ${examples[i][0]}`,
      `${w.prompt[1]} means ${w.answer[1].toLowerCase()}. ${examples[i][1]}`,
    ],
    w.ko,
  ),
);
const history = [
  fact(
    ["¿Quién fundó la ITF?", "Who founded the ITF?"],
    same("Choi Hong Hi"),
    same("Yi I"),
    same("Ahn Chang-Ho"),
    [
      "El general Choi Hong Hi impulsó el taekwondo y fue el primer presidente de la ITF.",
      "General Choi Hong Hi helped develop taekwondo and was the first ITF president.",
    ],
  ),
  fact(
    [
      "¿Qué fecha recuerda la ITF por el nombre Taekwon-Do?",
      "When does the ITF commemorate the naming of Taekwon-Do?",
    ],
    ["11 de abril de 1955", "April 11, 1955"],
    ["22 de marzo de 1966", "March 22, 1966"],
    ["11 de abril de 2000", "April 11, 2000"],
    [
      "Primero se eligió el nombre. La federación llegó once años después.",
      "The name came first. The federation followed eleven years later.",
    ],
  ),
  count(["¿En qué año se fundó la ITF?", "When was the ITF founded?"], 1966, 1955, 1972, [
    "La Federación Internacional de Taekwon-Do nació el 22 de marzo de 1966 en Seúl.",
    "The International Taekwon-Do Federation began in Seoul on March 22, 1966.",
  ]),
  count(
    ["¿Cuántos tules tiene el sistema ITF?", "How many patterns are in the ITF system?"],
    24,
    9,
    12,
    [
      "Pensá en las 24 horas de un día. Representan una vida dedicada a aprender.",
      "Picture the 24 hours in a day. They represent a lifetime of learning.",
    ],
  ),
];
const symbols: [Pair, Pair][] = [
  [
    ["Inocencia", "Innocence"],
    [
      "Una hoja en blanco espera tus primeras ideas.",
      "A blank page is ready for your first ideas.",
    ],
  ],
  [
    ["Tierra", "Soil"],
    [
      "En la tierra, la semilla echa raíces. Estás formando tu base.",
      "A seed takes root in soil. You’re building your foundation.",
    ],
  ],
  [
    ["Crecimiento", "Growth"],
    [
      "Una planta abre sus hojas verdes. Tus habilidades también crecen.",
      "Green leaves unfold as your skills grow too.",
    ],
  ],
  [
    ["Cielo", "Sky"],
    [
      "La planta crece hacia el cielo azul. Cada práctica te lleva más alto.",
      "The plant reaches toward the blue sky. Each lesson takes you higher.",
    ],
  ],
  [
    ["Peligro", "Danger"],
    [
      "Como una luz roja, te recuerda que pares y controles tu fuerza.",
      "Like a red light, it reminds you to stop and control your strength.",
    ],
  ],
  [
    ["Madurez", "Maturity"],
    [
      "Sabés más y podés cuidar a quienes empiezan. Seguís aprendiendo.",
      "You know more and can look after beginners. Keep learning too.",
    ],
  ],
];
const beltFacts = symbols.map(([meaning, example], i) =>
  fact(
    [
      `¿Qué representa el cinturón ${colors[i][0].toLowerCase()} en ITF?`,
      `What does a ${colors[i][1].toLowerCase()} belt represent in ITF?`,
    ],
    meaning,
    symbols[(i + 1) % 6][0],
    symbols[(i + 4) % 6][0],
    example,
    { belt: i },
  ),
);

type Pattern = [name: string, steps: number, meaning: Pair, story: Pair];
const tul: Pattern[] = [
  [
    "Chon-Ji",
    19,
    ["Cielo y tierra", "Heaven and earth"],
    [
      "Sus dos partes representan el cielo y la tierra. Es el primer tul.",
      "Its two parts stand for heaven and earth. It’s the first tul.",
    ],
  ],
  [
    "Dan-Gun",
    21,
    ["Fundador legendario de Corea", "Legendary founder of Korea"],
    [
      "El nombre recuerda una leyenda sobre el origen de Corea.",
      "Its name recalls a legend about the origins of Korea.",
    ],
  ],
  [
    "Do-San",
    24,
    ["Ahn Chang-Ho", "Ahn Chang-Ho"],
    [
      "Do-San fue el seudónimo de un educador que trabajó por la independencia de Corea.",
      "Do-San was the pen name of an educator who worked for Korean independence.",
    ],
  ],
  [
    "Won-Hyo",
    28,
    ["Un monje budista", "A Buddhist monk"],
    [
      "El monje Won-Hyo enseñó el budismo en el antiguo reino de Silla.",
      "The monk Won-Hyo taught Buddhism in the ancient kingdom of Silla.",
    ],
  ],
  [
    "Yul-Gok",
    38,
    same("Yi I"),
    [
      "El maestro Yi I usó este seudónimo. El 38 recuerda la latitud de su lugar de nacimiento.",
      "The scholar Yi I used this pen name. The 38 recalls the latitude of his birthplace.",
    ],
  ],
  [
    "Joong-Gun",
    32,
    ["Un patriota coreano", "A Korean patriot"],
    [
      "Ahn Joong-Gun luchó por la independencia. El 32 representa su edad según la tradición coreana.",
      "Ahn Joong-Gun fought for independence. The 32 represents his age by traditional Korean counting.",
    ],
  ],
  [
    "Toi-Gye",
    37,
    same("Yi Hwang"),
    [
      "Era el seudónimo del sabio Yi Hwang. Recordá su latitud, 37, una menos que en Yul-Gok.",
      "It was the scholar Yi Hwang’s pen name. Remember his latitude, 37, one less than Yul-Gok.",
    ],
  ],
  [
    "Hwa-Rang",
    29,
    ["Jóvenes de Silla", "Young people of Silla"],
    [
      "Recuerda a un grupo de jóvenes guerreros. El 29 viene de la división militar donde creció el taekwondo.",
      "It honors a group of young warriors. The 29 comes from the army division where taekwondo grew.",
    ],
  ],
  [
    "Choong-Moo",
    30,
    ["Almirante Yi Sun-Sin", "Admiral Yi Sun-Sin"],
    [
      "El título del almirante da nombre al último tul de cinturón de color.",
      "The admiral’s title gives the last color belt pattern its name.",
    ],
  ],
  [
    "Kwang-Gae",
    39,
    ["Un rey de Goguryeo", "A king of Goguryeo"],
    [
      "El rey subió al trono en el año 391. Sus dos primeros dígitos dan 39.",
      "The king came to the throne in 391. Its first two digits give you 39.",
    ],
  ],
];
const taegeuk: [string, Pair, Pair][] = [
  [
    "Il",
    ["Cielo y luz", "Heaven and light"],
    [
      "Il es uno. Imaginá la luz del primer amanecer.",
      "Il means one. Picture the light of the first sunrise.",
    ],
  ],
  [
    "I",
    ["Lago", "Lake"],
    [
      "I, también escrito Ee, es dos. Imaginá el agua tranquila de un lago.",
      "I, also written Ee, means two. Picture a calm lake.",
    ],
  ],
  [
    "Sam",
    ["Fuego", "Fire"],
    ["Sam es tres. Imaginá el calor del fuego.", "Sam means three. Imagine the heat of a fire."],
  ],
  [
    "Sa",
    ["Trueno", "Thunder"],
    [
      "Sa es cuatro. Tras el relámpago, escuchás el trueno.",
      "Sa means four. After the lightning, you hear thunder.",
    ],
  ],
  [
    "O",
    ["Viento", "Wind"],
    [
      "O es cinco. Fijate cómo el viento hace volar las hojas.",
      "O means five. Watch the wind carry the leaves.",
    ],
  ],
  [
    "Yuk",
    ["Agua", "Water"],
    [
      "Yuk es seis. El agua del río corre entre las rocas.",
      "Yuk means six. River water flows around the rocks.",
    ],
  ],
  [
    "Chil",
    ["Montaña", "Mountain"],
    [
      "Chil es siete. Imaginá la firmeza de una montaña.",
      "Chil means seven. Picture a mountain standing tall.",
    ],
  ],
  [
    "Pal",
    ["Tierra", "Earth"],
    [
      "Pal es ocho. La tierra sostiene tus pies al terminar la serie.",
      "Pal means eight. The earth supports your feet as you finish the series.",
    ],
  ],
];
function pattern(track: Track, level: number): string {
  if (track === "itf") return level === 0 ? "Saju Jirugi · Saju Makgi" : tul[level - 1][0];
  if (level === 10) return "Koryo";
  return level < 2 ? "" : `Taegeuk ${taegeuk[level - 2][0]} Jang`;
}
function formCards(track: Track, i: number): Card[] {
  const name = pattern(track, i);
  if (track === "itf") {
    if (i === 0)
      return [
        count(
          [
            "¿Cuántos movimientos tiene Saju Jirugi por lado?",
            "How many moves per side in Saju Jirugi?",
          ],
          7,
          8,
          4,
          [
            "Siete en el ejercicio de puño. Saju indica cuatro direcciones, como una cruz.",
            "Seven in the punching exercise. Saju means four directions, like a cross.",
          ],
        ),
        count(
          [
            "¿Cuántos movimientos tiene Saju Makgi por lado?",
            "How many moves per side in Saju Makgi?",
          ],
          8,
          7,
          4,
          [
            "Ocho en el ejercicio de bloqueo. Son dos por cada una de las cuatro direcciones.",
            "Eight in the blocking exercise. That’s two for each of four directions.",
          ],
        ),
      ];
    const [, steps, meaning, story] = tul[i - 1];
    return [
      fact(
        i === 10
          ? ["¿Cuál es el primer tul de primer dan?", "Which is the first pattern of first dan?"]
          : [
              `¿Qué tul estudiás con cinturón ${belt(i)[0].toLowerCase()}?`,
              `Which pattern goes with ${belt(i)[1].toLowerCase()} belt in this game?`,
            ],
        same(name),
        same(tul[i % 10][0]),
        same(tul[(i + 1) % 10][0]),
        story,
        { rank: i },
      ),
      count(
        [`¿Cuántos movimientos tiene ${name}?`, `How many moves are in ${name}?`],
        steps,
        tul[i % 10][1],
        tul[(i + 2) % 10][1],
        [
          `${name} tiene ${steps} movimientos. ${story[0]}`,
          `${name} has ${steps} movements. ${story[1]}`,
        ],
      ),
      fact(
        [`¿A qué hace referencia el nombre ${name}?`, `What does the name ${name} refer to?`],
        meaning,
        tul[i % 10][2],
        tul[(i + 2) % 10][2],
        story,
      ),
    ];
  }
  if (i < 2)
    return i === 0
      ? [
          count(["¿Cuántos poomsae Taegeuk hay?", "How many Taegeuk forms are there?"], 8, 10, 5, [
            "La serie va desde Il Jang hasta Pal Jang. Cada forma tiene un símbolo.",
            "The set runs from Il Jang to Pal Jang. Each form has a symbol.",
          ]),
        ]
      : [
          fact(
            ["¿Qué es Kukkiwon?", "What is Kukkiwon?"],
            ["La sede mundial del taekwondo", "World Taekwondo Headquarters"],
            ["Una posición", "A stance"],
            ["Un cinturón", "A belt"],
            [
              "Está en Seúl, Corea del Sur. Allí se estudia y enseña taekwondo.",
              "It’s in Seoul, South Korea. People study and teach taekwondo there.",
            ],
          ),
          fact(
            ["¿Cómo empieza la serie Taegeuk?", "Which form starts the Taegeuk series?"],
            same("Il Jang"),
            same("Pal Jang"),
            same("Koryo"),
            [
              "Il es uno y jang es capítulo. Es el primer capítulo de ocho.",
              "Il means one and jang means chapter. It’s the first chapter of eight.",
            ],
            { nature: 0 },
          ),
        ];
  if (i === 10)
    return [
      fact(
        ["¿Qué poomsae sigue a la serie Taegeuk?", "Which poomsae follows the Taegeuk series?"],
        same("Koryo"),
        same("Il Jang"),
        same("Pal Jang"),
        ["Koryo es el primer poomsae de cinturón negro.", "Koryo is the first black belt form."],
      ),
      fact(
        [
          "¿Qué combina el ideal del seonbae en Koryo?",
          "What does the seonbae ideal in Koryo combine?",
        ],
        ["Estudio y artes marciales", "Study and martial arts"],
        ["Viento y fuego", "Wind and fire"],
        ["Velocidad y altura", "Speed and height"],
        [
          "El seonbae cultiva tanto la sabiduría como la destreza marcial.",
          "The seonbae develops both wisdom and martial skill.",
        ],
      ),
    ];
  const [syllable, meaning, story] = taegeuk[i - 2];
  return [
    count(
      [
        `¿Qué número representa ${syllable} en ${name}?`,
        `Which number does ${syllable} stand for in ${name}?`,
      ],
      i - 1,
      1 + ((i - 1) % 8),
      1 + ((i + 2) % 8),
      story,
    ),
    fact(
      [`¿Cuál es el símbolo de ${name}?`, `What is the symbol of ${name}?`],
      meaning,
      taegeuk[(i - 1) % 8][1],
      taegeuk[(i + 1) % 8][1],
      story,
      { nature: i - 2 },
    ),
    fact(
      [
        `¿Cómo se llama el poomsae Taegeuk número ${i - 1}?`,
        `What is the name of Taegeuk form number ${i - 1}?`,
      ],
      same(name),
      same(pattern(track, 2 + ((i - 1) % 8))),
      same(pattern(track, 2 + ((i + 1) % 8))),
      story,
      { nature: i - 2 },
    ),
  ];
}

const oath = [
  count(
    ["¿Cuántos principios guía tiene el taekwondo ITF?", "How many tenets guide ITF students?"],
    5,
    4,
    7,
    [
      "Uno por dedo. Cortesía, integridad, perseverancia, autocontrol y espíritu indomable.",
      "One per finger. Courtesy, integrity, perseverance, self-control and indomitable spirit.",
    ],
  ),
  fact(
    [
      "¿Qué promete hacer un estudiante de ITF con los principios?",
      "What does an ITF student promise to do with the tenets?",
    ],
    ["Ponerlos en práctica", "Live by them"],
    ["Solo memorizarlos", "Only memorize them"],
    ["Elegir uno solo", "Choose just one"],
    [
      "Se aplican en casa y en la escuela. Respetá también a tu profe y a quienes tienen más experiencia.",
      "Use them at home and at school. Respect your teacher and senior students too.",
    ],
  ),
  fact(
    [
      "Te desafían a pelear en el recreo. ¿Cómo cumplís tu juramento?",
      "Someone challenges you to fight at recess. How do you keep your oath?",
    ],
    ["Me alejo y pido ayuda", "Walk away and get help"],
    ["Muestro una patada", "Show a kick"],
    ["Acepto el desafío", "Take the challenge"],
    [
      "Prometemos no usar mal el taekwondo. Buscá a una persona adulta de confianza.",
      "We promise to use taekwondo responsibly. Find a trusted adult.",
    ],
    "호신술",
  ),
  fact(
    [
      "¿Qué defendés según el juramento estudiantil?",
      "What does the student oath ask you to stand up for?",
    ],
    ["Libertad y justicia", "Freedom and justice"],
    ["Fama y premios", "Fame and prizes"],
    ["Ganar siempre", "Winning every time"],
    [
      "Cuando alguien queda afuera injustamente, invitalo a jugar.",
      "If someone is unfairly left out, invite them to play.",
    ],
    "예의",
  ),
  fact(
    [
      "¿Qué mundo queremos construir según el juramento?",
      "What kind of world does the oath ask us to build?",
    ],
    ["Más pacífico", "More peaceful"],
    ["Más competitivo", "More competitive"],
    ["Más veloz", "Faster"],
    [
      "Escuchar a las dos partes de una discusión es un buen comienzo.",
      "Listening to both sides of a disagreement is a good start.",
    ],
  ),
];
const poom = fact(
  [
    "¿Qué nombre recibe el grado juvenil de cinturón negro en Kukkiwon?",
    "What is a junior black belt rank called in Kukkiwon?",
  ],
  same("Poom"),
  same("Geup"),
  same("Dojang"),
  [
    "Poom es el grado juvenil. Dan es el grado de mayores.",
    "Poom is the junior rank. Dan is the senior rank.",
  ],
);
const application = [
  fact(
    ["¿Cómo se llama el bloqueo bajo de Il Jang?", "What is the low block in Il Jang called?"],
    same("Arae makgi"),
    same("Ap chagi"),
    same("Ap seogi"),
    ["Arae indica abajo y makgi significa bloqueo.", "Arae means low and makgi means block."],
    "아래",
  ),
  fact(
    ["¿Qué bloqueo alto aparece en I Jang?", "Which high block appears in I Jang?"],
    same("Eolgul makgi"),
    same("Arae makgi"),
    same("Momtong makgi"),
    [
      "Eolgul significa cara. Esa pista te indica la altura.",
      "Eolgul means face. That tells you the height.",
    ],
    "막기",
  ),
  fact(
    ["¿Qué posición se suma en Sam Jang?", "Which stance is introduced in Sam Jang?"],
    same("Dwit kubi"),
    same("Beom seogi"),
    same("Ap seogi"),
    [
      "Dwit kubi es la posición atrasada. Recordá que dwi significa atrás.",
      "Dwit kubi is a back stance. Dwi means back.",
    ],
    "뒷굽이",
  ),
  fact(
    ["¿Qué patada lateral se suma en Sa Jang?", "Which side kick appears in Sa Jang?"],
    same("Yeop chagi"),
    same("Dollyeo chagi"),
    same("Ap chagi"),
    ["Yeop significa costado y chagi significa patada.", "Yeop means side and chagi means kick."],
    "옆차기",
  ),
  fact(
    [
      "En O Jang escuchás palkup. ¿De qué parte del cuerpo se trata?",
      "You hear palkup in O Jang. Which body part is it?",
    ],
    body[5].answer,
    body[1].answer,
    body[4].answer,
    body[5].why,
    body[5].ko,
  ),
  fact(
    ["¿Qué patada circular aparece en Yuk Jang?", "Which turning kick appears in Yuk Jang?"],
    same("Dollyeo chagi"),
    same("Dwi chagi"),
    same("Ap chagi"),
    moves[3].why,
    moves[3].ko,
  ),
  fact(
    [
      "¿Qué posición de Chil Jang lleva el nombre de un animal?",
      "Which stance in Chil Jang is named after an animal?",
    ],
    same("Beom seogi"),
    same("Ap kubi"),
    same("Moa seogi"),
    kukkiTerms[9].why,
    kukkiTerms[9].ko,
  ),
  fact(
    [
      "¿Qué distingue a las patadas de salto de Pal Jang?",
      "What makes the jumping kicks in Pal Jang special?",
    ],
    ["Los dos pies dejan el piso", "Both feet leave the floor"],
    ["Se hacen sentado", "They’re done sitting down"],
    ["Los pies quedan en el piso", "Both feet stay on the floor"],
    [
      "En el octavo poomsae aparece la patada con salto. Imaginá el instante en el aire.",
      "The eighth form includes a jumping kick. Picture the moment in midair.",
    ],
  ),
];
const power = [
  count(
    [
      "¿Cuántos factores tiene la teoría del poder en ITF?",
      "How many factors are in the ITF theory of power?",
    ],
    6,
    4,
    8,
    [
      "Agrupalos de a dos. Masa y velocidad, equilibrio y respiración, concentración y fuerza de reacción.",
      "Remember three pairs. Mass and speed, balance and breath control, concentration and reaction force.",
    ],
  ),
  fact(
    ["¿Qué factor ayuda a mantener la estabilidad?", "Which factor helps you stay steady?"],
    ["Equilibrio", "Balance"],
    ["Masa", "Mass"],
    ["Velocidad", "Speed"],
    [
      "El equilibrio te ayuda a terminar un movimiento sin caerte.",
      "Balance helps you finish a movement without falling.",
    ],
  ),
  fact(
    [
      "¿Qué factor reúne la fuerza en un punto?",
      "Which factor brings force together at one point?",
    ],
    ["Concentración", "Concentration"],
    ["Respiración", "Breathing"],
    ["Velocidad", "Speed"],
    [
      "Imaginá una lupa que concentra la luz en un punto.",
      "Picture a magnifying glass focusing light on one spot.",
    ],
  ),
];
const etiquette = [
  fact(
    ["Un compañero se equivoca. ¿Qué hacés?", "A classmate makes a mistake. What do you do?"],
    ["Lo animo a seguir", "Encourage them"],
    ["Me río", "Laugh"],
    ["Lo apuro", "Rush them"],
    [
      "La cortesía se practica también cuando alguien necesita tiempo.",
      "Courtesy includes giving others time to learn.",
    ],
    "예의",
  ),
  fact(
    ["¿Para qué saludamos al empezar?", "Why bow before class?"],
    ["Para mostrar respeto", "To show respect"],
    ["Para sumar puntos", "To score points"],
    ["Para elegir rival", "To pick a partner"],
    ["El saludo nos recuerda que aprendemos juntos.", "A bow reminds us that we learn together."],
    "경례",
  ),
  fact(
    [
      "Te enojás al perder. ¿Qué hacés primero?",
      "You feel angry after losing. What do you do first?",
    ],
    ["Respiro y me calmo", "Breathe and calm down"],
    ["Culpo a mi rival", "Blame my opponent"],
    ["Grito el resultado", "Shout the score"],
    ["El autocontrol te ayuda a elegir cómo actuar.", "Self-control helps you choose how to act."],
    "극기",
  ),
  fact(
    [
      "¿Quién decide si pasás de grado en tu escuela?",
      "Who decides if you move up at your school?",
    ],
    ["Tu mesa de examen", "Your examiners"],
    ["Este juego", "This game"],
    ["Tus compañeros", "Your classmates"],
    [
      "Las estrellas marcan tu práctica en el juego. Consultá el programa con tu profe.",
      "Stars track practice in this game. Ask your instructor about your syllabus.",
    ],
    "심사",
  ),
];
const olympics = [
  fact(
    ["¿Qué significan las siglas WT?", "What does WT stand for?"],
    same("World Taekwondo"),
    same("World Training"),
    same("World Tournament"),
    [
      "WT es la federación deportiva internacional del taekwondo olímpico.",
      "WT is the international sports federation for Olympic taekwondo.",
    ],
  ),
  count(
    [
      "¿En qué año debutó como deporte de medalla olímpica?",
      "When did taekwondo become an Olympic medal sport?",
    ],
    2000,
    1988,
    1972,
    [
      "En Sídney 2000. En Seúl 1988 fue deporte de demostración.",
      "Sydney 2000. It was a demonstration sport at Seoul 1988.",
    ],
  ),
];
const themes: Pair[] = [
  ["Tu primera clase", "Your first class"],
  ["Las órdenes de clase", "Class commands"],
  ["Contá hasta cinco", "Count to five"],
  ["Contá hasta diez", "Count to ten"],
  ["Actitudes en clase", "Class values"],
  ["Nombres de patadas", "Kick names"],
  ["Las posiciones", "Stances"],
  ["El cuerpo", "The body"],
  ["Las direcciones", "Directions"],
  ["El examen de grado", "Grading time"],
  ["Guiar a los demás", "Leading others"],
];
export function course(track: Track) {
  const itf = track === "itf";
  const style = itf ? itfTerms : kukkiTerms;
  const decks: Card[][] = [
    [...basics, ...roots, ...(itf ? [beltFacts[0], oath[0]] : [etiquette[1]])],
    [
      ...commands,
      style[0],
      style[1],
      ...(itf ? [...history.slice(0, 2), oath[1]] : [etiquette[0]]),
    ],
    [
      ...numbers.slice(0, 5),
      techniques[0],
      techniques[1],
      ...(itf ? [beltFacts[1], oath[2]] : [olympics[0]]),
    ],
    [...numbers.slice(5), ...style.slice(5, 8), ...(itf ? [history[2], oath[3]] : [olympics[1]])],
    [
      ...tenets,
      ...(itf ? [beltFacts[2], values[0], values[1], oath[4]] : [etiquette[0], etiquette[2]]),
    ],
    [...moves, techniques[3], ...(itf ? [history[3], values[2]] : [style[8]])],
    [
      techniques[2],
      ...style.slice(2, 5),
      ...(itf ? [style[8], beltFacts[3], values[3]] : style.slice(9)),
    ],
    [...body, ...(itf ? [values[4]] : [etiquette[1]])],
    [...directions, ...(itf ? [beltFacts[4], power[0]] : [style[1], olympics[0]])],
    [
      ...activities,
      ...(itf
        ? [...style.slice(9), ...power.slice(1)]
        : [...titles.slice(0, 2), poom, etiquette[3]]),
    ],
    [...titles, ...courtesy, ...(itf ? [beltFacts[5], power[0]] : [poom, etiquette[3]])],
  ];
  return decks.map((deck, i) => ({
    name: belt(i),
    theme: themes[i],
    form: pattern(track, i),
    cards: [
      ...deck,
      ...formCards(track, i),
      ...(!itf && i >= 2 && i <= 9 ? [application[i - 2]] : []),
    ],
  }));
}
export type Course = ReturnType<typeof course>;
