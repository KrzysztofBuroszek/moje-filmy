# Seansik moje filmy

Adres testowy: https://krzysztofburoszek.github.io/moje-filmy-test/

To strona testowa. Adres produkcyjny pozostaje: https://krzysztofburoszek.github.io/moje-filmy/

Ta kopia testowa zawsze pokazuje baner „To strona testowa.”.

## Konto na próbę (anonimowe)

Bez logowania aplikacja tworzy konto anonimowe w Firebase, więc listy, oceny
i pozycje oczekujące zapisywane są w bazie od razu. Pozycje nie znikają przy
przełączaniu kart ani przy zamknięciu karty (konto anonimowe trzymane jest
w pamięci przeglądarki).

Gdy użytkownik klika „Załóż konto” i podaje e-mail:

- jeśli e-mail jest nowy — konto anonimowe zostaje połączone z e-mailem
  (ten sam UID, dane zostają na miejscu),
- jeśli e-mail już ma konto — aplikacja loguje się tym kontem i przenosi
  dane z konta anonimowego (watched, personal, pending, searches, ustawienie
  listy rodzinnej), a dane anonimowe są usuwane.

Wymagania po stronie projektu Firebase (konsola, nie ten repo):

- włączone logowanie anonimowe (Authentication → Sign-in method → Anonymous),
- reguły Firestore pozwalające zalogowanym użytkownikom pisać do
  `users/{uid}/...` (anonimowy też jest zalogowany, więc musi przepuszczać
  `request.auth != null` / `request.auth.uid`).

Bez włączonego logowania anonimowego aplikacja pokazuje ekran logowania
z informacją, że konto na próbę jest niedostępne.