// Foto mapes: noklusējuma saraksts un gatavās pakas (ZIP) izveide.

import * as db from './db.js';
import { zip } from './zip.js';

export const ROOT = 'root'; // titulbilde – ZIP failā nonāk mapes "4 Bildes" saknē

// Noklusējuma mapes un to secība (apsekošanas laikā var mainīt).
const DEFAULT_NAMES = [
  'Fasade',
  'Celini & kresli & Zogs 7 Apstadijumi',
  'Pagrabs & Pagraba sienas ar izmeriem',
  'Elektribas sadale pagraba & skapis EL',
  'Siltummezgls',
  'Pagraba horiz. & Vertik. caurulvadi',
  'Parseg. panelu platums & augstums',
  'Pagraba arsienu ribotie paneli',
  'Pagraba cokola gaismas akas',
  'Pagraba kapnu telpa ar izmeriem',
  'Auksta ud. ievad. pagraba',
  'Ekas kapnu telpas un nesosas sienas',
  'Ekas beninu parsegums un jumts',
  'Plaisas ekas kapnu telpas',
  '8 dz. sienas & stavvadi & skaitit',
  'Nesosas kiegelu sienas & Cokols',
  'Ieejas mezgls',
  'Arejie inzeniertikli & Akas',
  'Gazes ievads',
  'Spelu laukumi',
  'Vedinasanas lukas',
];

const TEMPLATE_KEY = 'folderTemplate';

function templateNames() {
  try {
    const saved = JSON.parse(localStorage.getItem(TEMPLATE_KEY));
    if (Array.isArray(saved) && saved.length) return saved;
  } catch { /* bojāts ieraksts – lieto noklusējumu */ }
  return DEFAULT_NAMES;
}

export function saveTemplate(folders) {
  localStorage.setItem(TEMPLATE_KEY, JSON.stringify(folders.map(f => f.name)));
}

// Arī agrāk izveidotām apsekošanām pievieno mapju sarakstu pirmajā atvēršanas reizē.
export async function ensureFolders(s) {
  if (!s.folders) {
    s.folders = templateNames().map(name => ({ id: db.uid(), name }));
    await db.put('surveys', s);
  }
  return s.folders;
}

// Nosaukums, ko Windows pieņem kā mapes vai faila vārdu.
export function cleanName(name) {
  return String(name ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '');
}

export function nameTaken(folders, name, exceptId) {
  return folders.some(f => f.id !== exceptId && f.name.toLowerCase() === name.toLowerCase());
}

const byTaken = (a, b) => (a.taken || a.created) - (b.taken || b.created) || a.created - b.created;

export async function folderPhotos(surveyId) {
  const map = new Map();
  for (const p of (await db.byIndex('photos', 'surveyId', surveyId)).filter(p => p.folderId).sort(byTaken)) {
    if (!map.has(p.folderId)) map.set(p.folderId, []);
    map.get(p.folderId).push(p);
  }
  return map;
}

function stamp(ms) {
  const d = new Date(ms), z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}-${z(d.getMinutes())}-${z(d.getSeconds())}`;
}

function photoName(p, i) {
  const caption = cleanName(p.caption);
  return `${String(i + 1).padStart(3, '0')}_${stamp(p.taken || p.created)}${caption ? '_' + caption : ''}.jpg`;
}

// Gatavā paka: "4 Bildes/<mape>/..." + piezīmju foto + Word atzinuma melnraksts.
export async function buildPackage(survey, report, docx, baseName, onProgress) {
  const photos = await folderPhotos(survey.id);
  const files = [];
  const add = (list, dir) => list.forEach((p, i) =>
    files.push({ name: `4 Bildes/${dir}${photoName(p, i)}`, data: p.blob, modified: p.taken || p.created }));

  add(photos.get(ROOT) || [], '');
  for (const f of survey.folders || []) add(photos.get(f.id) || [], cleanName(f.name) + '/');
  for (const p of report.photos) {
    const label = cleanName(`Foto Nr. ${p.num} - ${p.sectionNr} ${p.note.element || ''}`);
    files.push({ name: `4 Bildes/Piezimju foto/${label}.jpg`, data: p.blob, modified: p.created });
  }
  files.push({ name: `${baseName}.docx`, data: docx });
  return zip(files, 'application/zip', onProgress);
}
