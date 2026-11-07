/** Employees as listed on the paper forms (surname first, as printed). */
export const EMPLOYEES: { last: string; first: string }[] = [
  // Sheet 1
  { last: "Pavlovscaia", first: "Natalia" },
  { last: "Perciuc", first: "Marina" },
  { last: "Melnic", first: "Ala" },
  { last: "Braga", first: "Iana" },
  { last: "Dadu", first: "Rosina" },
  { last: "Crudu", first: "Dumitru" },
  { last: "Hîncu", first: "Ana" },
  { last: "Vacarciuc", first: "Iuliana" },
  { last: "Peredelcu", first: "Valeriu" },
  { last: "Dopira", first: "Iurie" },
  { last: "Teterea", first: "Mihai" },
  { last: "Pavlovschi", first: "Petru" },
  { last: "Garam", first: "Tatiana" },
  { last: "Ievchev", first: "Ghenadii" },
  { last: "Bodrug", first: "Oleg" },
  { last: "Holostenco", first: "Victoria" },
  { last: "Zagordani", first: "Natalia" },
  { last: "Tischenco", first: "Ecaterina" },
  { last: "Muțarschi", first: "Nina" },
  { last: "Trofăilă", first: "Evelina" },
  { last: "Pascov", first: "Ecaterina" },
  { last: "Bradu", first: "Ecaterina" },
  { last: "Stavinschi", first: "Ana" },
  { last: "Volosciuc", first: "Natalia" },
  { last: "Volosciuc", first: "Diana" },
  { last: "Caterinciuc", first: "Ala" },
  { last: "Vija", first: "Ina" },
  { last: "Melnic", first: "Irina" },
  // Sheet 2
  { last: "Iepure", first: "Maria" },
  { last: "Tischenco", first: "Dmitrii" },
  { last: "Raileanu", first: "Cristian" },
  { last: "Iațmirschi", first: "Serghei" },
  { last: "Yeromenko", first: "Kamilla" },
  { last: "Pavelescu", first: "Bianca" },
  { last: "Melnycova", first: "Anastasiia" },
  { last: "Egorova", first: "Maia" },
  { last: "Rusu", first: "Elena" },
  { last: "Gurduială", first: "Cristina" },
  { last: "Benzing", first: "Maria" },
  { last: "Creangă", first: "Galina" },
  { last: "Cheltuială", first: "Galina" },
  { last: "Soloviov", first: "Mihail" },
  { last: "Cuvaeva", first: "Nastea" },
  { last: "Morari", first: "Anastasia" },
  { last: "Vorobiova", first: "Marina" },
  { last: "Bernic", first: "Ghenadie" },
  { last: "Cazacu", first: "Radu" },
  { last: "Rogojinaru", first: "Dumitru" },
  { last: "Șumila", first: "Denis" },
  { last: "Sluchin", first: "Andrei" },
  // Printed as "D-l Vasile" — surname unknown, fill in later from the admin page.
  { last: "", first: "Vasile" },
];

/** Shared role accounts (rename/replace from the admin page once real people are assigned). */
export const ROLE_ACCOUNTS = [
  { username: "contabilitate", first: "Contabilitate", last: "", role: "accounting" as const },
  // Administrator: manages all accounts, including accounting ones (resets "contabilitate" if forgotten).
  { username: "administrator", first: "Administrator", last: "", role: "admin" as const },
  { username: "catering", first: "Catering", last: "", role: "caterer" as const },
];

type D = [ro: string, ru: string];
type DayMenu = { standard: D[]; obisnuit: D[]; dieta: D[]; post: D[] };

/** Menu for 9–13 November 2026, from the caterer's sheet (RU) with Romanian translations. */
export const DEMO_WEEK = "2026-11-09";
export const DEMO_MENU: DayMenu[] = [
  {
    standard: [
      ["Plăcintă cu cartofi", "Плацинда с картофелем"],
      ["Salată „Senior Pomidor”", "Салат Сеньор Помидор"],
      ["Fricasé", "Фрикасе"],
      ["Hrișcă", "Гречка"],
    ],
    obisnuit: [
      ["Supă-cremă de linte", "Суп-пюре из чечевицы"],
      ["Salată „Senior Pomidor”", "Салат Сеньор Помидор"],
      ["Fricasé", "Фрикасе"],
      ["Hrișcă", "Гречка"],
    ],
    dieta: [
      ["Supă-cremă de linte", "Суп-пюре из чечевицы"],
      ["Salată de varză și morcov", "Салат из капусты и моркови"],
      ["Pârjoală cu cașcaval", "Котлета с сыром"],
      ["Fasole verde cu legume", "Фасоль стручковая с овощами"],
    ],
    post: [
      ["Supă-cremă de linte", "Суп-пюре из чечевицы"],
      ["Salată de varză și morcov", "Салат из капусты и моркови"],
      ["Tăiței soba din hrișcă cu legume", "Гречневая лапша Соба с овощами"],
    ],
  },
  {
    standard: [
      ["Plăcintă cu brânză de vaci", "Плацинда с творогом"],
      ["Salată „Acicuc”", "Салат Ачичук"],
      ["Pilaf", "Плов"],
    ],
    obisnuit: [
      ["Supă bulgărească", "Суп Болгарский"],
      ["Salată „Acicuc”", "Салат Ачичук"],
      ["Pilaf", "Плов"],
    ],
    dieta: [
      ["Supă bulgărească", "Суп Болгарский"],
      ["Ardei copți", "Перец запеченный"],
      ["Pulpă de pui la cuptor", "Бедро запеченное"],
      ["Cartofi fierți", "Картофель отварной"],
    ],
    post: [
      ["Supă de cartofi", "Суп картофельный"],
      ["Ardei copți", "Перец запеченный"],
      ["Pilaf cu ciuperci", "Плов с грибами"],
    ],
  },
  {
    standard: [
      ["Plăcintă cu vișine", "Плацинда с вишней"],
      ["Salată „de toamnă”", "Салат Осенний"],
      ["Varză înăbușită cu legume, carne de porc și afumături", "Капуста, тушенная с овощами, свининой и копченостями"],
    ],
    obisnuit: [
      ["Ciorbă", "Чорба"],
      ["Salată „de toamnă”", "Салат Осенний"],
      ["Varză înăbușită cu legume, carne de porc și afumături", "Капуста, тушенная с овощами, свининой и копченостями"],
    ],
    dieta: [
      ["Ciorbă", "Чорба"],
      ["Salată de roșii și castraveți", "Салат из помидор и огурцов"],
      ["Lasagna", "Лазанья"],
    ],
    post: [
      ["Supă de spanac cu năut și legume", "Суп из шпината с нутом и овощами"],
      ["Salată „de toamnă”", "Салат Осенний"],
      ["Varză înăbușită cu legume și prune uscate", "Капуста, тушенная с овощами и черносливом"],
    ],
  },
  {
    standard: [
      ["Plăcintă cu carne", "Плацинда с мясом"],
      ["Salată Coleslaw", "Салат Коул-Слоу"],
      ["Șnițel copt cu cașcaval", "Отбивная, запеченная с сыром"],
      ["Piure de cartofi", "Пюре картофельное"],
    ],
    obisnuit: [
      ["Supă cu tăiței de casă", "Суп с домашней лапшой"],
      ["Salată Coleslaw", "Салат Коул-Слоу"],
      ["Șnițel copt cu cașcaval", "Отбивная, запеченная с сыром"],
      ["Piure de cartofi", "Пюре картофельное"],
    ],
    dieta: [
      ["Supă cu tăiței de casă", "Суп с домашней лапшой"],
      ["Salată din legume coapte", "Салат из запеченных овощей"],
      ["File de pui cu broccoli în sos de smântână", "Филе куриное с брокколи в сливочном соусе"],
      ["Orez", "Рис"],
    ],
    post: [
      ["Supă de tăiței de post", "Суп-лапша постный"],
      ["Salată din legume coapte", "Салат из запеченных овощей"],
      ["Legume la abur", "Овощи паровые"],
      ["Orez", "Рис"],
    ],
  },
  {
    standard: [
      ["Plăcintă cu dovleac", "Плацинда с тыквой"],
      ["Salată de legume cu porumb", "Салат овощной с кукурузой"],
      ["Paste bolognese", "Паста болоньезе"],
    ],
    obisnuit: [
      ["Supă-cremă de ciuperci", "Суп-пюре из грибов"],
      ["Salată de legume cu porumb", "Салат овощной с кукурузой"],
      ["Paste bolognese", "Паста болоньезе"],
    ],
    dieta: [
      ["Supă-cremă de ciuperci", "Суп-пюре из грибов"],
      ["Salată de cartofi", "Салат картофельный"],
      ["Frigăruie", "Шашлычок"],
      ["Cuscus cu legume", "Кус-кус с овощами"],
    ],
    post: [
      ["Supă de orez", "Суп Рисовый"],
      ["Salată de legume cu porumb", "Салат овощной с кукурузой"],
      ["Paste cu sos arrabbiata", "Паста с соусом Арабьятта"],
    ],
  },
];
