export type Pair = [es: string, en: string];
export type Card = {
  prompt: Pair;
  answer: Pair;
  why: Pair;
  ko?: string;
  wrong?: [Pair, Pair];
  // A Korean word, an illustration key, a quantity, or a belt / Taegeuk symbol.
  cue?: string | number | { belt: number } | { nature: number } | { rank: number };
};
export const same = (s: string): Pair => [s, s];
export function word(
  name: string,
  ko: string,
  es: string,
  en: string,
  noteEs: string,
  noteEn: string,
): Card {
  return { prompt: same(name), ko, answer: [es, en], why: [noteEs, noteEn] };
}

// Short examples double as memory cues after a missed question.
export const basics = [
  word(
    "Dojang",
    "도장",
    "Sala de práctica",
    "Training hall",
    "Al entrar al dojang, saludá y prestá atención.",
    "Bow as you enter the dojang and pay attention.",
  ),
  word(
    "Dobok",
    "도복",
    "Uniforme",
    "Uniform",
    "El dobok se usa para entrenar. El dojang es el lugar.",
    "Wear your dobok to train. The dojang is the place.",
  ),
  word(
    "Tti",
    "띠",
    "Cinturón",
    "Belt",
    "Va sobre el dobok. Su color indica tu grado.",
    "It goes over the dobok. Its color shows your rank.",
  ),
  word(
    "Charyeot",
    "차렷",
    "Atención",
    "Attention",
    "Fijate en los pies juntos del tigre. Es la señal para escuchar. También se escribe chariot.",
    "Notice the tiger’s feet together. It’s time to listen. Also spelled chariot.",
  ),
  word(
    "Gyeongnye",
    "경례",
    "Saludo con reverencia",
    "Take a bow",
    "También se escribe kyong ye. Saludamos para mostrar respeto.",
    "Also written kyong ye. We bow to show respect.",
  ),
  word(
    "Junbi",
    "준비",
    "Prepararse",
    "Get ready",
    "El tigre separó los pies. Ahora espera la señal de inicio. También se escribe jumbi.",
    "The tiger has moved his feet apart. Now he waits for the start signal. Also spelled jumbi.",
  ),
];
export const commands = [
  word(
    "Sijak",
    "시작",
    "Empezar",
    "Start",
    "Primero junbi para prepararte, después sijak para empezar.",
    "Junbi gets you ready. Sijak tells you to begin.",
  ),
  word(
    "Geuman",
    "그만",
    "Terminar",
    "Stop",
    "Al escuchar geuman, terminá el ejercicio.",
    "When you hear geuman, end the exercise.",
  ),
  word(
    "Baro",
    "바로",
    "Volver a la posición inicial",
    "Return to the starting position",
    "Al final de una forma, baro indica que vuelvas a la posición de inicio.",
    "At the end of a form, baro calls you back to your starting stance.",
  ),
  word(
    "Sabomnim",
    "사범님",
    "Instructor o instructora",
    "Instructor",
    "Nim es una forma de mostrar respeto al hablar con tu profe.",
    "Nim shows respect when you address your teacher.",
  ),
];
const digits = [
  ["Hana", "하나", "Uno", "One"],
  ["Dul", "둘", "Dos", "Two"],
  ["Set", "셋", "Tres", "Three"],
  ["Net", "넷", "Cuatro", "Four"],
  ["Daseot", "다섯", "Cinco", "Five"],
  ["Yeoseot", "여섯", "Seis", "Six"],
  ["Ilgop", "일곱", "Siete", "Seven"],
  ["Yeodeol", "여덟", "Ocho", "Eight"],
  ["Ahop", "아홉", "Nueve", "Nine"],
  ["Yeol", "열", "Diez", "Ten"],
];
export const numbers = digits.map(([name, ko, es, en], i) =>
  word(
    name,
    ko,
    es,
    en,
    "Contá las huellas hasta " +
      (i + 1) +
      ". " +
      digits
        .slice(Math.max(0, i - 2), i + 1)
        .map((d) => d[0])
        .join(", ") +
      ".",
    "Count the paw prints up to " +
      (i + 1) +
      ". " +
      digits
        .slice(Math.max(0, i - 2), i + 1)
        .map((d) => d[0])
        .join(", ") +
      ".",
  ),
);
export const tenets = [
  word(
    "Ye Ui",
    "예의",
    "Cortesía",
    "Courtesy",
    "Saludás a quien llega y le hacés lugar en la fila.",
    "Greet a new student and make room in line.",
  ),
  word(
    "Yom Chi",
    "염치",
    "Integridad",
    "Integrity",
    "Encontrás una moneda y se la devolvés a quien la perdió, aunque nadie te vea.",
    "You find a coin and give it back to its owner even when nobody is watching.",
  ),
  word(
    "In Nae",
    "인내",
    "Perseverancia",
    "Perseverance",
    "La subida es difícil. Descansás y volvés a intentarlo.",
    "The hill is steep. You rest and try again.",
  ),
  word(
    "Guk Gi",
    "극기",
    "Autocontrol",
    "Self-control",
    "Si algo te enoja, hacés una pausa y elegís cómo responder.",
    "When you get upset, pause and choose how to respond.",
  ),
  word(
    "Baekjul Boolgool",
    "백절불굴",
    "Espíritu indomable",
    "Indomitable spirit",
    "Defendés lo justo aunque te dé miedo. Podés pedir ayuda.",
    "Stand up for what is right even if you feel afraid. You can ask for help.",
  ),
];
export const moves = [
  word(
    "Chagi",
    "차기",
    "Patada",
    "Kick",
    "Buscá chagi al final del nombre de las patadas.",
    "Listen for chagi at the end of kick names.",
  ),
  word(
    "Ap chagi",
    "앞차기",
    "Patada frontal",
    "Front kick",
    "Ap indica el frente. ¿Qué parte de la palabra indica patada?",
    "Ap means front. Which part of the name means kick?",
  ),
  word(
    "Yeop chagi",
    "옆차기",
    "Patada lateral",
    "Side kick",
    "Yeop significa lado. También se escribe yop.",
    "Yeop means side. You may see it spelled yop too.",
  ),
  word(
    "Dollyeo chagi",
    "돌려차기",
    "Patada circular",
    "Turning kick",
    "Dollyeo indica un giro. Imaginá una rueda.",
    "Dollyeo suggests turning. Picture a wheel.",
  ),
  word(
    "Dwi chagi",
    "뒤차기",
    "Patada hacia atrás",
    "Back kick",
    "Dwi indica atrás. Es lo opuesto de ap.",
    "Dwi means back. It is the opposite of ap.",
  ),
];
export const techniques = [
  word(
    "Makgi",
    "막기",
    "Bloqueo",
    "Block",
    "También se escribe makki. Es una técnica de defensa.",
    "Also written makki. It’s a defensive technique.",
  ),
  word(
    "Jireugi",
    "지르기",
    "Golpe de puño",
    "Punch",
    "En muchos programas vas a leer jirugi. Buscá esa palabra en Saju Jirugi.",
    "Many schools write jirugi. Spot it in the name Saju Jirugi.",
  ),
  word(
    "Seogi",
    "서기",
    "Posición de pie",
    "Stance",
    "También se escribe sogi. Describe cómo se ubican los pies.",
    "Also written sogi. It tells you how the feet are placed.",
  ),
  word(
    "Kihap",
    "기합",
    "Grito de energía",
    "Energy shout",
    "En una forma puede marcar un movimiento importante.",
    "In a form it can mark an important movement.",
  ),
];
export const body = [
  word(
    "Son",
    "손",
    "Mano",
    "Hand",
    "Si ves son en una palabra, buscá una pista sobre la mano.",
    "Son in a word can be a clue about the hand.",
  ),
  word(
    "Bal",
    "발",
    "Pie",
    "Foot",
    "Dos pies en el piso. ¿Cuántos bal son? Dul.",
    "Two feet on the floor. How many? Dul.",
  ),
  word(
    "Jumeok",
    "주먹",
    "Puño",
    "Fist",
    "Una mano cerrada forma un puño. También se escribe joomuk.",
    "A closed hand makes a fist. Also spelled joomuk.",
  ),
  word(
    "Palmok",
    "팔목",
    "Antebrazo",
    "Forearm",
    "La parte del brazo entre el codo y la muñeca.",
    "The part of your arm between the elbow and wrist.",
  ),
  word(
    "Mureup",
    "무릎",
    "Rodilla",
    "Knee",
    "La articulación que se dobla al sentarte.",
    "The joint that bends when you sit down.",
  ),
  word(
    "Palkup",
    "팔굽",
    "Codo",
    "Elbow",
    "Pensá en el punto donde se dobla el brazo.",
    "Think of the joint where the arm bends.",
  ),
];
export const directions = [
  word(
    "Ap",
    "앞",
    "Adelante",
    "Front",
    "Aparece en ap chagi, patada frontal.",
    "You hear it in ap chagi, front kick.",
  ),
  word(
    "Dwi",
    "뒤",
    "Atrás",
    "Back",
    "Si mirás al frente, dwi queda a tu espalda.",
    "When you face forward, dwi is behind you.",
  ),
  word(
    "Yeop",
    "옆",
    "Costado",
    "Side",
    "Puede ser de un lado o del otro. Por eso ves dos flechas.",
    "It can be either side. That’s why you see two arrows.",
  ),
  word(
    "Wen",
    "왼",
    "Izquierdo",
    "Left",
    "Algunas escuelas lo escriben oen. Es el lado opuesto a orun.",
    "Some schools write oen. It’s the opposite of orun.",
  ),
  word(
    "Orun",
    "오른",
    "Derecho",
    "Right",
    "También se escribe oreun. Es el lado opuesto a wen.",
    "Also written oreun. It’s the opposite of wen.",
  ),
];
export const titles = [
  word(
    "Geup",
    "급",
    "Grado de color",
    "Color belt rank",
    "También se escribe gup o kup. En este juego baja del 10 al 1.",
    "Also written gup or kup. It counts down from 10 to 1 in this game.",
  ),
  word(
    "Dan",
    "단",
    "Grado de cinturón negro",
    "Black belt degree",
    "Los grados dan se cuentan hacia arriba a partir del primero.",
    "Dan degrees count up from the first degree.",
  ),
  word(
    "Jeja",
    "제자",
    "Estudiante",
    "Student",
    "Ser estudiante también significa ayudar a aprender a los demás.",
    "Being a student also means helping others learn.",
  ),
  word(
    "Gwanjangnim",
    "관장님",
    "Director de la escuela",
    "School director",
    "Es el título de quien dirige el dojang.",
    "The title of the person who runs the dojang.",
  ),
];
export const courtesy = [
  word(
    "Annyeonghaseyo",
    "안녕하세요",
    "Hola",
    "Hello",
    "Es un saludo cortés que podés usar al llegar.",
    "A polite greeting when you arrive.",
  ),
  word(
    "Gamsahamnida",
    "감사합니다",
    "Gracias",
    "Thank you",
    "Recibís un regalo o ayuda con una forma. ¿Cómo lo agradecés?",
    "You get a gift or help with a form. How do you say thanks?",
  ),
  word(
    "Mianhamnida",
    "미안합니다",
    "Lo siento",
    "I am sorry",
    "Te equivocaste y querés pedir disculpas.",
    "You made a mistake and want to apologize.",
  ),
  word(
    "Ne",
    "네",
    "Sí",
    "Yes",
    "Una respuesta corta y educada para afirmar algo.",
    "A short, polite way to say yes.",
  ),
];
export const itfTerms = [
  word(
    "Tul",
    "틀",
    "Forma",
    "Pattern",
    "Secuencia de defensa y ataque frente a rivales imaginarios.",
    "A set sequence of defense and attack against imaginary opponents.",
  ),
  word(
    "Matsogi",
    "맞서기",
    "Combate",
    "Sparring",
    "En vez de imaginar un rival, trabajás con otra persona y con reglas.",
    "You work with a real partner under agreed rules.",
  ),
  word(
    "Gunnun sogi",
    "걷는 서기",
    "Posición de caminar",
    "Walking stance",
    "Pensá en el paso largo de una caminata. El peso se reparte por igual.",
    "Picture a long walking step. Weight is shared equally.",
  ),
  word(
    "Niunja sogi",
    "니은자 서기",
    "Posición en L",
    "L-stance",
    "Su nombre recuerda la letra coreana ㄴ. Hay más peso atrás.",
    "Its name recalls the Korean letter ㄴ. More weight goes on the rear leg.",
  ),
  word(
    "Annun sogi",
    "앉는 서기",
    "Posición de sentado",
    "Sitting stance",
    "Imaginá una silla invisible con los pies separados.",
    "Imagine an invisible chair with the feet apart.",
  ),
  word(
    "Najunde",
    "낮은데",
    "Zona baja",
    "Low section",
    "Pensá en tres pisos. Najunde es el de abajo.",
    "Picture three floors. Najunde is the bottom one.",
  ),
  word(
    "Kaunde",
    "가운데",
    "Zona media",
    "Middle section",
    "Es el piso del medio, entre najunde y nopunde.",
    "The floor between najunde and nopunde.",
  ),
  word(
    "Nopunde",
    "높은데",
    "Zona alta",
    "High section",
    "Es el piso de arriba. En Dan-Gun, fijate en la altura de los puños.",
    "The top floor. Think about the height of the punches in Dan-Gun.",
  ),
  word(
    "Sonkal",
    "손칼",
    "Canto de la mano",
    "Knife hand",
    "Son es mano. Kal significa cuchillo y describe la forma del borde.",
    "Son means hand. Kal means knife and describes the edge.",
  ),
  word(
    "Sambo matsogi",
    "삼보 맞서기",
    "Combate a tres pasos",
    "Three-step sparring",
    "Sam marca tres en el sistema de números de origen chino.",
    "Sam means three in the Sino-Korean number system.",
  ),
  word(
    "Ibo matsogi",
    "이보 맞서기",
    "Combate a dos pasos",
    "Two-step sparring",
    "I indica dos. Bo indica paso.",
    "I means two. Bo means step.",
  ),
  word(
    "Ilbo matsogi",
    "일보 맞서기",
    "Combate a un paso",
    "One-step sparring",
    "Il indica uno. Los pasos se cuentan con il, i, sam.",
    "Il means one. Count these steps with il, i, sam.",
  ),
];
export const kukkiTerms = [
  word(
    "Poomsae",
    "품새",
    "Forma",
    "Form",
    "Serie ordenada de movimientos frente a rivales imaginarios.",
    "An ordered series of movements against imaginary opponents.",
  ),
  word(
    "Gyeorugi",
    "겨루기",
    "Combate",
    "Sparring",
    "Dos participantes se enfrentan con reglas de juego.",
    "Two partners face each other using agreed rules.",
  ),
  word(
    "Ap seogi",
    "앞서기",
    "Posición corta de caminar",
    "Walking stance",
    "Es como un paso natural. Comparala con la posición larga, ap kubi.",
    "Like a natural step. Compare it to the longer stance, ap kubi.",
  ),
  word(
    "Ap kubi",
    "앞굽이",
    "Posición larga frontal",
    "Front stance",
    "La rodilla delantera está flexionada. Ap significa adelante.",
    "The front knee is bent. Ap means front.",
  ),
  word(
    "Dwit kubi",
    "뒷굽이",
    "Posición atrasada",
    "Back stance",
    "Dwi indica atrás. El peso está más atrás.",
    "Dwi means back. More weight is on the back leg.",
  ),
  word(
    "Arae",
    "아래",
    "Zona baja",
    "Low section",
    "Es el nivel inferior. Arae makgi es un bloqueo bajo.",
    "The lower level. Arae makgi is a low block.",
  ),
  word(
    "Momtong",
    "몸통",
    "Tronco",
    "Trunk",
    "La zona media del cuerpo. Pensá en el chaleco de combate.",
    "The middle of the body. Picture a chest protector.",
  ),
  word(
    "Eolgul",
    "얼굴",
    "Cara",
    "Face",
    "La cara se encuentra en la zona alta.",
    "Your face is in the high section.",
  ),
  word(
    "Sonnal",
    "손날",
    "Canto de la mano",
    "Knife hand",
    "Son significa mano y nal se refiere al borde.",
    "Son means hand and nal refers to the edge.",
  ),
  word(
    "Beom seogi",
    "범서기",
    "Posición del tigre",
    "Tiger stance",
    "Beom es tigre. ¡Es mi posición favorita!",
    "Beom means tiger. It’s my favorite stance!",
  ),
  word(
    "Juchum seogi",
    "주춤서기",
    "Posición de jinete",
    "Riding stance",
    "El nombre recuerda a alguien montado a caballo.",
    "The name brings to mind someone riding a horse.",
  ),
  word(
    "Moa seogi",
    "모아서기",
    "Posición de pies juntos",
    "Closed stance",
    "Moa significa juntar. Imaginá dos huellas pegadas.",
    "Moa means to gather. Picture two footprints together.",
  ),
];
export const activities = [
  word(
    "Hosinsul",
    "호신술",
    "Defensa personal",
    "Self-defense",
    "Pedir ayuda y alejarte de un problema también es cuidarte.",
    "Getting help and moving away from trouble are ways to look after yourself.",
  ),
  word(
    "Gyeokpa",
    "격파",
    "Rotura",
    "Breaking",
    "Es una prueba con materiales como tablas. Solo se hace con tu instructor.",
    "A test with materials like boards. Only practice with your instructor.",
  ),
  word(
    "Sibeom",
    "시범",
    "Demostración",
    "Demonstration",
    "El grupo muestra lo aprendido ante un público.",
    "The group shows an audience what it has learned.",
  ),
  word(
    "Simsa",
    "심사",
    "Examen de grado",
    "Grading test",
    "En el examen real tu profe evalúa lo que aprendiste.",
    "At your real grading your instructor checks what you’ve learned.",
  ),
];
