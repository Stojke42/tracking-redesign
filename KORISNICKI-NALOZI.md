# ST Fleet Solutions – korisnički nalozi

Nalozi za prijavu na platformu. Adresa aplikacije posle pokretanja:

- Docker: <http://localhost:8080> (`docker compose up --build`)
- Razvoj: <http://localhost:5173> (`npm install && npm run dev`)

| Korisnik | Uloga | Opseg | Email | Lozinka |
|---|---|---|---|---|
| Nikola Simić | SuperAdmin | Cela platforma (svi klijenti), RFID kartica i službeno vozilo SU-001-ST | `nikola.simic@stfleetsolutions.rs` | `Nikola#2026` |
| Viktor Stojanović | Fleet Manager Customer Admin | SAT-TRAKT – sve grupe i vozila | `viktor.stojanovic@sat-trakt.rs` | `Viktor#2026` |
| Ištvan Lajbi | Fleet Manager Admin | SAT-TRAKT / Monteri | `istvan.lajbi@sat-trakt.rs` | `Lajbi#2026` |
| Đurica Jovanović | Fleet Manager | SAT-TRAKT / Monteri | `djurica.jovanovic@sat-trakt.rs` | `Djurica#2026` |
| Milan Vukelić | Vozač | Dodeljeno vozilo BT-048-AA | `milan.vukelic@sat-trakt.rs` | `Vukelic#2026` |
| Robert Pudelka | GPS Integrator | GPS uređaji – SAT-TRAKT i DunavTrans (bez mape) | `robert.pudelka@stfleetsolutions.rs` | `Pudelka#2026` |

## Napomene

- U aplikaciji se čuvaju samo SHA-256 heševi lozinki (`src/data/users.json`).
- Posle 5 pogrešnih pokušaja prijava se blokira na 30 sekundi.
- Lozinka se može promeniti na stranici **Moj profil → Lozinka i prijava**. Promena važi samo u tom pregledaču; SuperAdmin može vratiti početno stanje u **Podešavanja → Podaci i rezervne kopije → Početno stanje**, čime se vraćaju i lozinke iz ove tabele.
- Korisnici sa dodeljenom RFID karticom (Nikola, Viktor, Lajbi, Đurica, Vukelić) na stranici **Moj profil** vide i sopstvene vožnje.
- Ovaj fajl generiše `npm run generate-data`.
