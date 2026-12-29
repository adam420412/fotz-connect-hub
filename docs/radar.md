# Radar sprzedaży

Widok pod adresem `/crm#radar` dziedziczy uprawnienia CRM. Zapytanie korzysta z bieżącej sesji użytkownika. Nie udostępniaj danych w repozytorium, logach, zgłoszeniach ani statycznej wersji serwisu.

## Jak korzystać

1. Wybierz segment, miasto albo nazwę firmy. Dla wystawców miasto wskazuje wydarzenie. Pozycja z katalogu jest hipotezą do weryfikacji.
2. Przed rozmową otwórz źródło i sprawdź firmę, domenę, nazwisko, ostatnie odpowiedzi, starsze oferty, wykluczenia i zaproszenia. Zbieżność nazwy lub domeny wstrzymuje tworzenie karty. Brak automatycznego dopasowania wymaga jeszcze ręcznej kontroli.
3. Po sprawdzeniu osoby, kanału i konkretnego powodu rozmowy można utworzyć jeden wpis CRM. Wpisy rozpoznawane są przez źródło sales_radar i zewnętrzny identyfikator firmy. Weryfikacja nie nadaje zgody marketingowej. Nie ma wysyłek ani rezerwacji.
4. Filtr Powroty pokazuje stan z dnia przeglądu oraz bieżący krok powiązanej karty. Przed każdą decyzją sprawdź nowsze zdarzenia. Wycena jest lokalna, a zmiana firmy resetuje pola.
5. Ustal wszystkie koszty netto. Graniczna cena to suma kosztów podzielona przez 0,7 i zaokrąglona w górę do grosza. W wyniku dla klienta pomiń kalkulację kosztów i marży.

## Dane i połączenia

Do odczytu służą wyłącznie rekordy `crm_atlas` pod prefiksem `radar:27:`. Schemat wersji 1 przechowuje pola date (ISO), items (lista Prospect) lub returns (lista Revisit). Adres prywatnej aplikacji zespołu znajduje się w jej chronionej konfiguracji. Rekordy nie zwiększają liczby leadów. Nie zmieniaj zasad RLS. Widok odrzuca zduplikowane identyfikatory oraz oceny różne od sumy składowych.

Ocena sortuje kolejkę. Maksima to dopasowanie usługi 30, obszar 20, bliskość terminu 20, źródło i domena 15, zweryfikowany kontakt 15. Ostatni składnik ma wartość zero dla wpisów z katalogów. Dane zmieniają się przy przeglądach na żądanie.

Analiza korzysta z istniejącego lokalnego interfejsu Handlowca na porcie 39127, ze ścieżki /ads i nagłówka X-FOTZ-Ads. Łączy się dopiero po użyciu przycisku i przesyła tylko wybrany rodzaj usługi i sprawdzony opis. Potrzebny jest działający lokalny proces i dostęp z przeglądarki. Dane z firm i odpowiedzi modelu traktuj jako niepotwierdzoną treść. Plik JSON z pojedynczą kartą nosi oznaczenie fotz-radar/1. Przekazanie do Rytmu odbywa się przez schowek. Brak zadań cyklicznych.

## Testy

Uruchom `node scripts/sales-radar.test.mjs`, `node scripts/radar-quote.test.mjs`, `node scripts/linkedin.test.mjs`, `node_modules/.bin/tsc -p tsconfig.app.json --noEmit` oraz `npm run build`.
