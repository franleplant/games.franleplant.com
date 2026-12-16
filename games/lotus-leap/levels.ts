// F starts the route, L ends it. See puzzle.ts for the pad types.
export const levels = [
  // Learn to use the gaps left by sunken pads.
  "Fooo/ooLo/o.oo",
  ".ooL/ooo./Foo.",
  "oo.Lo/.ooo./Fo.oo",
  ".oo./oooF/o..o/.ooL",
  ".ooL/oooo/Foo.",
  ".oF./oooo/oooo/.oL.",

  // Gold pads turn green on the first departure.
  "oo2/oLo/Foo",
  "Fooo/oo.2/oLoo",
  ".o2L/2ooo/oFo.",
  "2o.oF/ooooo/.oLo.",
  ".2o./oooF/oo2L/.oo.",
  ".ooo./ooooF/.oo2./..L..",

  // Violet pads only allow departures in the marked direction.
  "ooo/o←↓/FoL",
  ".ooL/Foo↓/→o.o",
  "oo.o↓/L←oo←/.ooF.",
  ".o←./oooo/↑..F/Looo",
  "L→↓./oooF/.oo←/.oo.",
  ".→oF./→o.oo/↑oooo/.o→L.",

  // Both rules together.
  "F↓.o2/.oLo./→o.oo",
  "→ooo/↓oLo/ooF2",
  ".22./oooL/↑Fo↑/.oo.",
  ".ooo./2←.o←/→Fooo/.oLo.",
  "oo.o←/Foo↓←/Lo.o2/.2oo.",
  "o↓←.L/o→ooo/o.2o2/.o↑F.",
];
