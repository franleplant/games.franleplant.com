// Compact pixel patterns. Spaces start new rows and dots leave the sky visible.
export const ink: Record<string, string> = {
  k: "#11122e",
  n: "#373769",
  m: "#625c98",
  v: "#9e8afc",
  V: "#7355e3",
  l: "#c7c4ff",
  w: "#fffaff",
  s: "#9aa4d4",
  d: "#696fa5",
  c: "#69faff",
  C: "#1bc5ee",
  b: "#5388ff",
  B: "#3649ac",
  t: "#38edbf",
  T: "#159f91",
  g: "#91ed54",
  G: "#39b770",
  j: "#197461",
  y: "#ffdc4b",
  Y: "#fff7a0",
  o: "#ff982f",
  O: "#c55825",
  r: "#ff5656",
  R: "#b62951",
  p: "#ff93ce",
  P: "#f355a9",
  f: "#ffd0a0",
  a: "#bb7948",
  A: "#824343",
  h: "#7943a0",
};

export const sprites: Record<string, string> = {
  gut: ".....pp .....pp .....pp.ppp ....pppppfpp ....pppppppP ....PppppppP ..ppPppppppP .ppppPppppP pp..PPPPP pp",
  star: `
.......Y
......YYy
......Yyy
.....YYyyo
.....Yyyyo
.YYYYyyyyyoooo
YYYYyyyyyyyyyyo
.yyyyyyyyyyyyo
..oyykyyykyyo
...oykyyykyo
...yyypypyyyo
...yyyyooyyyo
..Yyyyo.oyyyo
..yyyo...oyyyo
..yo.......ooo`,
  ship: `
.........wwrr
.......wlwwrr
......wwwwlrr
.....wwwkwllr
..rrwwwkcckls
.rrwwwkCbckl
rRRlwwlkkklr
...slwwwllrr
...nsllls.Rr
.oy..nss..R
oyYy..n..R
oYyo
ro..o`,
  fish: `
.......ooo
......oyyyo
....yyyyyyyo..o
..ooywwyowworyo
.oyoywwoowwoyo
yykyoowroolryo
yykyoorroolryo
.oyororrllroyo
..roollllrro.oo
....rrrrro
.....roo`,
  dust: `
.........w
...p.....c
...w....cwc
..pwp....c
.pwwwp
..pwp...Y
...p....Y...v
.......YYY..l
..c...YYwYY
..w....YYY
.cwc....Y..p
..c.....Y`,
  bowl: `
..wwwwwwwww
.wlssssssslw
wlmmmmmmmsllw
.cslllllllsc
.bcccwwwcccb
..bCccccccB
..BbCCCCCbb
...BBbbbbB
....BBBBB
...lsssssl`,
  bell: `
.....yyy
.....oko
...oyyyyyo
..oyYyyyooo
..yYyyyyooo
..yYyyyyooo
..yyyyyyooo
..yyyyyyooo
.yyyyyyyoooo
oyYYYYyyyyyoo
ooooooooooooo
.....yyo
.....oo`,
  tank: `
.llllwwwwwwll
nmmmmmmmmmmmmn
sccccccccccccs
lcCccCccccwCCs
lcCCCCCCCwCCbs
lcCoyooCCCCbbs
sbokoyroCrbbbs
sbooorrrrobgbs
sbbbbbrrCrbgGs
sbGgbbbbbbgGbs
sGaaoabboogAas
mnnnnnnnnnnnnm`,
  top: `
.....yy
.....oo
...rrrroo
.rppprrrrro
rppryyorrrro
rrryYYyrrrrR
.rrryyrrrrR
..cccccccc
...CbbbbB
....bBBb
.....BB
.....ww
.....s`,
  sun: `
.......y
..o....o....o
...y.......y
.....oyyyo
....yYYYYyo
...oYYyyyyyo
...yYyyyyyyo
yo.yyykykyo.oy
...oyyyyyyyo
...oyyyyyyoo
....oyyyyoo
.....ooooo
...y.......y
..o....o....o
.......y`,
  cat: `
.o........o
.yo......oy
.fyo....oyf
.fyyyyyyyyf
.yyyoyyoyyo
oyyyoyyoyyyo
oykyyyyykyyo
oykyffyfkyyo
.oyffpkffyo
..offfffro
....ooo`,
  hat: `
...vvvvvvvvvv
..vllllvvvvvVv
..vVvvvvvVVVVV
..VVnnnnnnnnVv
...nvmnnnnnnV
...nvmnnnnnnV
...nvmnnnnnnV
...nvmnnnnnnV
...rppprrrrrR
...rrryyrrrRR
.vvrrroorrRRRvv
vlvnnnnnnnnnvmVv
.vvvvVVVVVVVVmV
...nnnnnnnnnn`,
  moon: ".....YYY ...YYyo ..YYyo .YYyyo .Yyyyo Yyyyyo Yyyyyo Yyyyyyo .yyyyyyy...Y .oyyyyyyyyyy ..ooyyyyyyo ....ooooo",
  rock: "....ssssl ...slllsdm ..sllsssdm .sllssdddmm .slssddddmm sssddmddmmmn sdddmddmmnnn mmnmmmmnnnnn .nnnnnnnnnn",
  cake: ".....r .....y .....c ..pppcppp .pwwwwwwpp pwwwwwwwwpp ppppppppppp pfpfffffpfo .fffffffoo .rrrrrrrrR .fffffffoo .ooooooooo",
  light:
    ".....Y ..y..Y..y ...YYYYY ..Ywwyyyy .Ywwyyyyyo .Ywyyyyyyo .YyyyYyyyo ..yyyYyyo ...oyYyo ...wllls ....sms ....ddd",
  house:
    ".....r ...orrr..A ..orrRrr.A .orrRffrrA orrRffffrrr rrRfffffArr .ffccfAAAf .ffbbfAoyf .fffffAAAf .aaaaaAAAa ggGGgGGGGggg",
  shoe: ".rrrww .rppprrw .rprrrwrw rrrrRrrwrr rrRrrrrrrrrr rRrrRrrrrRrrr wwllllllwwwww .sssssssssss",
  ball: "....wwww ..lwkkkkww .swwkkkkwww .lkwwkkwwwk sskkwwwwkkkw lskkwwwwkkkl lswwkkkkwwll .sswkkkkwls .sswkkkklss ..dkkllkkd ....dddd",
  tree: ".....ggg ...gggggGg ..gggggggGG .gggggGGgGG .gGgGgggGGGg gggggGgGGGGGg GggGGGGGgGGGj .GGGGaGGGGjj ..jjaaaajjj .....aA .....aA ....aaAA",
  boat: "......a .....wa ....wwaw ...wwwalw ..wwwlalww .wwwllalllw llllllalllll ......a rrrrrrrrrrrr .RRRRRRRRRR ..cccccccc .CCbbbbCCbb",
  yard: "..w..w..w .wwwwwwwww ..s..l..s ..sGGGGGs .gggggggGG .ggYgggpGG ggGggggggGG gggggGgggGG .aGGGGGGGA ..aaaaaaa",
  rain: "....lll ..llwwwll .llwwwwlls sllllllssss ssssssssssd .ddddddddd ...c..c..c ..C..C..C .b..b..b ...C..C..C ..b..b..b",
  coat: "...yoooy ..yYfnfoy .oyYyooyyo oyYyyooyyyo yyyoyyooyyo yyooyyokoyo yyooyyooyyo yo.ooooko.yo yo.oyooyo.yo ...oyooko ...oooooooo",
  bow: ".....wwww .....lppppp .....l...PRp .....l....PR .....l....PR .yy..l....Prr wwcyyyyyyyyyr .yy..l....Prr .....l....PR .....l....PR .....l...PRp .....lppppp .....wwww",
  cloud:
    "....wwww ...wwwwwl ..wwwwwwwl .lwwwwwlwww wwwwllwwwwwl lwwwwwwwwwll slllllllllls .ssssssssss",
  pocket:
    "ccccccccccc cbCbbbbbbCb cbbybbybbyb cbbbbbbbbbb cbbBbbbBbbb cbbybbbbbyb .bCbbbbbbB ..bybbbby ...bbCbB ....BBB",
  watch:
    "....aaaa ....ofaa ....ofaa ..oyyyyyo .oywwwllyo .ywwwkllly .ywwwkkklyo .ywwllllyo .oyylllyyo ..ooooooo ....ofaa ....ofaa ....AAAA",
  dog: ".aaa...aaa aaoooooooaa aaofyooyooa AaooyooooaA Aaooyoookaa AakoyoyokaA .Aoyfffyyo ..offkkffo ...ffkkff ....rppR ....rprR",
  fire: "......r .....rr .....rrr ..r.rorr ..rrooor..r .rroyoorr.r .roooyyoorr rrooyYYyoorr rrooyYYYyoor rroyYwwYyorr .royYwwYyor ..ooyYYyyo ....oyyo",
  fly: "....s..s .cc..nn..cc cwwcnnnncwwc cwcCrrrrCcwc .cCrrnnrrCc .C..nnnn..C ..nnmmsmnn .n..mnnm..n ...nmmmmn ..n..nn..n",
  paper:
    "..wwwww ..wwwwwlw ..wwwwwllw ..wwwwwwwwl ..wssssswwl ..wwwwwwwwl ..wssssswwl ..wwwwwwwwl ..wsswwwwwl ..wwwwwwwwl ..lllllllll",
  clip: "......lll .....lwwll ....lw..lll ...lw..l.ll ..lw..l.ll .lw..l.ll lw..l.ll lw.l.ll lw.l.ll .lw.ll ..lll",
  game: "..vvv...vvv .vlllvvvlllv .vlnlvvvvypv vlkkkvvvgrpvv vvvnvvvvvbvvV vvVVmmmmVVVvV vvVm....mVVvV vV........mVV",
  key: "........yyyy .......yYYyyo ......yYy..yo ......yy...yo ......oyo..yo .....yyoyyyo ....yyoo ..yyyo .yYYyo yYoooy yooyo .ooo",
  board:
    "aaaaaaaaaaaaa afffffffffffa afjjjjjjjjjfa afjwjwjjjjjfa afjjjjjjwwjfa afjwwjjjjjjfa afjjjjjjjjjfa afffffffwwwfa aaaaaaaaaaaaa ..A.......A",

  snow: ".....w .w..cwc..w cwc..w..cwc .cwc.w.cwc ...cwCwc .c..wCw..c wwwCCCCCCwww .c..wCw..c ...cwCwc .cwc.w.cwc cwc..w..cwc .w..cwc..w .....w",
  man: "....AAA ...aaAAa ...faffa ...fkffk ...fffff ....ffA ..bbccbb ..bccccb ..bccccb ..fcbbcf ...bnbbB ...bnbbB ...bnbbB ..nn.nnn",
  park: "....cc.....y .ggg.....YYy ggggG...g..y GggGG..gggG .gGG...gggG ..a.....GG ..a..f..a. GgggffggggG ggggfffggggg ggfffoffgGG GfffooooffG",
  box: "....Yff ...Yfffff .YffooYfffY YffffooYfffo oooofffooooa oooofffooooa oooofffooooa oYooofoaooaa oYYooooaoaaa .oooooaaaaa ...oooaaa .....oa",
  flower:
    "....ppp ...ppppP .ppPPPPppp pppYYYYYppP .pPYyyyopP ..pYyyyoP .ppPoooPpp .pppPpPppP ...PpgPP..g .g...G..ggG .ggg.GggGG ..GGGGG .....G",
  bench:
    ".ooooooooooo .yfffooooyyo .aaaaaaaaaaa .n.........n .ooooooooooo .aaaaaaaaaaa .n.........n ooooooooooooo aaaaaaaaaaaaa .m.........m .n.........n nn.........nn",
  press:
    ".....ss .....ll ....mvvv ....mvvv .m.VvvvvV.m .m........m .llllllllll mmdddddmmmmm mmmnmmnnmmnn .n........n .n........n",
  hole: "...aaaaaa .aaoyyyyooa aoAkkkkkkAoa aAkkkkkkkkAa akkkkkkkkkka aAkkkkkkkkAa .aAkkkkkkAa ..aaaaaaaa",
  ring: "....wwccc ...cwwCccc ....cCCCb .....bCb ...yyyyyyy ..Yyo...oyo .Yyo.....oyo .Yyo.....oyo .yyo.....oyo ..yo....oyo ...yyyyyyy .....ooo",
  plant:
    ".....gg ....gggG .gg..gG..gg .ggggG.gggG ..GGGGgGGg ....GgGj .....G ..ooooooo .oyyyyyyyo ..oaooooa ..oaaoooa ...AAAAA",
  air: ".....cc ....w..c .......c ......c wwwccc .......wwwc ..ccccccccCc ..........c ...wwwww.c .....c.cc .....c ...cc",
  night:
    "......l ..w..lll .ww...l..y ..w.v....y ...v....Yy ..vl...oyo .vlvvvyoo .vm..ooo .vv ..v.....w .......wwl ....v...l",
  sea: "......wwcc ....wwcc..c ...wcCccw ..wcCbccCww ..ccbbbcCCc .cCbBbbCcw .bbBBbcCCcw .bBBbbCCcCC cCcwwccbbbCb bbbbCCCbbbbB .BBbBBBBBBB",
  horse:
    "..a..a. ..aooaa .oooooaa .okoooAA .oooooaaa ooooo.AAA fffoaoAAA fkfaaooAA .ff.AooaA ....oooaa ...oooooa ...aaaaaa",
  shell:
    "....fff ..ffpppff .ffpfpfpfp fpfpfpfpfpf fpffpfpfpfp .pfppfpffpP .pPffpffpP ..pPfpffP ...pPPPp ..ppppppp ..PPPPPPP",
  race: ".wwnnwwnnww .swnnwwnnww .knwwnnwwnn .knwwnnwwnn .kwnnwwnnww .kwnnwwnnww .k .k .k .k .k",
  car: "...rrrrrr ..rccrcccr .rcllrllclr rrrrrrrrrrrr rppprrrryyyr rrrrnrrnnrrR rnknrrrnkknR .nsn...nsn ..n.....n",
  bed: ".aa .aa .aa..www .aaffwwwwrrr .aawwwrrrrrra .aarrrrrrpraa .aaRRRRRRRRaa .aaaaaaaaaaaa .aa........aa",
  room: ".lllllllllll .slllcccccsl .slvvcwccwsl .slvlccccwsl .slvlcwwwwsl .slvvlssssl ..ldomssoos ..lnnnnnnnnn ...aaafffaaa ....aafffaa",
  book: "....vvv ...vllvvv ..vlwlllvvv .vlwwwwlllv .vllwwwwlvV .vllllllvVV .vvllvlvvVv .vvvvvvvVvw .vvVvvvVwws .vlvvVVwws .VlvVVwws ..Vvvvss",
  worm: ".......p...p ........ppp .......pfppp .......pkpkp .......ppppp ..ppp..ppPr .pfppppppP .pPPppppP pP..PPPP",
  club: ".....ccc ....ccccc ....ccccc .....cCc ..cc.cCc.cc .ccccccccccc .ccccccccccc ..cc.cCc.cc .....cCc ....ccCcc",
  bulb: "....ll ...yllo ..oyyYyo .oyYyyyyoy .yYyyyoooy .oyyyyyyyo ..oyyyooo ..g.ooo.g ...G.g.G ....GGG .....G",
  punch:
    "...rrrrr ..rppprrr .rppprrrrr .rrprrrrrr .rrrRRrrrr .rrRrrrrRr .RrRrrrRR ..rRRRRR ..nnwwnn ..llllll ..RRRRRR",
  pot: "......aa .....aAA .....aa ..ssssssss .mmmmmmmmmm mllllllllllm .sllsssdddm .sllsdddddm .sslsddddmm .sddddddmmm ..mmmmmmmm",
  cut: "ll.......ll .ll.....ll ..ll...ll ...ll.ll ....sss .....m ....r.r ..rr...rr .r..r.r..r .r..r.r..r ..rr...rr",
  pop: "....ppp ...pwppp ..pwprrrp ..pprprrr ..prppprr ..rrpprr ...rprr ....ff ....ff ....ff ....ff",
  corn: "......yy .....yYYo ....yYyyy ...yYyyyy .g.yoyoyo.g .ggyyyyyogG .gggoyoyggG ..gggyyggG ..GgggggGG ...GgggGG ....GGG",
  food: "....ooo ..ofYffoo .offfofooo ooooooooooo .ggGggGggG rrrrrrrrrrr AAAAyyAAAAA .ooyyooooo ..ooooooo",
  school:
    ".....r .....rrr .....a ....ooo ...oywyo .oooooooyo .yfycffyyyo .ybybfyybyo .yfyaAAyyyo .ybyokAybyo .oooooooooo",
  bus: "...yyyyyyy ..yoooooooy ..ycccccccy ..yccwccccy ..ycccccccy .oyaaaaaaayo .oyyyyyyyyyo ..ywnnnnnwy ..yyrrrrryy ..sssssssss ..nn.....nn",
  sale: "...rrrrrr ..rppppprr .rrwwrrrwrr .rrwwrrwrrr .rrrrrwrrrr .rrrrwrrrrr .rrrwrrwwrr .rrwrrrwwrr ..rrRRRRRr ...rrrrrr",
  stop: "...wwwwww ..wrrrrrrw .wrpprrrrrw wrrrrrrrrrrw wrwwwwwwwwrw wrwwwwwwwwrw wrrrrrrrrrrw .wrrrrrrrrw ..wrrrrrrw ...wwwwww",
  foot: ".....f ....fff.f ..f.fff.f .ff.offf.f .ff.ffff.f .ffffffff .fffffff ..fffff ...ffff ...ffff ..fffff ..fffoo ...ooo",
  print:
    "..cccc ...ccc .cCccCcc cCc..cCcC cC.cc.CcC cCcCcc.CC cCcC.c.CC cCcC.c.CC cC.c.C.CC .CcC.C.C ..CC.C.C ...c.cc",
  walk: ".....yy .....yy ....ooo ...yyy ...yyoy ..yyy.oy .y.yy..o ...yyo ...y.oo ..y...oo .yy....o yy.....oy",
  way: "....nnnn ...snynns ...nnynnn ..snnnnnns ..nnnynnnn .snnnynnnns .nnnnnnnnnn snnnnyynnnns nnnnnyynnnnn",
  ice: "....wwwww ...wwccccw ..wwccccccw .wwccccccCC wcwwwwwCCCC wcccwccCcbC wcwwccCCCbC wcccwccCbbC wccccCCbbC wcccCCCbb CCCCCCb",
  cream:
    "......w .....wwl ...wwwlll ..wwwwwlll .wwlllwwlll .lwwwwwwlll ..llllllls ...yyoyyo ...oyyoyo ....oyoo ....yyo .....o",
  cheese:
    ".....y ...yYYyy ..yYYYYyy .yYYooyyYyy yYYYYyyYYyyo yyyyyyyyyyoo yyoooyyyoooO yyoooyyoOoOO yyyyyyyoOOO .yyyyyyoo",
  back: ".....fff .....fff ....ffo .bbbbbbbbbb bCbbbbbbbbCb bCbbbbbbbbCb bCbCbbbbCbCb bCbbbbbbbbCb bbCbbbbbbCbB ..BBBBBBBB",
  plane:
    "......ww .....wwww .....wllw ....cwllwc ..ccbwllwbc cCCbbwllwbbC ....bwllwb .....wllw .....wllw ....wwllww ....CbbbbC",
  pack: "...rrrrr ..r.....r ..rrrrrrr .rppprrrrR .rrrwwrrrR .rpppppprR rRrrrrrrrRr rRnyyyyynRR rRrrrrrrrRR rRrrrrrrrRR .RRRRRRRRR",
  sky: "....yy...c ...yYYy ..yyyyyy ...yyy..ww .wwww..wwww wwlcwwwwllww .lcccccccc .ccccccccc .CCCCCCCCc .CbbbbbbCC",
  chain:
    ".......ccc ......cwwcc .....cw..cc ....cw..cc. ....c.ccc ...l.clc ..lwllc .lw...l lw..ll ll.ll .ll",
  mail: "wwwwwwwwwwww wlwwwwwwwwlw wslwwwwwwlsw wwsllllllsww wwwsllllswww wwlsllllslww wlswwwwwwslw llllllllllll",
  price:
    ".....gg .ggggyggggg .g.ggYggg.g .gggYYyyggg .ggggyggggg .gggYYyyggg .g.ggggYg.g .ggggYygggg .....gg",
  port: "....sss ...s...s ...s...s ....sss ...sssss .....s .....s s....s....s ss...s...ss sls..s..sls ..llsslll ....sss .....s",
  tag: ".......ooo ......oyyyo .....oyykyyo ....oyyyyyyo ...oyyyyyyo ..oyyoyyyo .oyyoyyyo oyyoyyyo .oyyyyo ..oyyo ...oo",
  frog: ".ggg...ggg gwkwg.gwkwg gwkwgggwkwg .ggggggggG ggggggggggG ggkkkkkkkgG .GgyyyyggG .GGYYYYGGG GGG....GGGG",
  water:
    ".....c .....c ....ccc ...cwccc ...cwccC ..cwwccCC .cwwcccCCb .cwccccCCb .ccccCCbbb .cCCCCCbbb ..Cbbbbbb ...bbbbb",
  reaction:
    ".....y..o .o..YY.o ..oYYYY..y yyYYwYYYYyo .oyYwwYYyo ..yYwwwyy YYYwwwYYyyo .oYYYYyyo ..YYyyYYyo ..y.oo..o .o...o",
};

export const bot = `
.................cc
................cwwc
................cttC
.................CC
.................mn
.................mn
.......nnnnnnnnnnnnnnnn
.....nlwwwwwwwwwwwwwwwwln
....nlwwwwwwwwwwwwwwwwwwln
...nlwwwllwwwwwwwwwwwwwwwln
...nwwlllllllwwwwwwwwwwwwln
..nlwllnnnnnnnnnnnnnnnnnwwln
.nnlllnBBBBBBBBBBBBBBBBBnlln
.nvllnBkkkkkkkkkkkkkkkkkBnlnv
nvvllnkkkkkkkkkkkkkkkkkkknlnVn
nvvllnkkkkccckkkkkkkccckknlnVn
nvVllnkkkcwwwckkkkkcwwwcknlnVn
nvVllnkkkctttckkkkkctttcknlnVn
nVVllnkkkctttckkkkkctttcknlnVn
.nVllnkkkkCCCkkkkkkkCCCkknlnV
.nnssnkkkppkkkkkkkkkkkppknsn
...nssnkkkkkkkkkkkkkkkkknssn
....nssnnnnnnnnnnnnnnnnnssn
.....nmsssssssssssssssssnn
.......nnnmmmmmmmmmmnnnn
......nn..nvvvtttvvvn..nn
....nlwwnnvlwwwwwwwlvnnwwln
....nllsn.nlwVtttVwln.nslln
....nssn..nslVtttVlsn..nssn
.....nn....nsssssssn....nn
............nnnnnnn
.............c...c
.............C...C`;

// Each pattern replaces the two windows in Byte's visor.
export function expression(mood: "thinking" | "happy" | "confused") {
  const rows = bot.trim().split("\n");
  const eyes = {
    thinking: ["kkkkk", "kkkkk", "kYYYk", "koook", "kkkkk"],
    happy: ["kctck", "ctttc", "ttktt", "tkkkt", "kkkkk"],
    confused: ["pkkkp", "ppkpp", "kpppk", "ppkpp", "pkkkp"],
  }[mood];
  eyes.forEach((eye, i) => {
    const row = rows[15 + i];
    rows[15 + i] = row.slice(0, 9) + eye + "kkkkk" + eye + row.slice(24);
  });
  return pixelArt(rows.join("\n"));
}

// Render directly at sprite resolution to keep crisp pixels at every scale.
export function pixelArt(pattern: string, size?: number) {
  const canvas = document.createElement("canvas");
  const rows = pattern.trim().split(/\s+/);
  const width = Math.max(...rows.map((line) => line.length));
  canvas.width = size ?? width;
  canvas.height = size ?? rows.length;
  const ctx = canvas.getContext("2d")!;
  const x = Math.floor((canvas.width - width) / 2);
  const y = Math.floor((canvas.height - rows.length) / 2);
  rows.forEach((line, row) => {
    for (let col = 0; col < line.length; col++) {
      const color = ink[line[col]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x + col, y + row, 1, 1);
    }
  });
  canvas.setAttribute("aria-hidden", "true");
  return canvas;
}
