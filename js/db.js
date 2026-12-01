// Datu glabāšana ierīcē (IndexedDB). Darbojas bez interneta.
// Glabātuves: surveys (apsekošanas objekti), notes (piezīmes), photos (foto kā Blob).

const DB_NAME = 'apsekosanas-piezimes';
const DB_VERSION = 1;
let dbPromise;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('surveys', { keyPath: 'id' });
        const notes = db.createObjectStore('notes', { keyPath: 'id' });
        notes.createIndex('surveyId', 'surveyId');
        const photos = db.createObjectStore('photos', { keyPath: 'id' });
        photos.createIndex('surveyId', 'surveyId');
        photos.createIndex('noteId', 'noteId');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function done(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(name, mode = 'readonly') {
  const db = await open();
  return db.transaction(name, mode).objectStore(name);
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export async function put(name, value) {
  const tx = (await open()).transaction(name, 'readwrite');
  tx.objectStore(name).put(value);
  // Gaida transakcijas beigas: vietas trūkuma kļūda var parādīties tikai tad.
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export async function get(name, id) {
  return done((await store(name)).get(id));
}

export async function all(name) {
  return done((await store(name)).getAll());
}

export async function byIndex(name, index, value) {
  return done((await store(name)).index(index).getAll(value));
}

export async function remove(name, id) {
  return done((await store(name, 'readwrite')).delete(id));
}

export async function deleteNote(noteId) {
  for (const p of await byIndex('photos', 'noteId', noteId)) await remove('photos', p.id);
  await remove('notes', noteId);
}

export async function deleteSurvey(surveyId) {
  for (const p of await byIndex('photos', 'surveyId', surveyId)) await remove('photos', p.id);
  for (const n of await byIndex('notes', 'surveyId', surveyId)) await remove('notes', n.id);
  await remove('surveys', surveyId);
}

// --- Pārnešana starp telefonu un datoru: viens JSON fails ar foto base64 formā ---

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(url) {
  return (await fetch(url)).blob();
}

// Atgriež JSON kā Blob, saliktu pa daļām, lai simti foto neveidotu vienu milzu tekstu.
export async function exportSurvey(surveyId) {
  const survey = await get('surveys', surveyId);
  const notes = await byIndex('notes', 'surveyId', surveyId);
  const parts = [`{"format":"apsekosanas-piezimes","version":1,"survey":${JSON.stringify(survey)},"notes":${JSON.stringify(notes)},"photos":[`];
  for (const [i, p] of (await byIndex('photos', 'surveyId', surveyId)).entries()) {
    const json = JSON.stringify({ ...p, blob: undefined, data: await blobToDataUrl(p.blob) });
    parts.push(new Blob([i ? ',' : '', json]));
  }
  parts.push(']}');
  return new Blob(parts, { type: 'application/json' });
}

// Ievada eksportēto failu. Ja tāds objekts jau ir ierīcē, to aizstāj ar jauno versiju.
export async function importSurvey(data) {
  if (data?.format !== 'apsekosanas-piezimes') throw new Error('Šis nav apsekošanas piezīmju fails.');
  await deleteSurvey(data.survey.id);
  await put('surveys', data.survey);
  for (const n of data.notes) await put('notes', n);
  for (const p of data.photos) {
    const { data: url, ...rest } = p;
    await put('photos', { ...rest, blob: await dataUrlToBlob(url) });
  }
  return data.survey;
}
