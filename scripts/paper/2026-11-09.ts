/**
 * Transcription of the handwritten lunch forms for 9–13 November 2026 (two sheets).
 * Codes per day (Mon…Fri): S Standard · O Obișnuit · D Dietă · P Post · A absent (crossed out) · "-" empty.
 * Cells marked in NOTES were ambiguous on paper — check them before importing.
 */
export const WEEK = "2026-11-09";

type Day = "S" | "O" | "D" | "P" | "A" | "-";
export const ROWS: [last: string, first: string, days: [Day, Day, Day, Day, Day]][] = [
  // Sheet 1
  ["Pavlovscaia", "Natalia", ["D", "D", "D", "D", "O"]],
  ["Perciuc", "Marina", ["S", "D", "D", "S", "D"]],
  ["Melnic", "Ala", ["D", "D", "D", "O", "O"]],
  ["Braga", "Iana", ["S", "D", "D", "S", "S"]],
  ["Dadu", "Rosina", ["D", "D", "D", "S", "D"]],
  ["Crudu", "Dumitru", ["A", "D", "A", "S", "S"]],
  ["Hîncu", "Ana", ["D", "D", "D", "D", "D"]],
  ["Vacarciuc", "Iuliana", ["-", "D", "D", "-", "-"]],
  ["Peredelcu", "Valeriu", ["S", "D", "O", "O", "S"]],
  ["Dopira", "Iurie", ["D", "D", "O", "O", "D"]],
  ["Teterea", "Mihai", ["A", "A", "A", "A", "D"]],
  ["Pavlovschi", "Petru", ["S", "D", "S", "S", "S"]],
  ["Garam", "Tatiana", ["D", "O", "D", "D", "D"]],
  ["Ievchev", "Ghenadii", ["S", "S", "S", "S", "S"]],
  ["Bodrug", "Oleg", ["S", "S", "S", "S", "S"]],
  ["Holostenco", "Victoria", ["D", "S", "D", "S", "O"]],
  ["Zagordani", "Natalia", ["P", "S", "D", "D", "D"]],
  ["Tischenco", "Ecaterina", ["O", "D", "D", "O", "O"]],
  ["Muțarschi", "Nina", ["D", "S", "D", "S", "D"]],
  ["Trofăilă", "Evelina", ["D", "P", "D", "S", "D"]],
  ["Pascov", "Ecaterina", ["S", "D", "D", "S", "S"]],
  ["Bradu", "Ecaterina", ["S", "D", "D", "S", "D"]],
  ["Stavinschi", "Ana", ["O", "D", "D", "D", "D"]],
  ["Volosciuc", "Natalia", ["-", "-", "-", "-", "-"]],
  ["Volosciuc", "Diana", ["D", "D", "D", "O", "D"]],
  ["Caterinciuc", "Ala", ["O", "O", "O", "O", "D"]],
  ["Vija", "Ina", ["O", "S", "D", "S", "D"]],
  ["Melnic", "Irina", ["O", "D", "D", "O", "D"]],
  // Sheet 2
  ["Iepure", "Maria", ["-", "-", "-", "-", "-"]],
  ["Tischenco", "Dmitrii", ["O", "D", "D", "O", "O"]],
  ["Raileanu", "Cristian", ["O", "D", "D", "S", "O"]],
  ["Iațmirschi", "Serghei", ["S", "S", "D", "S", "S"]],
  ["Yeromenko", "Kamilla", ["D", "P", "D", "S", "O"]],
  ["Pavelescu", "Bianca", ["-", "-", "D", "S", "S"]],
  ["Melnycova", "Anastasiia", ["S", "S", "-", "-", "-"]],
  ["Egorova", "Maia", ["D", "D", "D", "O", "-"]],
  ["Rusu", "Elena", ["O", "D", "D", "D", "O"]],
  ["Gurduială", "Cristina", ["D", "D", "S", "O", "D"]],
  ["Benzing", "Maria", ["S", "D", "S", "O", "D"]],
  ["Creangă", "Galina", ["D", "D", "S", "O", "D"]],
  ["Cheltuială", "Galina", ["D", "-", "-", "-", "-"]],
  ["Soloviov", "Mihail", ["O", "O", "O", "O", "O"]],
  ["Cuvaeva", "Nastea", ["D", "-", "D", "S", "O"]],
  ["Morari", "Anastasia", ["S", "S", "S", "S", "O"]],
  ["Vorobiova", "Marina", ["S", "D", "S", "S", "O"]],
  ["Bernic", "Ghenadie", ["S", "S", "D", "S", "D"]],
  ["Cazacu", "Radu", ["S", "S", "D", "S", "D"]],
  ["Rogojinaru", "Dumitru", ["O", "O", "O", "O", "O"]],
  ["Șumila", "Denis", ["D", "D", "D", "D", "D"]],
  ["Sluchin", "Andrei", ["S", "O", "D", "S", "S"]],
  ["", "Vasile", ["S", "S", "S", "S", "S"]],
];

export const NOTES = [
  "Teterea Mihai, Fri: bold tick in Dietă, Post scribbled out → Dietă",
  "Trofăilă Evelina / Pascov Ecaterina, Fri: Pascov's row has two ticks (Standard + Dietă), Trofăilă's has none → assumed Trofăilă = Dietă, Pascov = Standard",
  "Iațmirschi Serghei: marked with '+' instead of ticks → treated as choices",
  "Yeromenko Kamilla, Thu: Standard ticked, Obișnuit scribbled out → Standard",
  "Bodrug Oleg: every tick sits on the Standard/Obișnuit line → read as Standard",
  "Melnycova Anastasiia / Egorova Maia, Fri: pink highlighter, no tick → no lunch",
  "Crudu Dumitru Mon+Wed and Teterea Mihai Mon–Thu: line drawn through → absent",
];
