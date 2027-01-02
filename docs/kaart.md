# Kärdla ja Hiiumaa mängukaart

## Hiiumaa 1:1
![Kärdla Keskväljak meetrites](pildid/keskvaljak-meetrites.jpg)

Vali avamenüüst **Hiiumaa 1:1** või vajuta 3D-mängus **M** ja seejärel **1**. Selles vaates on üks maailmaühik ligikaudu üks meeter. Kaardiandmed ulatuvad koos ümbritsevate saartega umbes 65 km idast läände ja 45 km põhjast lõunasse. Kärdla keskväljaku ja Kõpu tuletorni vahe on linnulennult umbes 32,7 km.

Läbitud kilomeetrid kogunevad jalgsi ja autoga liikudes. Autod kasutavad mõlemal kaardil sama mootorit, käiguvahetust ja rehvide mudelit. Ka mootori- ja sõiduheli põhinevad samadel pööretel, käigul ja pinnasel. Vihm, lumi, kruus ja muru mõjutavad haardumist päris kaardil. Otsinguga teise kohta hüppamine neid ei lisa. Asukoht ja vahemaa salvestuvad eraldi. Kui avad 1:1 kaardi vana salvestusega esimest korda, alustad oma varasema asukoha lähima kaardil tuntud koha juures. Edasi avad 1:1 kaardi sealt, kuhu viimati jäid. Päeviku varukoopia võtab kaasa ka 1:1 kaardi asukoha, läbitud kilomeetrid ja kellaaja. Suurem osa loost ja politsei kasutavad endiselt lühendatud mängukaarti. Kuue esimese loo tasu ja edenemine on kaartidel ühised.

| Klahv | Tegevus |
| --- | --- |
| W, S, A, D | Liigu edasi või tagasi ja pööra. Vaikimisi joostakse Shiftiga ja kasutatakse autos käsipidurit tühikuga. Seadetes valitud klahve näed ekraanil. |
| G | Võta auto või jätka jalgsi |
| F1 ja hiireratas | Muuda vaadet ja kaamera kõrgust |
| F | Mine sadamas paati. Kalda lähedal peatu ja vajuta sama klahvi kaldale astumiseks. |
| H | Vaata otse ees oleva hoone tunnust, kaugust, aluspinda ja kõrgust |
| Y | Vaheta automaatse ilma, saju ja selge ilma vahel |
| 9 | Peatudes tangi. Tanklast eemal näitab teed lähimasse tanklasse. Tühja paagiga saad kütusekanistri. |
| / | Otsi nime või koordinaate, näiteks `58.99750, 22.74703`. Vali nooleklahvide ja Enteriga. Marsruudiks vajuta Shift+Enter või sihtkoha kõrval GPS. |
| Home | Tagasi Kärdla Keskväljakule |
| Esc | Sulge otsing või naase sinna, kust avasid 1:1 vaate |

GPS kuvab tee pikkuse kilomeetrites ja märgib sõidutee sinise joonega. **X** eemaldab marsruudi. Marsruut lõpeb sihtkoha lähimal sõiduteel. Praegune võrguväljavõte ei sisalda ühesuunalisuse ega ligipääsupiirangute andmeid. Suurematel teedel sõidavad läheduses olevad autod parempoolses sõidureas ning annavad ees olevale mängijale või autole teed.

### Maapinna kõrgus

1:1 vaate asukohakaart näitab mõõdetud maapinna kõrgust ja GPS-i marsruudil avab **L** mõõdetud kõrgusprofiili. Kõrgused on EH2000 süsteemis. 3D-maapind, teed ja GPS-joon järgivad sama kõrguspinda. Kaamera, autod, mets ja hooned paiknevad selle järgi. Keskväljaku, modelleeritud hoonekomplekside ja parvlaevaterminalide vahetu ümbrus on mängu tarbeks tasandatud, et platsid, trepid ja laadimisrambid omavahel sobiksid. Pinnavõrk ei kirjelda sildade ja tunnelite eraldi korruseid.

Alusandmed on Maa- ja Ruumiameti maapinna kõrgusmudel 25 m (LiDAR 2021–2024). Lõikasime Hiiumaa osa välja ja proovistasime selle mängu 50 m võrgule. Mäng ei laadi töötamise ajal andmeid võrgust. [Andmeallikas](https://geoportaal.maaruum.ee/eng/spatial-data/elevation-data/download-elevation-data-p664.html) · [Avaandmete litsents](https://geoportaal.maaruum.ee/opendata-licence)

Taastamiseks laadi Geoportaalist alla kogu Eesti 25 m DTM failina ning käivita:

```sh
python3 -m pip install rasterio==1.5.2
python3 tools/pack_real_elevation.py DTM_25m_eesti.tif
python3 tools/pack.py
```

### Ilm ja kellaaeg

1:1 vaates kehtib sama 48-minutiline ööpäev kui põhimängus. Öösel valgustab maastikku kuu. Suvel sajab vihma ja talvel lund. Kohaotsingu ajal kell seisab ning mängu uuesti avamisel jätkub kell salvestatud ajast.

| Ilm | Enne | Pärast |
| --- | --- | --- |
| Öö kell 23.00 | ![Öö enne](pildid/selver-oo-enne.jpg) | ![Öö pärast](pildid/selver-oo-parast.jpg) |
| Vihm kell 15.30 | ![Vihm enne](pildid/selver-vihm-enne.jpg) | ![Vihm pärast](pildid/selver-vihm-parast.jpg) |

### Esimene ots

1:1 kaardil otsi Selverit või vajuta **R**, et näha teed Joonaseni. Räägi temaga **E**-ga, võta parklas punane WMB klahviga **F** või **G** ning sõida Kärdla kooli põhjapoolse sissesõidu juurde. Tasu saad, kui auto on märgitud kohas peatunud. Taimer arvestab päris teepikkust. Ülesande ajal töötab otsingu GPS, kohale hüppamine on lukus. **Q** katkestab ülesande.

![GPS Selverist Kärdla kooli](pildid/esimene-ots-marsruut.jpg)

![Ülesande lõpetamine Kärdla kooli juures](pildid/esimene-ots-kool.jpg)

### Pika Maja foto

Pärast jäätiste viimist räägi Pika Maja juures Velloga. Võrdle fotot maja fassaadiga, käi Kärdla sadama kai juures ja tule Vello juurde tagasi. Kõigis kolmes kohas tegutsetakse jalgsi klahviga **E**. **R** näitab teed järgmisse kohta, **Q** katkestab loo. Pooleli jäänud samm taastub mängu uuesti avamisel. Pika Maja ja kai vahel on GPS-i järgi ligi kilomeeter.

![Kärdla sadama kai ülesande ajal](pildid/pika-maja-sadam.jpg)

![Tagasi Pika Maja juures pärast ülesande lõpetamist](pildid/pika-maja-tagasi.jpg)

### Kõpu tuli

Otsi Kärdlas Pompsude töökoda ja räägi Volliga. Sõida Kõpu tuletorni parklasse, peatu märgil ning too vana lamp töökotta. Üks ots on umbes 39,55 km ja selleks on 46 minutit. Taimer peatub, kui sulged 1:1 kaardi või avad kohaotsingu. Sõidu suund ja aeg taastuvad salvestusest.

![Kõpu parkla pärast esimest sõitu](pildid/kopu-tule-parkla.jpg)

![Tagasi töökojas pärast 79 km sõitu](pildid/kopu-tule-tagasi.jpg)

### Pompsude proovisõit

Räägi Sassiga töökoja juures ja sõida järjest Kärdla-Nõmme metsateele, Kärdla-Nõmme ristmikule, Selveri juurdesõidule ning tagasi töökotta. Viimases punktis peatu. Iga lõigu aeg arvestab selle teepikkust ja GPS liigub ise järgmisele punktile. Ring on umbes 10,85 km pikk.

![Proovisõit pärast Kärdla-Nõmme metsatee kontrollpunkti](pildid/proovisoit-metsatee.jpg)

![Proovisõit lõpetatud Pompsude töökojas](pildid/proovisoit-tagasi.jpg)

### Vale võti

Räägi Heltermaa sadamas Reinuga. Võta Selveri juurest roheline WMB ning kaota jälitavad politseiautod enne sadamasse naasmist. Kinnipidamisel saad trahvi ka siis, kui raha on otsas. Lugu jätkub ja politsei eest tuleb endiselt pääseda.

![Reinule auto tagasi viimine Heltermaal](pildid/vale-voti-heltermaa.jpg)

### Viimane praam

Kapten Leida ootab Sõru sadamas. Too pass Ristna lõunarannast ja sõida Heltermaale. Esimene sõit on umbes 50 km, teine umbes 66 km. Sadama sissesõidust juhatab GPS eraldi viimase parkimiskohani. Kui politsei sind teel peatab, saad trahvi ja ajavõtt jätkub.

![Pass leitud Ristna lõunarannas](pildid/viimase-praami-pass.jpg)

![Viimase praami lugu lõpetatud Heltermaal](pildid/viimane-praam-heltermaal.jpg)

### Paadid

Merike ootab Kärdla sadamas, Katariina Orjakul ja Leiger Kalanas. Otsi paati nime järgi ja mine kaile. Paatidel on põhimänguga sama juhitavus. Kaardi sulgemisel salvestub lähim sobiv koht kaldal. Avaveelt lahkudes alustad järgmine kord paadi kodusadamast.

| Kärdla sadam | Orjaku sadam | Kalana sadam |
| --- | --- | --- |
| ![Merike](pildid/paat-merike.jpg) | ![Katariina](pildid/paat-katariina.jpg) | ![Leiger](pildid/paat-leiger.jpg) |

### Takso

Istu autosse ja otsi Kärdla taksopeatust. Peatu ning võta klient klahviga **E** peale. Sõidud viivad Kärdla kooli, sadamasse ja Selveri juurde. Sõiduraha sõltub teepikkusest ning jootraha sellest, kui palju aega jäi ja kui rahul klient oli. Pooleli jäänud sõit taastub mängu uuesti avamisel. **Q** tühistab sõidu.

![Lõpetatud taksosõit Kärdla kooli juures](pildid/takso-kooli-soit.jpg)

### Tanklad

1:1 kaardil saab tankida Kärdlas, Käinas ja Emmaste kandis. Peatu tankla juures ja vajuta **9**. Paak ja raha on lühendatud kaardiga ühised ning sõit kulutab kütust päris vahemaa järgi.

![Tankimine Kärdla Nestes](pildid/kaardi-tankimine.jpg)

### Selver ja Hiiu Konsum

Mine poe sissepääsu juurde ja vajuta **E**. Kui korvis on seeni või marju, saad need maha müüa. Tühja korviga ostad kohvi ja piruka ning liigud pool minutit kiiremini. Poe tehingud kasutavad sama raha ja korvi kui lühendatud kaart.

Pooleliolev sõit salvestub. Loo lõpetamine kummalgi kaardil viib sama salvestuse järgmisse peatükki.

### Kärdla Keskväljak

Otsi **Rookopli**, et näha esimeses isikus ülekäigurada. **Idapeatus** viib väljaku ja **läänepeatus** vastaskülje bussipeatuse juurde. **Home** taastab väljaku vaate turupaviljonist kellatorni poole.

Peatuste ja kaheksa ülekäigukoha asukohad põhinevad OpenStreetMapi andmetel. Märgipostide kaugus sõiduteest, tänavasiltide kujundus ja puude paigutus on hinnangulised.

### Sadamad ja Käina

Vajuta **/** ja vali **Heltermaa sadam**, **Sõru sadam** või **Käina**. Piletikassade juurde viivad „Heltermaa piletikassa” ja „Sõru piletikassa”. Kassade juurest saab ise kai poole sõita. Leiger ja Soela seisavad laadimisrambi ääres. Parvlaevaga teisele saarele sõita ei saa.

Otsing kasutab sadama nime puhul eelisjärjekorras sadama asukohta. Kärdlas asub samanimeline bussipeatus sadamast lõunas. Väikesadamates paigutab mäng paadid vabale veele kai või kalda lähedale. Need ei näita päris kaikohti. Sõru ja Heltermaa laadimiskohtade aluseks on kaardil märgitud parvlaevateede otsad. Laevade välisilme, kassad, viidad, äärekivid ja märgistus on tõlgendused. 12 kai hulknurgast ning 31 kaijoonest on ühendatud 22 pinda. Joonega märgitud silla laiuseks on arvestatud kolm meetrit. Seitsmes sadamas on sillutis lõigatud rannajoone järgi, maismaapoolne piir on ligikaudne.

Käina kirikuvaremetesse pääseb lääne- ja lõunapoolse ava kaudu. Kaardilt leiab ka Tuuletorni, spordikeskuse ja Käina Konsumi. Põhiplaanid on kaardiandmetest, kõrgused ja viimistlus on hinnangulised.

Käina kiriku põrand järgib [müüride väliskontuuri](https://www.openstreetmap.org/way/1123673924) koos põhjaküljel asuva väikese ruumiga. Kirikust idas on [pargiala](https://www.openstreetmap.org/way/1243244535). Kaks puud kirikust kagus on paigutatud kaardipunktide järgi. Pargipuude täpne asetus, liigivalik, ukse- ja aknaavade kuju ning torni kõrgus on mängu jaoks hinnatud. Neid pole fotode ega mõõdistusjoonistega kinnitatud.

[Heltermaa](pildid/heltermaa-meetrites.jpg) · [Sõru](pildid/soru-meetrites.jpg) · [Käina](pildid/kaina-meetrites.jpg)

### Posti tänav

„Posti tänav” viib Kärdlasse, „Posti peatus” saare lääneossa. Tänav järgib kaardil märgitud teejoont. Kaardiväljavõttes ei olnud majanumbreid. Mängu Posti tn 1, selle õu ja jalutajate lugu on väljamõeldud. Need ei näita ühegi inimese elukohta. Juhukohtumine on võimalik üksnes seisva Z3 ajal ja ei muuda põhimängu tegelaste asukohti.

### Kui täpsed on majad?

Kaardil on 17 558 hoonekontuuri. Maja asukoht, suund, seinanurgad ja siseõued tulevad vektorkaardi hoonekihist. See on üldistatud väljavõte, kus hoone võib puududa või olla jaotatud osadeks. Kõrgus on kaardil 4226 hoonel. Ülejäänutel kasutatakse sama suurusklassi mediaani 2 × 2 km ruudus, alla viie näite korral kogu saarel. H näitab kaardiandmeid, erimudeli kõrgus võib erineda. Hoonete värvid, katused, uksed, aknad ja üksikute puude asukohad on kujundatud. Maapind on tasane.

Keskväljaku paviljon, pritsimaja, sillutis ja haljastus lähtuvad mängija antud fotost. Kellatorni asukoht hoone küljes on hinnanguline. Hiiu Konsumi ja Selveri hinnangulised sissepääsud on päris hoonekontuuridel. Kõpu tuletorn kasutab hoone 249448393 alust. [Ristna](https://github.com/bendyline/molen/blob/accf7f7293bd37304c4b0a7dc54883020719ae25/content/worldgen/source/places/u6/u6r/ristna_lighthouse/README.md) ja [Tahkuna](https://github.com/bendyline/molen/blob/accf7f7293bd37304c4b0a7dc54883020719ae25/content/worldgen/source/places/ud/ud8/tahkuna_lighthouse/README.md) asukohtade ja kõrguste allikas on viidatud kirjeldus. Tornid on mängu jaoks modelleeritud.

![Hiiu Konsum ja pink sissepääsu kõrval](pildid/konsum-meetrites.jpg)

### Majad Blenderis

Skript `tools/make_houses.py` loob 13 458 kaardikontuuri järgi eraldi hooned ja ekspordib nende katusegeomeetria. Blenderi tööfaili saab kohapeal luua alloleva käsuga. Vali objekt nime „Hoone” ja H-klahviga nähtava numbri järgi ning vajuta numbriklahvistiku punkti, et see vaatesse tuua. Skript `tools/make_facades.py` loob puitakna, kortermaja akna ning ukse koos trepi ja varikatusega.

![Blenderis tehtud aknad ja uks](pildid/blender-aknad.png)
![Lähivaade Kärdla majale 214480112 3D-kaardil](pildid/maja-blender.jpg)

Mäng kasutab Blenderist eksporditud katuseid, viile ja korstnaid. Seinad luuakse samadest kaardikoordinaatidest. Aknad ja uksed lisatakse lähedal, kaugemal on fassaad lihtsustatud. Katuse kuju, korstna olemasolu ja ukse asukoht on hinnangulised. Keerukad põhiplaanid ja siseõued kasutavad endiselt kaardikontuurist loodud lihtsamat mudelit.

Blenderi failid on genereeritud näidised. Uuesti pakkimiseks muuda alltoodud Blenderi skripte. Ainult .blend-faili muutmine mängu ei uuenda. Kaardist tuletatud mudelitele kehtib allpool nimetatud ODbL 1.0.

### Kaardiandmete uuendamine

[© OpenStreetMapi kaastöölised](https://www.openstreetmap.org/copyright), Protomapsi vektorkaart [SurvKiti Eesti arhiivist](https://github.com/just1984/survkit-maps/releases/download/v6/estonia_20261223.pmtiles). [Tuletatud andmebaas](../src/real-data.js) on saadaval [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) alusel. Faili jutumärkide vahel on Base64-kodeeritud gzip-pakitud JSON. Hoone kirje väljad on tunnus, kõrgus meetrites (miinus tähistab hinnangut), välisring ning valikulised siseõuede ringid. Arvupaarides kasvab x itta ja z lõunasse, alguspunkt on 58,99750° N ja 22,74703° E. Laiuskraadi kohta kasutatakse 111 400 m ja pikkuskraadi kohta 57 470 m. Saare servades tekib seetõttu väike mõõtkava erinevus.

Andmete taastamiseks kasuta Python 3.12 keskkonda ja tühja väljavõttekausta. Tavaline pakkimine ega mängimine neid lisateeke või võrguühendust ei vaja.

```sh
python3 -m pip install pmtiles==3.8.2 mapbox-vector-tile==2.3.0 shapely==2.2.0 numpy==2.6.0
mkdir extract
(cd extract && python3 ../tools/extract_hiiumaa.py ../estonia_20261223.pmtiles)
python3 tools/pack_real_map.py extract
python3 tools/make_quays.py extract
blender -b -t 2 -P tools/make_houses.py -- /tmp/Hiiumaa-majad.blend
blender -b -t 2 -P tools/make_facades.py
python3 tools/pack.py
python3 tests/test_real_map.py
```

## Põhimängu üleviimine 1:1 kaardile

1. Seo missioonide algus- ja sihtkohad päris aadresside, teeotste või kaardipunktidega. Kasuta asukoha tunnuseid, et loo järjekord vanas salvestuses säiliks.
2. Ühenda teedel liikumine, GPS ja liiklus 1:1 võrgu külge. Vii üle poed, päästmine, politsei ja tööd. Arvesta taimerites mõõdetud teepikkust.
3. Lisa vana salvestuse ühekordne teisendus. Taasta mängija ja sõiduk võimaluse korral samas kohas või lähima sobiva tee ääres. Kontrolli raha, omandit, ülesandeid ja praegust looetappi enne vaikekaardi vahetamist.

## Põhimängu kaart


![Kärdla Keskväljak mängus](pildid/keskvaljak.jpg)

Mängus jäävad Keskväljak ja Kärdla Põhikool Selverist loodesse. Kool on väljakust ida pool. Bussijaamast põhja poole liikudes jõuad Vabrikuväljaku ja sadamani. Kirik ning laululava on linnapargi ääres. Kaardiotsingus saab valida ka näiteks Pika maja, Kärdla turu ja Rannapaargu.

## Mõõtkava ja allikad

- [© OpenStreetMapi kaastöölised](https://www.openstreetmap.org/copyright). Kasutasime [Eesti kohapunktide väljavõtet](https://github.com/Civic-Perks/civic-perks-osm-ee/tree/11361821f4484be90c222a7637fdef5624167f2f). Lähteandmed ning nendest tuletatud asukohaandmed failides [kardla.js](../src/kardla.js) ja [island-pins.js](../src/island-pins.js) on saadaval [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) alusel.
- Bussijaama, Keskväljaku, Käina maantee, Kõrgessaare maantee ja Heltermaa maantee vaheliste teede suuna aluseks on [2017. aasta ühistranspordi GTFS-andmed](https://github.com/andmeteadus/2017/blob/c0fabfe288b1399119aa2bd0fb4b823e9534fbd9/Rakendused/Bussiliiklus/data/shapes.txt). Liinide pöördeid on lihtsustatud. Kõrvaltänavad, nende nimede paiknemine ja ristmikud on ligikaudsed.
- Kärdla on ümbritsevast maastikust suuremas mõõtkavas, et tänavatele mahuksid autod ja jalakäijad. Selveri lähtepunkt on 58,98974° N ja 22,76409° E mängu koordinaatidel (754, 246,5). Pikkuskraadi vahe korrutatakse 7000-ga ja laiuskraadi vahe −13 510-ga. GPS juhatab sissepääsu või teeviida juurde. Hoonete suurus, fassaadid, linnasisene rannajoon ja sadama kuju on mängu tarbeks kohandatud.
- Ülejäänud saarel on teekonnad lühendatud. Uued külasildid lähtuvad kohalike bussipeatuste asukohtadest. Kuivale teepeenrale sobimatu koht jäetakse vahele. Kaart on mõeldud mängimiseks.

## Keskväljak

Hiiu Konsumi keskpunkt on mängus (634, 127,3) ja purskkaev (634,6, 141,7). Peatuste tähised ja mänguväljak jäävad purskkaevust lõuna poole. Samaaria, Gahwa, turismiinfo ja kultuurikeskus on nihutatud mõne mängumeetri võrra, et uste juurde jääks käiguruumi. Turuletid on Uue tänava lõunaküljel. Väljaku sillutis, tänavakell, valgustus ja hoonete välisilme on kunstniku tõlgendus.

## Lennuk

`src/real-flight.js` kasutab põhimängu lennukit ja `navigatePlane` füüsikat. Lennuk seisab kaardiandmete pikimal `runway` real (otsingus „Lennuk · Kärdla lennuväli“). Iga takistus loetakse 14 m kõrguseks; katuste ja puude päris kõrgused, langevari ja õhupost on veel üle toomata.
