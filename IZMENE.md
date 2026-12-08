# Izmene – Untitled UI redizajn i ispravke

Osnova: `main` (7ebe6be). Sve izmene su u ovoj fascikli; backend nije diran.

## Pokretanje

```bash
docker compose up --build -d
```

Aplikacija je zatim na http://localhost:8080. Za razvoj: `npm install` pa `npm run dev` (potreban Node 20.19+).
Demo nalozi su u `KORISNICKI-NALOZI.md`.

## 1. Dizajn sistem: Untitled UI React

- Tailwind 3 → 4 (`@tailwindcss/vite`), React 18 → 19, react-leaflet 5, Recharts 2.15.
- Untitled UI tema (`src/styles/theme.css`) i komponente iz Untitled UI startera
  (`src/components/base`, `application`, `foundations`), zasnovane na React Aria.
- Postojeće UI primitive (`src/components/ui`) zadržale su iste props-e, ali koriste Untitled UI stilove:
  dugmad, bedževi, kartice, tabovi, polja, modal/drawer (React Aria, fokus ostaje u dijalogu), toast, tabela.
- Tamni režim radi preko `.dark` i `.dark-mode` klasa.
- Datumi i vreme: Untitled UI date picker, format dd.mm.yyyy i 24h (`sr-Latn-RS`).

## 2. UX ispravke

- Mapa se centrira na vozila čim stignu žive pozicije.
- Uklonjen dupli „Uživo” indikator i duplirana stavka „Sva vozila” u meniju.
- Statusni filteri u stablu vozila se prelamaju u više redova.
- Bočni meni je podrazumevano otvoren; kad je skupljen, ima tooltip i pristupačne nazive.
- Pregled garaže prikazuje samo ono što ističe (kategorije su već u bočnom panelu).
- Stranica „nema pristupa” navodi naziv modula.
- Prijava: brojač neuspelih pokušaja i zaključavanje ostaju posle osvežavanja;
  dodat tok „Zaboravljena lozinka”.
- Pristupačnost: aria-labele na dugmadima sa ikonom, tastatura u kalendaru održavanja i u tabelama,
  aria-sort, role na tabovima i prekidačima.
- Prekidači (npr. na stranici Alarmiranja) su bili pomereni; ispravljeno.

## 3. Ispravljene greške

| # | Greška | Ispravka |
|---|---|---|
| 1 | Datumi koje je korisnik uneo pomerali su se za dan svakog dana | Pomeraju se samo netaknuti demo zapisi (`touched` u `store/db.ts`, `shiftDb` u `lib/seed.ts`) |
| 2 | Brisanje datuma u formi vozila / zaposlenog rušilo je stranicu | Prazna vrednost se ignoriše |
| 3 | Brisanje grupe ostavljalo je prazne reference u alarmima i izveštajima | Nova akcija `deleteGroup`: provera dozvola pre bilo kakve izmene, premeštanje vozila i čišćenje referenci u jednom koraku; pravilo kome ne ostane nijedna grupa se isključuje (inače bi važilo za sva vozila) |
| 4 | Brisanje geozone ostavljalo je alarme bez zone | Nova akcija `deleteGeofence`: vezani alarmi se isključuju, „matična lokacija” zaposlenih se briše |
| 5 | Prilagođeni (cron) raspored izveštaja se ignorisao | `src/lib/cron.ts` (parser i sledeće izvršavanje), validacija u formi |
| 6 | Simulirani alarmi nisu odgovarali brzini na mapi | Alarm se generiše samo kad stvarna živa vrednost prelazi prag |
| 7 | CSV izvoz bez zaštite od Excel formula | Tekst koji počinje sa = + - @ izvozi se kao tekst |
| 8 | Posle ponoći je „danas” ostajao jučerašnji | Stranica se sama osveži kad se promeni dan (čeka ako je otvoren dijalog) |
| 9 | `npm audit`: 10 ranjivosti (1 kritična) | react-router 7, jspdf 4, jspdf-autotable 5, Vite 7; `xlsx` zamenjen sa `write-excel-file`. Sada: 0 ranjivosti |
| 10 | Aktivna stavka u meniju garaže imala je stari tamni stil | Usklađeno sa Untitled UI |

## Provereno

- `tsc` i `vite build` bez grešaka.
- Svih 6 uloga × 24 stranice: bez grešaka u konzoli i bez praznih stranica.

## Otvoreno (nije rađeno)

- Backend i prava prijava (podaci su i dalje u localStorage).
- Uloga `customer_admin` ima pristup Podešavanjima: poslovna odluka.
- Ikone su i dalje lucide; raspored stranica nije menjan (samo stil).

## Gume i kompleti guma

- **Spisak guma** (Garaža → Gume): svaka guma je zaseban zapis (DOT, dimenzija, pozicija, sezona, dubina šare, pređeni km).
  Guma pripada najviše jednom kompletu; bez kompleta je „Na lageru” ili „Otpisano”. Više guma se može odjednom premestiti u komplet.
- **Kompleti guma** (Garaža → Kompleti guma): set od 1 do N guma, sa oznakom **Letnji / Zimski / Celogodišnji**.
  Komplet se vezuje za vozilo; **na jednom vozilu može biti montiran samo jedan komplet** – montiranjem novog, prethodni se
  automatski demontira (uz potvrdu i zapis u istoriji). Gume u kompletu preuzimaju vozilo i status montaže od kompleta.
- Kartica **Gume** na vozilu prikazuje montirani komplet, demontirane komplete vezane za vozilo i sve njihove gume.
- Pravilo „jedan montiran komplet po vozilu” se proverava u store-u (`src/lib/tires.ts`), pa važi i kroz obične forme.
- Postojeći podaci u pregledaču se automatski migriraju (persist verzija 3).

## TAG prolazi, gorivo po računu, troškovi i rokovi

- **TAG uređaji – prolazi kroz naplatne stanice** (`src/data/toll-passes.json`, kao da stižu od operatera putarine):
  svako očitavanje (ulaz/izlaz, stanica, iznos) upoređuje se sa GPS pozicijom vozila na koje je TAG zadužen.
  Prolazi se vide na mapi među događajima („Naplatna stanica (TAG)”).
- **TAG premešten bez evidencije:** ako zaduženo vozilo prema GPS-u nije bilo na naplatnoj stanici, ceo prolaz
  (ulaz + izlaz) označava se kao „TAG van rute vozila”, pravi se obaveštenje, a događaj se prikazuje na mapi tog vozila.
  Sistem iz GPS-a pronalazi i vozilo koje je stvarno prošlo stanicu (u podacima: TAG vozila BT-215-AC je u NS-622-CG).
  Evidentirano premeštanje (dodela TAG-a drugom vozilu u Garaži) uklanja upozorenje.
- **Gorivo:** sipanje i istakanje su na mapi među događajima. Transakcije gorivnih kartica (`src/data/fuel-transactions.json`,
  zamena za API izdavaoca) porede se sa senzorom nivoa goriva: račun sa više litara nego što je ušlo u rezervoar
  i zaduženje kartice bez točenja → događaj „Odstupanje od računa” na mapi + obaveštenje. Izveštaj o gorivu ima kolonu „Po računu”.
- **Troškovi po stranicama Garaže:** gume, kompleti, TAG (putarina), gorivne kartice, osiguranje, servisi, kvarovi,
  prva pomoć, PP aparati i brendiranje imaju grafikon potrošnje (12 meseci / 30 dana), ukupno, prosek i vozila sa najvećim troškom.
- **Dashboard – Rokovi i isticanja:** izbor meseca i broj stavki koje tada ističu (prva pomoć, PP pregledi, polise, TAG, kartice, registracija).
- **GPS uređaji po modelu:** grafikon i tabela – funkcioniše, u kvaru, ugrađeno, na lageru (novi status „U kvaru”).
- Persist verzija 4: postojeći podaci u pregledaču dobijaju nove cene i uređaje automatski.

## Zone i radno vreme zaposlenih

- **Broj vozila u zoni:** spisak specijalnih lokacija i mapa prikazuju koliko vozila je trenutno u svakoj zoni
  (oznaka sa brojem na sredini zone), a zaglavlje ukupno „N vozila trenutno u zonama”. Detalj zone ima listu
  „Trenutno u zoni” sa vozačem i oznakom da li je u radnom vremenu.
- **Radno vreme zaposlenih:** u spisku zaposlenih je nova kolona „Radno vreme” (npr. „Pon–Pet 07:00–15:00”, „Sada na poslu” /
  „Van radnog vremena”) i filter po tome. U formi zaposlenog je kartica „Radno vreme” (radni dani, početak, kraj; podržane i noćne smene).
  Radno vreme se vidi i na profilu zaposlenog.
- **Detekcija:** ulasci/izlasci iz zone i događaji na mapi van radnog vremena vozača dobijaju oznaku „Van radnog vremena”.
  Alarm za zonu može se ograničiti opcijom „Samo van radnog vremena vozača”.
- Persist verzija 5: postojeći zaposleni u pregledaču dobijaju radno vreme iz početnih podataka.

## Uvoz vozila i GPS uređaja iz tabele

- Dugme **„Uvoz iz tabele”** kod vozila (Garaža → Vozila) i kod GPS uređaja (GPS uređaji i Garaža → GPS uređaji).
- Podržani su **Excel (.xlsx)** i **CSV** (razdvojeno sa `;`, `,` ili tabom). Fajl se bira klikom ili prevlačenjem.
  Sistem sam pronalazi red sa nazivima kolona (može biti i ispod naslova), redosled kolona nije bitan,
  prepoznaje i uobičajene varijante naziva (npr. „Marka” = „Proizvođač”, „Tablice” = „Registracija”), a nepoznate kolone zanemaruje.
- **„Preuzmi šablon (.xlsx)”** daje praznu tabelu sa svim kolonama i primerom.
- Pre uvoza se vidi **pregled svakog reda**: spremno za uvoz, napomena (npr. vozač nije pronađen) ili greška
  (postojeća registracija/IMEI, duplikat u tabeli, neispravan VIN, broj ili datum, nepoznata grupa/klijent). Uvoze se samo ispravni redovi.
- Vozila: podrazumevana grupa za redove bez kolone „Grupa”, vozač po imenu ili emailu, a kolona „IMEI GPS uređaja” ugrađuje uređaj sa lagera.
- GPS uređaji: podrazumevani klijent, kolona „Registracija vozila” odmah ugrađuje uređaj (prethodni uređaj vozila se vraća na lager),
  status „Na lageru” ili „U kvaru”.
- Uvoz poštuje dozvole i opseg korisnika i beleži se u istoriji izmena.

## Napredni filter vozila (Garaža → Vozila)

- Dugme **„Napredni filter”** otvara panel sa grupama filtera; filteri se kombinuju, a izbor se pamti i posle osvežavanja.
  - **Vozilo:** grupe, tip, aktivno/neaktivno, godište od–do.
  - **Vozač:** jedan ili više vozača ili „bez vozača”, po podrazumevanom, trenutnom (RFID) ili oba.
  - **Kilometraža, normativ i gorivo:** opsezi kilometraže i normativa, ima/nema RPM, ima/nema podatke o gorivu, trenutni nivo goriva u %.
  - **GPS uređaj i SIM:** ima/nema uređaj, stanje vozila (u pokretu, ler, parkirano, bez komunikacije), status i model uređaja,
    SIM operater, pretraga po broju telefona (radi i „064 123” i „+381 64 123”) i IMEI.
  - **Imobilizator:** ima/nema, aktiviran (blokada paljenja) ili ne.
  - **Održavanje:** potrebno održavanje, kasni, u narednih 7–90 dana (ili 1.000 km do servisa), prioritet i vrsta održavanja.
  - **Gume:** montiran letnji/zimski/celogodišnji komplet ili nijedan, komplet na lageru, istrošene gume.
  - **Osiguranje, registracija i oprema:** osiguranje, prva pomoć, PP aparat, TAG, gorivna kartica, brendiranje –
    ima / nema / važi / ističe u narednih X dana / isteklo; isto za registraciju.
- **Brzi filteri** iznad tabele (održavanje kasni, potrebno održavanje, imobilizator aktiviran, bez GPS-a, istrošene gume,
  osiguranje ističe, gorivo ispod 20 %) i trake aktivnih filtera koje se uklanjaju jednim klikom.
- Tabela ima kolonu **Održavanje** (kasni / uskoro / zakazano) i oznaku imobilizatora u koloni GPS; pretraga radi i po IMEI i SIM broju.
- **Imobilizator** je novi podatak vozila (forma vozila: „Imobilizator ugrađen” i „Aktiviran”), vezan za izlaz DOUT1 GPS uređaja.
  Persist verzija 6: postojeća vozila u pregledaču dobijaju podatke o imobilizatoru automatski.

## Blokada vozila (imobilizator)

- Dugme **„Blokiraj vozilo”** na stranici vozila (Garaža → vozilo) i u prozorčiću vozila na mapi praćenja,
  za vozila sa ugrađenim imobilizatorom. Pre slanja traži potvrdu, uz ime vozača.
- Ako vozilo stoji i uređaj je na vezi, imobilizator (DOUT1) se uključuje odmah i paljenje motora je onemogućeno.
- Ako je vozilo **u pokretu** ili uređaj nema vezu, blokada ide **na čekanje** i primenjuje se tek kad se vozilo zaustavi –
  motor se nikad ne gasi u vožnji. Blokada na čekanju može da se otkaže. Kad se izvrši, stiže obaveštenje.
  (U demo podacima vozač staje oko 45 sekundi posle zahteva.)
- **„Odblokiraj”** isključuje imobilizator. Uz status se vidi ko je i kada blokirao vozilo; sve komande se beleže u istoriji aktivnosti vozila.
- Nova dozvola **„Blokada vozila (imobilizator)”**: imaju je SuperAdmin, Customer Admin i Fleet Manager Admin,
  a Fleet Manageru se može dodeliti pojedinačno. U formi vozila ostaje samo „Imobilizator ugrađen”.
- Blokirano vozilo u simulaciji stoji sa isključenim kontaktom; u spisku vozila ima oznaku „Blokiran” ili „Blokada čeka”.

## Zamena guma i šifarnik servisa

- **Garaža → Kompleti guma → „Zamena guma”**: tabela u kojoj je svaki red jedna zamena. Vide se vozilo i zaduženi zaposleni,
  servis u kom se radi zamena (bira se iz šifarnika servisa), koji komplet se skida i koji se montira,
  zakazani datum i vreme, cena, obaveštenje i status. Dok je zamena zakazana, sve se menja direktno u tabeli.
- **„Izvrši zamenu”** (jedno dugme): montira novi komplet i demontira stari, koji ostaje na čuvanju u tom servisu. Zamena prelazi u istoriju.
- **„Pošalji”** (kolona Obaveštenje) šalje obaveštenje zaposlenom zaduženom za vozilo, sa datumom, adresom i telefonom servisa.
  Posle slanja se vidi kada je i kome poslato, a obaveštenje može da se pošalje ponovo.
- „Nova zamena” zakazuje zamenu za jedno vozilo, a **„Sezonska zamena”** odjednom zakazuje prelazak na zimske ili letnje gume za više vozila.
  Pregledi „Zakazane”, „Istorija” i „Sve” imaju kartice sa brojem zakazanih zamena, onih koje kasne i troškom za poslednjih 12 meseci.
  Isti pregled postoji i na stranici vozila, na kartici Gume.
- Novi **šifarnik servisa** (Garaža → Servisi (šifarnik)) sadrži naziv, vrste usluga, adresu, kontakt, PIB i status.
  Servis koji se negde koristi ne može da se obriše.
- Servis se sada bira iz šifarnika u **servisnoj istoriji, kvarovima** (uz cenu i datum popravke), **pregledima PP aparata, brendiranju i zameni guma**.
  Postojeći podaci su automatski povezani sa šifarnikom.
- **„Troškovi po servisu”**: izveštaj koji pokazuje koliko je kom servisu plaćeno u izabranom periodu.
  Može da se filtrira po vrsti troška i vozilu; uz tabelu ide grafikon, a klik na servis otvara pojedinačne stavke. Izveštaj se izvozi u Excel, CSV ili PDF.

## Filter tipa i grupe na mapi, slike brendiranja i kvarova

- **Mapa → spisak vozila → dugme filtera**: tip vozila i grupa vozila biraju se iz padajuće liste sa checkboxovima.
  U polje može da se kuca da bi se lakše pronašao tip ili grupa, a može da se izabere više stavki odjednom.
  Uz svaku stavku piše broj vozila. Bedž na dugmetu pokazuje koliko je filtera aktivno, a „Poništi filter” ih briše.
- **Brendiranje**: može da se doda do 4 slike brendiranog vozila. Prva slika najnovijeg aktivnog brendiranja postaje **slika vozila**:
  na stranici vozila (klikom se uvećava), u spisku vozila u Garaži i u prozoru vozila na mapi.
- **Kvarovi**: novo polje „Uzrok” (kvar, saobraćajna nezgoda, oštećenje, habanje) i do 8 fotografija.
  Kod nezgode ili oštećenja polje se zove „Fotografije oštećenja na vozilu”.
  Slike se vide u detaljima zapisa i otvaraju se u punoj veličini.
- Slike se pre čuvanja smanjuju i kompresuju (oko 25–150 KB po slici). Ako je memorija pregledača skoro puna, aplikacija to javlja.

## Matrica vidljivosti vozila u grupi

- **Grupe vozila → Izmeni grupu**: ispod dodeljenih zaposlenih nalazi se matrica „Ko vidi koje vozilo”.
  Redovi su vozila grupe, a kolone Fleet Manager i Fleet Manager Admin korisnici te grupe.
- Isključeno polje znači da zaposleni ne vidi to vozilo nigde u aplikaciji: na mapi, u izveštajima, garaži, alarmima i rutama.
  Checkbox u zaglavlju kolone uključuje ili isključuje sva vozila za jednog korisnika, a checkbox u redu jedno vozilo za sve korisnike.
  U dnu piše koliko vozila svako vidi.
- Nova vozila u grupi podrazumevano vide svi. Kad se vozilo premesti u drugu grupu, njegova ograničenja iz stare grupe se brišu.
- Customer Admin, vozači i GPS integrator imaju pristup određen ulogom; navedeni su ispod matrice.
  Fleet Manager Admin ne može da menja sopstveni pristup.
- Kartica grupe pokazuje oznaku „ograničen pristup” kada neko ne vidi sva vozila grupe.

## Vozilo u više grupa i deljenje između kompanija (lizing)

- Vozilo i dalje ima jednu **glavnu grupu** i jednu kompaniju vlasnika. U formi vozila novo polje **„Prikazuje se i u grupama”**
  dodaje grupe u kojima se vozilo takođe prikazuje.
  - Grupe iste kompanije može da doda svako ko sme da menja vozilo.
  - Grupe drugih kompanija (npr. lizing kuća i korisnik lizinga) može da doda SuperAdmin, jer jedini vidi grupe svih kompanija.
    Ostali korisnici ovo deljenje ne vide u svojoj formi, ali ono ostaje sačuvano.
- Korisnici grupe u koju je vozilo podeljeno vide ga kao svako drugo vozilo: na mapi, u spisku pored mape, u izveštajima, rutama i alarmima po grupi.
  Matrica vidljivosti grupe radi i za deljena vozila.
- Za kompaniju koja nije vlasnik vozilo je **samo za pregled**. Ne može da ga menja, premešta između grupa ni blokira imobilizatorom,
  a ne vidi ni opremu i zapise garaže vlasnika.
  Vozilo ima oznaku „Deljeno vozilo – samo pregled”, a u garaži piše „deljeno · [vlasnik]”.
- Vlasnik na stranici vozila vidi sa kojim je grupama drugih kompanija vozilo podeljeno.
  Na kartici grupe deljena vozila imaju posebnu ikonicu i oznaku („deljeno · kompanija” ili „i u grupi X”).
- Premeštanje vozila u grupu u kojoj je već podeljeno čini tu grupu glavnom. Brisanje grupe uklanja je iz deljenja.

## Prevlačenje vozila: premesti ili kopiraj

- Na stranici **Grupe vozila**, kada se vozilo prevuče u drugu grupu, otvara se izbor:
  - **Premesti**: vozilo napušta trenutnu grupu i prelazi u novu.
  - **Kopiraj**: vozilo ostaje u trenutnoj grupi i prikazuje se i u novoj. Isto je kao dodavanje grupe u polju „Prikazuje se i u grupama”.
- Kopija ima ljubičastu ikonicu i oznaku „i u grupi [glavna grupa]”.
  Kopija može da se prevuče dalje (premesti ili kopira), a dugme **×** je uklanja iz te grupe, dok vozilo ostaje u glavnoj grupi.
- Ako je vozilo već u ciljnoj grupi, kopiranje nije ponuđeno. Ciljna grupa druge kompanije dozvoljava samo kopiranje, i to samo SuperAdmin nalogu.

## Modul „Gorivo”

- Nova stavka u meniju **Gorivo** (/fuel) prikazuje stanje goriva izabranih vozila kao izveštaj, bez mape. Vidljiva je svima koji imaju pristup izveštajima.
- **Izbor vozila**: vozila i grupe biraju se iz polja sa pretragom i checkboxovima (bez izbora prikazuju se sva vozila).
  Prikaz može da bude: sva vozila, ona za točenje ili ona ispod 20%. Izbor se pamti.
- **Kartice**: ukupno gorivo u rezervoarima, broj vozila ispod 20%, broj vozila za točenje u naredna 2 dana,
  prosečan domet i procena troška dopune do punog (prema prosečnoj ceni sa gorivnih kartica).
- **Grafikon**: nivo goriva po vozilu, zeleno iznad 20% i crveno na 20% ili manje, sa isprekidanom linijom na 20%.
  Klik na stubić otvara detalje.
- **Tabela**: status vozila, nivo (% i L/kapacitet), stvarna potrošnja u poslednjih 30 dana u odnosu na normativ,
  procena koliko još km može da pređe i koliko km do rezerve od 20%, koliko dana je dovoljno (prema prosečnoj dnevnoj kilometraži u poslednjih 14 dana),
  poslednje točenje i preporuka: „Natočiti odmah”, „Natočiti uskoro” ili „Dovoljno goriva”. Izveštaj se izvozi u Excel, CSV ili PDF.
- **Detalji vozila**: grafikon nivoa goriva u poslednjih 7 dana sa predikcijom do rezerve i do praznog rezervoara,
  procenjeni datum praznog rezervoara, količina i cena dopune i poslednja točenja.
- Vozila bez senzora goriva ili bez signala navedena su ispod tabele.
