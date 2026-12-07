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
