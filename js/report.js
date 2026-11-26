// Kopīgs atskaites modelis, ko izmanto gan Word, gan PDF eksports.

import { CHAPTERS, conditionById, worstCondition, compareNr } from './template.js';

// Atgriež sadaļas ar piezīmēm (tikai apsekotās daļas, kā prasa veidlapa)
// un visu foto sarakstu ar secīgiem numuriem "Foto Nr. 1, 2, ...".
export function buildReport(survey, notes, photos) {
  const photosByNote = new Map();
  for (const p of photos) {
    if (!photosByNote.has(p.noteId)) photosByNote.set(p.noteId, []);
    photosByNote.get(p.noteId).push(p);
  }
  for (const list of photosByNote.values()) list.sort((a, b) => a.created - b.created);

  const numbered = [];
  const chapters = [];
  for (const chapter of CHAPTERS) {
    const items = [];
    for (const [nr, name] of chapter.items) {
      const itemNotes = notes.filter(n => n.section === nr).sort((a, b) => a.created - b.created);
      const wear = survey.wear?.[nr] ?? '';
      if (!itemNotes.length && wear === '') continue;
      const rows = itemNotes.map(n => {
        const nPhotos = (photosByNote.get(n.id) || []).map(p => {
          const entry = { ...p, num: numbered.length + 1, note: n, sectionNr: nr };
          numbered.push(entry);
          return entry;
        });
        return { ...n, condition: conditionById(n.condition), photos: nPhotos };
      });
      items.push({ nr, name, notes: rows, wear, worst: worstCondition(itemNotes.map(n => n.condition)) });
    }
    if (items.length) chapters.push({ ...chapter, items: items.sort((a, b) => compareNr(a.nr, b.nr)) });
  }
  return { survey, chapters, photos: numbered };
}

// Viena piezīme kā teikums atzinuma tabulas šūnai.
export function noteText(n) {
  const parts = [];
  if (n.element) parts.push(n.element.trim() + ':');
  if (n.description) parts.push(n.description.trim().replace(/\.?$/, '.'));
  if (n.condition) parts.push(`Tehniskais stāvoklis – ${n.condition.label.toLowerCase()}.`);
  if (n.photos.length) parts.push(`(Foto Nr. ${n.photos.map(p => p.num).join(', ')})`);
  return parts.join(' ');
}

export function fmtDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}.`;
}

export function fileBase(survey) {
  const name = (survey.name || 'apsekosana').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 60);
  return `Apsekosana_${name}_${survey.date || ''}`.replace(/\s+/g, '_');
}
