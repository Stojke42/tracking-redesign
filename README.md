# ST Fleet Solutions

Web aplikacija za GPS praćenje i upravljanje voznim parkom.

> Tehnička napomena (interno): verzija za prezentaciju radi bez backenda – podaci dolaze iz `src/data/*.json` i čuvaju se u localStorage pregledača; GPS pozicije i obaveštenja generiše aplikacija.

## Brzi start (Docker)

Potreban je samo Docker (Docker Desktop ili Docker Engine sa Compose pluginom).

```bash
git clone https://github.com/Stojke42/tracking-redesign.git
cd tracking-redesign
docker compose up --build
```

Aplikacija je dostupna na <http://localhost:8080>. Nalozi i lozinke za prijavu su u [KORISNICKI-NALOZI.md](KORISNICKI-NALOZI.md).

## Pokretanje bez Dockera

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # produkcijski build u dist/
npm run generate-data   # ponovo generiše deterministički seed u src/data/
```

## Pokretanje u Dockeru

```bash
docker compose up --build   # http://localhost:8080
docker compose down         # zaustavljanje
```

Višefazni `Dockerfile` gradi aplikaciju (Node 22) i servira statički build preko nginx-a (`docker/nginx.conf`). Port se menja promenljivom `APP_PORT`, npr. `APP_PORT=3000 docker compose up`.

## Stack

React 19 + TypeScript, Vite 7, Tailwind CSS 4, Untitled UI (React Aria komponente, `src/components/base`, `application`, `foundations`), Zustand (stanje + persist), React Leaflet 5 (OpenStreetMap / Esri pločice), Recharts, date-fns, jsPDF + autotable (PDF sa srpskim karakterima – DejaVu font), write-excel-file (Excel), lucide-react. Za razvoj bez Dockera potreban je Node 20.19+.

Pregled poslednjeg redizajna i ispravki: [IZMENE.md](IZMENE.md).

## Korisnički nalozi

| Korisnik | Uloga | Opseg |
|---|---|---|
| Nikola | SuperAdmin | cela platforma, prebacivanje aktivnog klijenta |
| Viktor | Customer Admin | SAT-TRAKT |
| Lajbi | Fleet Manager Admin | SAT-TRAKT / Monteri |
| Djurica | Fleet Manager | SAT-TRAKT / Monteri |
| Vukelic | Vozač | BT-048-AA (dok je identifikovan) |
| Pudelka | GPS Integrator | uređaji SAT-TRAKT + DunavTrans, bez mape |

Email adrese i lozinke su u [KORISNICKI-NALOZI.md](KORISNICKI-NALOZI.md) (generiše ga `npm run generate-data`). U aplikaciji se čuva samo SHA-256 heš lozinke. Posle 5 pogrešnih pokušaja prijava se blokira na 30 s.

Moj profil (korisnički meni → „Moj profil”, `#/profile`): pregled i izmena sopstvenih osnovnih podataka, promena lozinke, a korisnici sa dodeljenom aktivnom RFID karticom vide i sopstvene vožnje (lista, mapa rute, izvoz).

Vraćanje podataka na početno stanje: Podešavanja → „Podaci i rezervne kopije” → „Početno stanje” (samo SuperAdmin).

Logo: `public/brand/` (izvor stfleetsolutions.rs) – puna verzija, verzija za tamnu pozadinu i ikonica (favicon).

## Struktura

- `scripts/generate-data.mjs` – deterministički generator (putna mreža Srbija/Mađarska, ~500 ruta, ~26k GPS tačaka, događaji, gorivo, geozone, inventar…). Datumi se pri učitavanju pomeraju tako da je poslednji dan uvek „danas”.
- `src/lib/scope.ts` – centralna pravila vidljivosti podataka po ulozi; `src/lib/permissions.ts` – matrica dozvola. Sve mutacije u `src/store/db.ts` prolaze kroz `guard()` (dozvola + opseg).
- `src/lib/sim.ts` – generisanje pozicija uživo, `src/hooks/useBackground.ts` – alarmi i raspored automatskih izveštaja.
- `src/lib/classification.ts` – automatska klasifikacija vožnji (poslovna/privatna) prema geozonama i pravilima.
- `src/pages/*` – moduli: mapa praćenja, izveštaji, grupe, garaža (+ profil vozila), specijalne lokacije, zaposleni, alarmi, automatski izveštaji, održavanje, klijenti, korisnička prava, GPS uređaji, podešavanja, vozački i tehnički panel.
