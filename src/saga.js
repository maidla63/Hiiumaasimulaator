// The main plot that ties the story missions together. storyDrives keeps its order and count; this file adds
// chapters, conversations and phone calls by mission index, so old saves simply continue in the right chapter.
//
// Plot: you come for one weekend to sell your grandfather Arno's share of the Lehtma boat house to Raivo.
// Arno was the radio man of the rescue boat and left the island after one stormy night, sure that he had let his
// crew down. The missions find out what really happened, and the harbours have to show by spring that they are needed.
//
// from: first mission of the chapter. open: said before its offer. close: phone call after its last mission.
// goal: shown on the screen. story: what the player knows afterwards, for the phone page "Minu lugu".
// Save files count completed jobs. Further chapters follow the original vote.
const voteAfter = 67;
const saga = [
  {
    from: 0, title: "Üks nädalavahetus", goal: "Aja aega parajaks, kuni Raivo tuleb",
    open: [
      "Joonas • Sa oled Arno lapselaps! Samasugused kõrvad.",
      "Sina • Vanaisa jättis mulle osa Lehtma paadikuurist. Kirjutan paberid alla ja sõidan õhtul tagasi.",
      "Joonas • Raivole või? Tema ostab siin kokku kõik, mis vee ääres seisab.",
      "Sina • Ta maksab hästi. Mina pole seda kuuri näinudki.",
      "Joonas • Ta jõuab alles õhtul. Seni on sinul aega ja minul mure.",
    ],
    close: [
      "Raivo • Ootasin sind kail. Paberid on mul kaasas.",
      "Sina • Ma jään mõneks päevaks. Tahan teada, miks vanaisa siit ära läks.",
      "Raivo • Vanad lood ei maksa midagi. Minu pakkumine maksab viisteist tuhat.",
    ],
    story: "Tulin Hiiumaale, et müüa vanaisa Arno osa Lehtma paadikuurist. Ostja on Raivo, kes tahab endale kõiki sadamaid. Viimane praam läks ilma minuta.",
  },
  {
    from: 7, title: "Kutsung", goal: "Uuri välja, kes igal õhtul raadios kutsub",
    open: ["Liis • Kuule, Arno lapselaps! Sa pead seda nägema."],
    close: [
      "Rein • Kõik paadid on sees. Sinu hoiatus jõudis kohale.",
      "Sina • Aga vanaisa oma ei jõudnud?",
      "Rein • Nii räägitakse. Mina pole seda kunagi uskunud.",
    ],
    story: "Merest tuli kiri, mille majakavahi isa kirjutas Arnole. Arno oli päästepaadi raadiomees. Ühel tormiööl jäi ta vait ja lahkus pärast saarelt. Nüüd kostab eetris jälle tema kutsung.",
  },
  {
    from: 13, title: "Torm", goal: "Too vool tagasi ja leia kutsungi allikas",
    open: [
      "Rein • Lõunarannik on pime. Raivo helistas juba kõik talud läbi.",
      "Sina • Mida ta tahab?",
      "Rein • Ta annab generaatori, kui saab vastu sadamakai paberid. Käina ütles ei.",
    ],
    close: [
      "Majakavaht • Lugesin isa kirja lõpuni. Lambi all tuli tint nähtavale.",
      "Majakavaht • Seal seisab: Arno, me kuulsime sind terve öö. Sinu sõnade järgi süütasin tule. Sina tõid nad koju.",
      "Sina • Ta ei saanud seda kunagi teada.",
      "Majakavaht • Isal polnud aadressi. Seepärast andis ta kirja merele.",
    ],
    story: "Arno ei jäänud tol ööl vait. Torm murdis tema masti ja paat ei kuulnud teda, aga Kõpu kuulis. Majakavahi isa süütas tule Arno juhiste järgi ja mehed jõudsid koju. Arno lahkus, teadmata, et ta nad päästis.",
  },
  {
    from: 19, title: "Laternad", goal: "Süüta Arno mälestuseks kogu saare tuled",
    open: [
      "Majakavaht • See ongi latern, mida Arno tol ööl juhatas. Ta seisis kuuris nelikümmend aastat.",
      "Sina • Süütame selle uuesti. Nii, et terve saar näeb.",
      "Majakavaht • Siis läheb vaja rohkem kui ühte tuld.",
    ],
    close: [
      "Raivo • Ilus tulevärk. Kevadel hääletab sadamaühistu müügi üle.",
      "Raivo • Kui sadamates tööd ei ole, lähevad need mulle. Sinu osaga või ilma.",
      "Sina • Siis on meil pool aastat aega seda tööd näidata.",
    ],
    story: "Saar süütas tuled Arno mälestuseks. Raivo teatas, et kevadel hääletab ühistu sadamate müügi üle. Ainult päris töö saab näidata, et neid on vaja.",
  },
  {
    from: 28, title: "Kaubaring", goal: "Pane sadamad tööle ja kirjuta kõik üles",
    open: [
      "Majakavaht • Kalana mehed küsisid, keda paadi leidmise eest tänada.",
      "Sina • Pane see logiraamatusse. Kevadel läheb iga sissekannet vaja.",
      "Majakavaht • Hea mõte. Kirjutame üles kõik, mida sadamad päriselt teevad.",
    ],
    close: [
      "Raivo • Kuulsin, et te peate raamatut. Paberit ma ei karda.",
      "Raivo • Kakskümmend tuhat. Kirjuta oma osa alla ja sõida koju.",
      "Sina • Täna mõtlesin esimest korda, et ma juba olengi kodus.",
    ],
    story: "Sadamate vahel käib jälle kaup ja iga sõit on logiraamatus kirjas. Raivo tõstis pakkumise kahekümne tuhandeni.",
  },
  {
    from: 36, title: "Sügislaat", goal: "Näita ühistu esimehele, mida saar oskab",
    open: [
      "Aadu • Laadale tuleb rahvast üle saare. Ühistu esimees ka.",
      "Sina • Siis näitame, et siin tehakse asju, mitte ei oodata ostjat.",
    ],
    close: [
      "Uudo • Esimees käis kuuris. Vaatas kaua su vanaisa raadiot.",
      "Sina • Mis ta ütles?",
      "Uudo • Et suvel on igaüks tubli. Ta tuleb talvel uuesti.",
    ],
    story: "Laadal müüsid talud, töökojad ja lapsed oma tööd. Ühistu esimees nägi seda, aga tahab teada, kas saar peab ka talvel vastu.",
  },
  {
    from: 45, title: "Pikk talv", goal: "Hoia saar talvel töös",
    open: [
      "Aadu • Raivo mehed läksid esimese külmaga mandrile.",
      "Sina • Ja meie jääme.",
      "Aadu • Meie jääme. Talvel on näha, kellele seda saart tarvis on.",
    ],
    close: [
      "Raivo • Viisin Leidale kindad tagasi. Raha ta ei võtnud.",
      "Raivo • Ma ei saa sellest saarest aru.",
      "Sina • Tule kevadel näitusele. Äkki saad.",
    ],
    story: "Talvel jäi Raivo furgoon kraavi ja saar tõmbas ta välja, küsimata midagi vastu. Teed on lahti, tuled põlevad ja hääletus on ukse ees.",
  },
  {
    from: 55, title: "Saar, mis jäi koju", goal: "Pane näitus kokku enne hääletust",
    open: [
      "Joonas • Kolme nädala pärast on hääletus. Keskväljakul, näituse avamisel.",
      "Sina • Siis peab seal väljas olema kõik, mis me kirja panime.",
      "Joonas • Teeme saarele veel ühe ringi.",
    ],
    close: ["Mari • Tule Keskväljakule. Ootame veel sinu häält."],
    story: "Näitus on valmis ja hääled loetud. Need jäid võrdselt. Puudu on ainult Arno hääl, mis kuulub nüüd mulle.",
  },
  {
    from: voteAfter, title: "Saare mälu", goal: "Otsi koos Mariga koolinäituse jaoks saare jälgi",
    open: [
      "Mari • Pärast hääletust tulid lapsed mu juurde ühe küsimusega.",
      "Sina • Mida nad teada tahtsid?",
      "Mari • Kuidas näidata näitusel midagi, mis on maa all?",
    ],
    story: "Tõin Marile puursüdamiku. Lapsed saavad nüüd koolinäitusel näha, milline on maa Kärdla all.",
  },
];
// Said after the offer: the first line is yours, the second explains why the job matters.
const sagaTalk = {
  1: ["Sina • Kas sina tundsid Arnot?", "Vello • Raadiomees Arno? Läks ühel hommikul praamile ega tulnudki tagasi."],
  2: ["Sina • Ma lähen ju täna ära.", "Volli • Arno oleks enne ära käinud. Kõpus oodati alati tema häält."],
  3: ["Sina • Raivo kirjutas, et ta jääb hiljaks.", "Sass • Väga hea. Siis saad proovida, kas sinus on natuke hiidlast ka."],
  4: ["Sina • Kelle auto see tegelikult on?", "Rein • Minu, minu. Raivo mehed pargivad kõik kohad täis, läheb segamini."],
  5: ["Sina • Selle praamiga pidin mina ka minema.", "Leida • Siis on meil ühine mure. Sõida!"],
  6: ["Sina • Praam läks eile ära. Ilma minuta.", "Liis • Nägin. Pooled siin on kunagi kogemata jäänud."],
  7: ["Sina • Kellele see kiri on?", "Liis • Nimi on märg. Näha on ainult A-täht ja poi number."],
  8: ["Sina • Su isa kirjutas Arnole?", "Majakavaht • Nad olid ühes meeskonnas. Isa hoidis tuld, Arno kuulas raadiot."],
  9: ["Sina • Kes sellel sagedusel üldse veel räägib?", "Sass • Seda tahangi teada. Igal õhtul samal ajal tuleb sama kutsung."],
  10: ["Sina • Kas raamatus on ka vanaisa nimi?", "Mari • Kui ta päästeraadio taga istus, siis kindlasti. Vaatame järele."],
  11: ["Sina • Sina sõitsid selle paadiga. Kus Arno oli?", "Uudo • Kaldal, raadio taga. Ühel tormiööl jäi ta vait. Nii me arvasime."],
  12: ["Sina • Kas see on samasugune torm nagu toona?", "Majakavaht • Samast suunast. Seekord ei tohi keegi vastuseta jääda."],
  14: ["Sina • Raivo pakkus sulle ju uut talli.", "Aadu • Pakkus küll. Hobust ta paberis ei maininud."],
  15: ["Sina • Miks Arno pärast tormi ära läks?", "Leida • Häbi pärast. Ta arvas, et jättis oma mehed üksi."],
  16: ["Sina • Kas siin sai vanasti raadioga läbi?", "Metsaülem • Arno mast seisis mäe peal. Torm murdis selle samal ööl."],
  17: ["Sina • Mast kukkus! Ta ei vaikinud, teda lihtsalt ei kuuldud.", "Sass • Siis paneme uue antenni üles ja kuulame, kes seal kutsub."],
  18: ["Sina • Kas see on Arno kutsung?", "Liis • Keegi jättis tema vana saatja tööle. Leiame selle, enne kui aku tühjaks saab."],
  20: ["Sina • Kas lapsed teavad, miks me seda teeme?", "Mari • Rääkisin neile Arnost. Igaüks kirjutab laternale ühe nime."],
  21: ["Sina • Raivo istub nurgas ja loeb külalisi.", "Joonas • Las loeb. Teeme nii, et tal saavad sõrmed otsa."],
  22: ["Sina • Majakavahi isa kirjutas, et Arno rääkis terve öö.", "Uudo • Meie nägime ainult tuld. Nelikümmend aastat mõtlesin ma temast valesti."],
  23: ["Sina • Kakskümmend viis, täpselt nagu laternaid?", "Joonas • Iga laternakandja saab ühe. Õiglane värk."],
  24: ["Sina • Kas pillimehed teavad Arno laulu?", "Leida • Teavad. Ta vilistas seda raadiosse, kui öö oli pikk."],
  25: ["Sina • Kas Liida teab, et see on õppus?", "Rein • Teab. Ta ütles ainult, et alla ta sulle ei anna."],
  26: ["Sina • Mis siis, kui kõik korraga ei sütti?", "Majakavaht • Süütame ühekaupa. Nii nad tookord koju tulidki."],
  27: ["Sina • Jälle üks paat sellel merel?", "Majakavaht • Jälle. Aga seekord on mastid püsti ja meid on rohkem."],
  29: ["Sina • Kas see läheb ka logiraamatusse?", "Uudo • Läheb. Iga kast on üks põhjus kuuri mitte maha müüa."],
  30: ["Sina • Raivo tahab Ristnasse hotelli ehitada.", "Liis • Tean. Ta küsis, kas tuult saab õhtuti välja lülitada."],
  31: ["Sina • Mitu pakki me sel nädalal viisime?", "Rein • Rohkem kui Raivo terve suvega. Pane kirja."],
  32: ["Sina • Kuidas linnud meid hääletusel aitavad?", "Aadu • Kui laht on hoitud, ei kaeva keegi sinna jahisadamat."],
  33: ["Sina • Kellel seda poid tarvis on?", "Leida • Sellel, kes udus koju tuleb. Arno oleks sama vastanud."],
  34: ["Sina • Kas Arno on ka piltidel?", "Leida • Ühel on. Seisab kõige taga ja vaatab merele, mitte kaamerasse."],
  35: ["Sina • Ring töötab. Nüüd peaks keegi seda nägema.", "Rein • Selleks on laat. Seal näevad kõik kõike."],
  37: ["Sina • Miks just see pilt?", "Mari • Seda mustrit kandis Arno ema. Pool saart tunneb selle ära."],
  38: ["Sina • Raivo pakkus laadale tasuta purke.", "Mari • Tema purkidel oli tema nimi peal. Jääme vanade juurde."],
  39: ["Sina • Kas lapsed tulevad laadale ka?", "Mari • Rattaga ja ise. Selleks peavad sildid paigas olema."],
  40: ["Sina • Kelle leti kõrval me oleme?", "Joonas • Raivo oma. Temal on läikivad voldikud, meil on kohuke."],
  41: ["Sina • Kas keegi keeras poldid meelega lahti?", "Sass • Ei, tavaline kruus. Kõiges ei ole Raivo süüdi, kuigi tahaks."],
  42: ["Sina • Raivo võttis siin eile mõõtu.", "Aadu • Nägin. Luiged vaatasid teda ja keegi ei liikunud paigast."],
  43: ["Sina • Ametikool tuleb ka laadale?", "Rein • Tuleb. Noored tahavad siin kuure ehitada, mitte maha kiskuda."],
  44: ["Sina • Kas esimees ütles midagi?", "Joonas • Ostis kolm purki mett ja küsis, kus Arno kuur on."],
  46: ["Sina • Kui torm kuuri viib, pole enam, mille üle hääletada.", "Uudo • Ta on hullemat näinud. Kahekesi hoiab ust paremini kinni."],
  47: ["Sina • Sõrus pole teist päeva voolu.", "Rein • Praam ei sõida ja Raivo telefon ei vasta. Jääd sina."],
  48: ["Sina • Kas sa oled terve talve siin üksi?", "Liis • Keegi peab tuult kirja panema. Arno tegi seda kakskümmend aastat."],
  49: ["Sina • Kelle furgoon seal kraavis on?", "Metsaülem • Raivo oma. Tuli mõõtma ega küsinud, kas tee kannab."],
  50: ["Sina • Kas me tõmbame ta välja?", "Leida • Muidugi. Siin ei jäeta kedagi tee äärde, teda ka mitte."],
  51: ["Sina • Raivo sai sooja supi ja kuivad kindad.", "Aadu • Leida kindad. Need peab ta ise tagasi viima, see on hullem kui trahv."],
  52: ["Sina • Kas buss käib lumega ka?", "Mari • Käib, kui sina märgid üles paned. Kaks last ootavad Paladel."],
  53: ["Sina • Kas tuli on siin kunagi kustunud?", "Majakavaht • Üks kord, samal ööl. Kõpus süüdati latern käsitsi ja Arno luges suunda."],
  54: ["Sina • Varsti on hääletus.", "Metsaülem • Siis olgu tee lahti. Muidu ei jõua keegi kohale."],
  56: ["Sina • Kas isa kiri tuleb ka näitusele?", "Majakavaht • Tuleb. Ta on küllalt kaua oodanud, et keegi seda loeks."],
  57: ["Sina • Kas vabrik hääletab meiega?", "Aadu • Kui kuur jääb, siis jah. Lõng tahab samuti üle mere saada."],
  58: ["Sina • Kui palju kalureid hääletab?", "Uudo • Kõik seitse. Kaheksas hääl oli Arno. See on nüüd sinu."],
  59: ["Sina • Kas Arno istus siin pingil?", "Rein • Viimasel hommikul. Ootas praami ja vaatas kogu aja tagasi."],
  60: ["Sina • Kas see on see pilt, kus ta merele vaatab?", "Leida • Jah. Panen selle ukse juurde, siis näeb ta, kes sisse tuleb."],
  61: ["Sina • Raivo küsis, kas tohib linde vaatama tulla.", "Aadu • Ütlesin, et tohib. Vaikselt."],
  62: ["Sina • Palju meil hääli on?", "Mari • Umbes pooled. Kõik oleneb sellest, kes kohale tuleb."],
  63: ["Sina • Mis selles viimases kastis on?", "Rein • Arno raadiopäevik. Su ema saatis selle mandrilt."],
  64: ["Sina • Kas sa paned ranna päriselt kinni?", "Liis • Üheks õhtuks. Tuul saab ilma minuta ka hakkama."],
  65: ["Sina • Kas sa oled närvis?", "Joonas • Viimati siis, kui külmikud seisid. Siis ilmusid sina ja kõik läks tööle."],
  66: ["Sina • Kas see on viimane pilt?", "Mari • Viimane. Pärast seda on sinu kord otsustada."],
  67: ["Sina • Kas ma toon kasti otse kooli?", "Mari • Jah, lapsed jätsid selle jaoks aknalaua vabaks."],
};
// A choice ends the talk beside the giver: `ask`, two [button, lines] options and what mission `at` says for each.
// The answer is saved in s.choices by mission index. Phone calls don't ask, so don't put one on a `call` mission.
const sagaChoices = {
  50: {
    ask: "Leida • Kas sa küsid Raivolt abi eest midagi vastu ka?",
    options: [
      ["Aita niisama", ["Sina • Ei küsi. Kraavist tõmbamise eest arvet ei tehta.", "Leida • Õige. Nii on siin alati tehtud."]],
      ["Küsi küttepuud kuuri", ["Sina • Küsin. Paadikuur vajab talveks küttepuid.", "Leida • Küsi pealegi. Aga supi saab ta enne arvet."]],
    ],
    at: 51,
    later: [
      "Aadu • Raivo rääkis poes, et sa ei küsinud temalt sentigi. Ta on sellest täitsa segaduses.",
      "Aadu • Raivo saatis kuuri koorma küttepuid. Vandus terve tee, aga saatis.",
    ],
  },
};
function answerChoice(n) {
  s.choices = { ...s.choices, [intro.choice]: n };
  save();
  intro.lines = intro.options[n - 1][1];
  intro.options = null;
  intro.line = -1;
  nextLine();
}
// Said on the way: { mission: { step: lines } }.
const sagaRide = {
  0: { 1: ["Joonas • See auto on vana, aga aus. Umbes nagu Vello."] },
  2: { 0: ["Volli • Enne sadat sõitu ei usu ma ühtegi autot. Ega juhti."] },
  5: { 1: ["Leida • Kui praam läheb, kas siis lähed sina ka?", "Sina • Selline oli plaan."] },
  6: { 2: ["Liis • Arno parandas mu esimese laua. Raadiolaki ja võrguniidiga."] },
  10: { 1: ["Mari • Raivo tahtis teada, kui palju lapsi siin kümne aasta pärast on.", "Sina • Mis sa vastasid?", "Mari • Et see ei ole tema otsustada."] },
  13: { 2: ["Rein • Kõik majad vasakul on pimedad. Sõida, aga ära generaatorit kraavi vii."] },
  17: { 3: ["Sass • Kui antenn püsti saab, kuuleme kutsungit puhtalt. Hoia seda nagu muna!"] },
  26: { 1: ["Majakavaht • Tahkuna põleb! Näen seda siit rõdult."], 3: ["Leida • Sõru põleb! Rahvas laulab kai peal."] },
  35: { 2: ["Rein • Kui sa ükskord ära lähed, siis kes need kastid viib?", "Sina • Ma pole veel otsustanud, et lähen."] },
  47: { 2: ["Rein • Sõru mehed panid sulle supi tulele. Sõida rahulikult."] },
  63: { 2: ["Rein • Päeviku viimasel lehel seisab: kuulan veel ühe öö. Vahest keegi vastab."] },
};
const sagaVote = [
  "Mari • Hääled on loetud ja jäid võrdselt. Puudu on ainult Arno oma.",
  "Raivo • Minu paber on siin. Kakskümmend tuhat, ja kuur jääb püsti, luban.",
  "Uudo • See on nüüd sinu hääl. Keegi ei pahanda, kumba pidi sa otsustad.",
  "Sina • Ma tulin siia üheks nädalavahetuseks.",
];
const sagaEnds = [
  ["Jäta kuur saarele", [
    "Sina • Arno hääletab müügi vastu. Mina ka. Kuur jääb saarele.",
    "Uudo • Ta oleks sama öelnud. Raadio on soe. Proovi!",
    "Sina • Lehtma kuulab. Kas keegi on eetris?",
    "Raivo • Siin Raivo. Seisan Tahkunas auto kõrval. Kas see tee kannab?",
  ]],
  ["Müü oma osa Raivole", [
    "Sina • Ma kirjutan alla. Aga raadio jääb Uudole.",
    "Raivo • Kokku lepitud. Kuur jääb püsti, annan sõna.",
    "Uudo • Raha saab otsa. Tule ikka tagasi, tuli põleb sulle ka.",
  ]],
];

const chapterOf = (story) => saga.findLastIndex((one) => story >= one.from);
const roman = (i) => ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"][i];
const voteOpen = () => s.story >= voteAfter && !s.ending;
const nextStoryPlan = () => voteOpen() ? null : storyDrives[s.story];
function sagaLines(plan) {
  // The whole conversation at the start of a story mission.
  const i = storyDrives.indexOf(plan);
  const earlier = Object.entries(sagaChoices).flatMap(([from, one]) => one.at === i && one.later[s.choices?.[from] - 1] || []);
  return [...(saga.find((one) => one.from === i)?.open || []), plan.offer, ...(sagaTalk[i] || []), ...earlier];
}
// Lines said during play wait here until nobody else is talking.
let sagaQueue = [], sagaWait = 0;
function sagaSay(lines, wait) {
  sagaQueue = lines.slice();
  sagaWait = clock + wait;
}
function sagaStep(done) {
  // Called by nextStep: `done` right after a story mission, otherwise at the start of a step.
  if (!done) return sagaSay((drive.kind === "story" && sagaRide[s.story]?.[drive.step]) || [], 5);
  const next = saga.findIndex((one) => one.from === s.story);
  if (next > 0) sagaSay(saga[next - 1].close, 7);
}
function updateSaga() {
  if (intro) return;
  updateCall();
  if (voteOpen() && !drive && !race && !craft && !stars && !s.jail && s.foot && !s.car && dist(...squareStop) < 14) return openVote();
  if (!sagaQueue.length || clock < sagaWait || clock < until || voiceNow) return;
  const line = sagaQueue.shift();
  say(line);
  until = clock + Math.max(3, line.length * 0.075);
}
function openVote() {
  openMission(clearSpot(...squareStop, 4), { title: "Hääletus", offer: sagaVote[0] }, sagaVote);
  Object.assign(intro, { vote: true, options: sagaEnds });
}
function endSaga(n) {
  // The player's answer. Both endings are saved and the island stays open.
  s.ending = n;
  if (n === 2) s.money += economy.share;
  save();
  intro.vote = false;
  intro.options = null;
  intro.lines = sagaEnds[n - 1][1];
  intro.line = -1;
  nextLine();
}

// ---- The page behind the note at the top of the phone ----
const sagaPage = document.createElement("dialog");
sagaPage.id = "hiiu-saga";
sagaPage.setAttribute("aria-label", "Minu lugu");
sagaPage.innerHTML = `<style>
  #hiiu-saga{width:min(620px,94vw);max-height:88vh;padding:28px 34px;border:0;border-radius:14px;background:#10222c;color:#fff9ed;font:17px/1.5 system-ui;overflow-y:auto}
  #hiiu-saga::backdrop{background:#03101999}
  #hiiu-saga h2{margin:0 0 6px;font-size:30px}
  #hiiu-saga h3{margin:22px 0 4px;font-size:19px;color:#f2c14e}
  #hiiu-saga p{margin:0}
  #hiiu-saga button{float:right;font:600 15px system-ui;padding:8px 14px;border:0;border-radius:8px;background:#fff9ed;color:#10222c;cursor:pointer}
</style><button>Sulge · Esc</button><h2>Minu lugu</h2><div></div><p style="margin-top:22px"><button>Varukoopia</button></p>`;
document.body.append(sagaPage);
sagaPage.querySelector("button").onclick = () => sagaPage.close();
sagaPage.querySelector("p button").onclick = () => { sagaPage.close(); backupHome(); };
function openSaga() {
  const voting = voteOpen(), voteChapter = chapterOf(voteAfter - 1);
  const now = voting ? voteChapter : chapterOf(s.story), over = voting || s.story >= storyDrives.length;
  const rows = saga.slice(0, now + 1).flatMap((one, i) => {
    const done = i < now || over;
    const head = document.createElement("h3"), text = document.createElement("p");
    head.textContent = roman(i) + "  ·  " + one.title;
    text.textContent = done ? one.story : "Praegu: " + one.goal + ".";
    if (i !== voteChapter || s.story < voteAfter) return [head, text];
    const decision = document.createElement("p");
    decision.style.marginTop = "16px";
    decision.textContent = s.ending ? ["Hääletasin müügi vastu. Paadikuur jäi saarele ja mina ka.", "Müüsin oma osa Raivole. Kuur seisab ja raadio jäi Uudole."][s.ending - 1] : "Praegu: mine jalgsi Keskväljakule ja anna oma hääl.";
    return [head, text, decision];
  });
  sagaPage.querySelector("div").replaceChildren(...rows);
  keys = {};
  sagaPage.showModal();
}
