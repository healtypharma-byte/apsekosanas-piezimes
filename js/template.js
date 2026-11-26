// Tehniskās apsekošanas atzinuma struktūra (pēc veidlapas "Apsekosanas Atzinums_Kopejais.docx").
// Sadaļas 2–6 ir tās, kurām piesaista piezīmes; 1. un 7. aizpilda objekta kartītē.

export const GENERAL_FIELDS = [
  ['1.1', 'būves veids'],
  ['1.2', 'apbūves laukums (m²)'],
  ['1.3', 'būvtilpums (m³)'],
  ['1.4', 'kopējā platība (m²)'],
  ['1.5', 'stāvu skaits'],
  ['1.6', 'zemesgabala kadastra numurs'],
  ['1.7', 'zemesgabala platība (m² pilsētās, ha lauku teritorijās)'],
  ['1.8', 'būves iepriekšējais īpašnieks'],
  ['1.9', 'būves pašreizējais īpašnieks'],
  ['1.10', 'būvprojekta autors'],
  ['1.11', 'būvprojekta nosaukums, akceptēšanas gads un datums'],
  ['1.12', 'būves nodošana ekspluatācijā (gads un datums)'],
  ['1.13', 'būves konservācijas gads un datums'],
  ['1.14', 'būves renovācijas (kapitālā remonta), rekonstrukcijas, restaurācijas gads'],
  ['1.15', 'būves inventarizācijas plāns: numurs, izsniegšanas gads un datums'],
];

export const CHAPTERS = [
  {
    nr: '2', title: 'Situācija', items: [
      ['2.1', 'zemesgabala izmantošanas atbilstība teritorijas plānojumam'],
      ['2.2', 'būves izvietojums zemesgabalā'],
      ['2.3', 'būves plānojums'],
    ],
  },
  {
    nr: '3', title: 'Teritorijas labiekārtojums', items: [
      ['3.1', 'brauktuves, ietves, celiņi un saimniecības laukumi'],
      ['3.2', 'bērnu rotaļlaukumi, atpūtas laukumi un sporta laukumi'],
      ['3.3', 'apstādījumi un mazās arhitektūras formas'],
      ['3.4', 'nožogojums un atbalsta sienas'],
    ],
  },
  {
    nr: '4', title: 'Būves daļas', items: [
      ['4.1', 'pamati un pamatne'],
      ['4.2', 'nesošās sienas, ailu sijas un pārsedzes'],
      ['4.3', 'karkasa elementi: kolonnas, rīģeļi un sijas'],
      ['4.4', 'pašnesošās sienas'],
      ['4.5', 'šuvju hermetizācija, hidroizolācija un siltumizolācija'],
      ['4.6', 'pagraba, starpstāvu, bēniņu pārsegumi'],
      ['4.7', 'būves telpiskās noturības elementi'],
      ['4.8', 'jumta elementi: nesošā konstrukcija, jumta klājs, jumta segums, lietusūdens novadsistēma'],
      ['4.9', 'balkoni, lodžijas, lieveņi, jumtiņi'],
      ['4.10', 'kāpnes un pandusi'],
      ['4.11', 'starpsienas'],
      ['4.12', 'grīdas'],
      ['4.13', 'ailu aizpildījumi: vārti, ārdurvis, iekšdurvis, logi, lūkas'],
      ['4.14', 'apkures krāsnis, virtuves pavardi, dūmeņi'],
      ['4.15', 'konstrukciju un materiālu ugunsizturība'],
      ['4.16', 'ventilācijas šahtas un kanāli'],
      ['4.17', 'liftu šahtas'],
      ['4.18', 'iekšējā apdare un arhitektūras detaļas'],
      ['4.19', 'ārējā apdare un arhitektūras detaļas'],
      ['4.20', 'citas būves daļas'],
    ],
  },
  {
    nr: '5', title: 'Iekšējie inženiertīkli un iekārtas', items: [
      ['5.1', 'aukstā ūdens un kanalizācijas cauruļvadi, sanitārtehniskā iekārta, ūdens skaitītāji'],
      ['5.2', 'karstā ūdens cauruļvadi, izolācija, ūdenssildītāji, skaitītāji'],
      ['5.3', 'ugunsdzēsības ūdensvads, automātiskās sistēmas un pretdūmu aizsardzība'],
      ['5.4', 'apkures sistēma, cauruļvadi, stāvvadi, katli, siltummaiņi, automātika'],
      ['5.5', 'centrālapkures radiatori, kaloriferi, konvektori, siltuma regulatori'],
      ['5.6', 'ventilācijas un gaisa kondicionēšanas iekārta'],
      ['5.7', 'atkritumu vadi un kameras'],
      ['5.8', 'gāzesvadi un iekārtas, gāzes ūdenssildītāji, katli, skaitītāji'],
      ['5.9', 'elektroapgādes sistēma un elektrotehniskās ietaises'],
      ['5.10', 'apsardzes, signalizācijas, saziņas un citas iekārtas'],
      ['5.11', 'vājstrāvas tīkli un ietaises'],
      ['5.12', 'lifta iekārta'],
      ['5.13', 'citas ietaises un iekārtas'],
    ],
  },
  {
    nr: '6', title: 'Ārējie inženiertīkli', items: [
      ['6.1', 'ūdensapgāde'],
      ['6.2', 'kanalizācija'],
      ['6.3', 'drenāžas sistēmas'],
      ['6.4', 'siltumapgāde'],
      ['6.5', 'gāzes apgāde'],
      ['6.6', 'zibensaizsardzība'],
      ['6.7', 'citas sistēmas'],
    ],
  },
];

export const CONDITIONS = [
  { id: 'labs', label: 'Labs', color: '#2e7d32' },
  { id: 'apmierinoss', label: 'Apmierinošs', color: '#9e9d24' },
  { id: 'neapmierinoss', label: 'Neapmierinošs', color: '#ef6c00' },
  { id: 'avarijas', label: 'Avārijas', color: '#c62828' },
];

const ITEM_INDEX = new Map(CHAPTERS.flatMap(c => c.items.map(([nr, name]) => [nr, { nr, name, chapter: c }])));

export function itemByNr(nr) {
  return ITEM_INDEX.get(nr);
}

export function conditionById(id) {
  return CONDITIONS.find(c => c.id === id);
}

// Sliktākais stāvoklis no piezīmēm (lai sadaļas kopsavilkumā rādītu kritiskāko).
export function worstCondition(ids) {
  let worst = -1;
  for (const id of ids) worst = Math.max(worst, CONDITIONS.findIndex(c => c.id === id));
  return worst >= 0 ? CONDITIONS[worst] : null;
}

// Salīdzina punktu numurus kā "4.2" < "4.10".
export function compareNr(a, b) {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}
