// Apsekošanas piezīmju lietotne: saskarne un maršruti.
// Maršruti: #/  ·  #/s/<id>/<cilne>  ·  #/s/<id>/n/<piezīmesId>

import * as db from './db.js';
import { CHAPTERS, GENERAL_FIELDS, CONDITIONS, itemByNr, conditionById, compareNr } from './template.js';
import { compressImage } from './photos.js';
import { buildReport, fmtDate, fileBase } from './report.js';
import { buildDocx } from './docx.js';
import { printReport } from './pdf.js';

const $app = document.getElementById('app');
const $title = document.getElementById('title');
const $back = document.getElementById('back');
const $saved = document.getElementById('saved');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);
let objectUrls = [];
let onLeave = null; // izsauc pirms maršruta maiņas (piem., tukšas piezīmes dzēšanai)

function imgUrl(blob) {
  const u = URL.createObjectURL(blob);
  objectUrls.push(u);
  return u;
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2600);
}

function flashSaved() {
  $saved.textContent = 'Saglabāts';
  clearTimeout(flashSaved.timer);
  flashSaved.timer = setTimeout(() => ($saved.textContent = ''), 1500);
}

function debounce(fn, ms = 400) {
  let t;
  const wrapped = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  wrapped.flush = (...a) => { clearTimeout(t); return fn(...a); };
  return wrapped;
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function setHeader(title, backHref) {
  $title.textContent = title;
  $back.hidden = !backHref;
  $back.onclick = () => (location.hash = backHref);
}

// ---------- Maršrutētājs ----------

async function route() {
  if (onLeave) { const f = onLeave; onLeave = null; await f(); }
  objectUrls.forEach(URL.revokeObjectURL);
  objectUrls = [];
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  try {
    if (parts[0] === 's' && parts[2] === 'n') await viewNote(parts[1], parts[3]);
    else if (parts[0] === 's') await viewSurvey(parts[1], parts[2] || 'piezimes');
    else await viewHome();
  } catch (e) {
    console.error(e);
    $app.innerHTML = `<div class="card">Kļūda: ${esc(e.message)}</div><a class="btn" href="#/">Uz sākumu</a>`;
  }
  window.scrollTo(0, 0);
}

// ---------- Sākums: apsekošanu saraksts ----------

async function viewHome() {
  setHeader('Apsekošanas piezīmes');
  const surveys = (await db.all('surveys')).sort((a, b) => b.updated - a.updated);
  const notes = await db.all('notes');
  const count = id => notes.filter(n => n.surveyId === id).length;

  $app.innerHTML = `
    ${surveys.length ? surveys.map(s => `
      <a class="card list-item" href="#/s/${s.id}">
        <div class="t">${esc(s.name || 'Bez nosaukuma')}</div>
        <div class="muted">${esc(s.address || '')}${s.address ? ' · ' : ''}${fmtDate(s.date)} · ${count(s.id)} piezīmes</div>
      </a>`).join('') : `<div class="empty">Vēl nav nevienas apsekošanas.<br>Sāciet ar pogu „+ Jauna apsekošana”.</div>`}
    <div class="row" style="margin-top:16px">
      <label class="btn">Ievietot failu no citas ierīces
        <input type="file" accept=".json,application/json" hidden id="imp">
      </label>
    </div>
    <button class="btn primary fab" id="new">+ Jauna apsekošana</button>`;

  document.getElementById('new').onclick = async () => {
    const s = {
      id: db.uid(), name: '', address: '', cadastre: '', client: '', task: '',
      date: today(), issuedDate: '', issuedTo: '',
      inspector: localStorage.getItem('inspector') || '',
      general: {}, wear: {}, summaryWear: '', summaryConclusions: '',
      created: Date.now(), updated: Date.now(),
    };
    await db.put('surveys', s);
    location.hash = `#/s/${s.id}/objekts`;
  };
  document.getElementById('imp').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const s = await db.importSurvey(JSON.parse(await file.text()));
      toast('Apsekošana ievietota');
      location.hash = `#/s/${s.id}`;
    } catch (err) {
      toast(err.message || 'Neizdevās nolasīt failu');
    }
  };
}

// ---------- Apsekošana ar cilnēm ----------

const TABS = [['piezimes', 'Piezīmes'], ['objekts', 'Objekts'], ['kopsavilkums', 'Kopsavilkums'], ['eksports', 'Eksports']];

async function viewSurvey(id, tab) {
  const s = await db.get('surveys', id);
  if (!s) { location.hash = '#/'; return; }
  setHeader(s.name || 'Jauna apsekošana', '#/');
  const tabs = `<nav class="tabs">${TABS.map(([k, l]) => `<a href="#/s/${id}/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
  const views = { piezimes: tabNotes, objekts: tabObject, kopsavilkums: tabSummary, eksports: tabExport };
  await (views[tab] || tabNotes)(s, tabs);
}

async function saveSurvey(s) {
  s.updated = Date.now();
  await db.put('surveys', s);
  flashSaved();
}

// Piesaista teksta laukus ar data-k="ceļš" pie objekta un saglabā automātiski.
function bindFields(root, s, after) {
  const save = debounce(() => saveSurvey(s));
  root.querySelectorAll('[data-k]').forEach(el => {
    el.addEventListener('input', () => {
      const path = el.dataset.k.split('|');
      let o = s;
      while (path.length > 1) { const k = path.shift(); o = o[k] ??= {}; }
      o[path[0]] = el.value;
      after?.(el);
      save();
    });
  });
  onLeave = () => save.flush();
}

async function tabNotes(s, tabs) {
  const notes = (await db.byIndex('notes', 'surveyId', s.id)).sort((a, b) => compareNr(a.section, b.section) || a.created - b.created);
  const photos = await db.byIndex('photos', 'surveyId', s.id);
  const firstPhoto = new Map();
  const photoCount = new Map();
  for (const p of photos.sort((a, b) => a.created - b.created)) {
    if (!firstPhoto.has(p.noteId)) firstPhoto.set(p.noteId, p);
    photoCount.set(p.noteId, (photoCount.get(p.noteId) || 0) + 1);
  }

  let html = tabs;
  if (!notes.length) {
    html += `<div class="empty">Vēl nav piezīmju.<br>Spiediet „+ Piezīme”, izvēlieties būves daļu, aprakstiet defektu un pievienojiet foto.</div>`;
  } else {
    let last = '';
    for (const n of notes) {
      if (n.section !== last) {
        last = n.section;
        const it = itemByNr(n.section);
        html += `<div class="sec-h">${n.section}. ${esc(it?.name || '')}</div>`;
      }
      const c = conditionById(n.condition);
      const p = firstPhoto.get(n.id);
      const cnt = photoCount.get(n.id) || 0;
      html += `
        <div class="card note" data-id="${n.id}">
          <div class="txt">
            <div class="el">${esc(n.element || 'Bez nosaukuma')} ${c ? `<span class="badge" style="background:${c.color}">${c.label}</span>` : ''}</div>
            <div class="d">${esc(n.description || '')}</div>
            ${cnt ? `<div class="muted">📷 ${cnt}</div>` : ''}
          </div>
          ${p ? `<img src="${imgUrl(p.blob)}" alt="">` : ''}
        </div>`;
    }
  }
  html += `<button class="btn primary fab" id="add">+ Piezīme</button>`;
  $app.innerHTML = html;

  $app.querySelectorAll('.note').forEach(el => (el.onclick = () => (location.hash = `#/s/${s.id}/n/${el.dataset.id}`)));
  document.getElementById('add').onclick = async () => {
    const n = {
      id: db.uid(), surveyId: s.id,
      section: localStorage.getItem('lastSection') || '4.2',
      element: '', description: '', condition: '',
      created: Date.now(), updated: Date.now(),
    };
    await db.put('notes', n);
    location.hash = `#/s/${s.id}/n/${n.id}?jauna`;
  };
}

async function tabObject(s, tabs) {
  const f = (k, label, type = 'text', ph = '') =>
    `<label class="f"><span>${label}</span><input type="${type}" data-k="${k}" value="${esc(s[k])}" placeholder="${esc(ph)}"></label>`;
  $app.innerHTML = `${tabs}
    <div class="card">
      <h2>Objekts</h2>
      ${f('name', 'Būves nosaukums', 'text', 'piem., Daudzdzīvokļu dzīvojamā māja')}
      ${f('address', 'Adrese')}
      <div class="grid2">
        ${f('cadastre', 'Būves kadastra apzīmējums')}
        ${f('date', 'Apsekošanas datums', 'date')}
      </div>
      ${f('client', 'Pasūtītājs, līguma datums un numurs')}
      <label class="f"><span>Apsekošanas uzdevums, izsniegšanas datums</span><textarea data-k="task">${esc(s.task)}</textarea></label>
      <label class="f"><span>Apsekotājs un rekvizīti (sertifikāta nr., adrese, tālrunis, e-pasts)</span><textarea data-k="inspector">${esc(s.inspector)}</textarea></label>
      <div class="grid2">
        ${f('issuedDate', 'Atzinums izsniegts (datums)', 'date')}
        ${f('issuedTo', 'Kam izsniegts')}
      </div>
    </div>
    <div class="card">
      <h2>1. Vispārīgas ziņas par būvi</h2>
      <p class="muted" style="margin-top:-4px">Var aizpildīt vēlāk birojā. Tukšie lauki atzinumā paliek tukši.</p>
      ${GENERAL_FIELDS.map(([nr, label]) => `
        <label class="f"><span>${nr}. ${esc(label)}</span><input type="text" data-k="general|${nr}" value="${esc(s.general?.[nr])}"></label>`).join('')}
    </div>`;
  bindFields($app, s, el => {
    if (el.dataset.k === 'name') $title.textContent = el.value || 'Jauna apsekošana';
    if (el.dataset.k === 'inspector') localStorage.setItem('inspector', el.value);
  });
}

async function tabSummary(s, tabs) {
  const notes = await db.byIndex('notes', 'surveyId', s.id);
  const sections = [...new Set([...notes.map(n => n.section), ...Object.keys(s.wear || {}).filter(k => s.wear[k] !== '')])].sort(compareNr);
  const critical = notes.filter(n => ['avarijas', 'neapmierinoss'].includes(n.condition))
    .sort((a, b) => CONDITIONS.findIndex(c => c.id === b.condition) - CONDITIONS.findIndex(c => c.id === a.condition) || compareNr(a.section, b.section));

  $app.innerHTML = `${tabs}
    <div class="card">
      <h2>Tehniskais nolietojums pa daļām (%)</h2>
      ${sections.length ? sections.map(nr => `
        <div class="wear-row">
          <b>${nr}.</b><span>${esc(itemByNr(nr)?.name || '')}</span>
          <input type="number" min="0" max="100" inputmode="numeric" data-k="wear|${nr}" value="${esc(s.wear?.[nr])}">
        </div>`).join('') : '<p class="muted">Kad būs piezīmes, šeit parādīsies apsekotās daļas.</p>'}
    </div>
    ${critical.length ? `
    <div class="card">
      <h2>Neapmierinošā un avārijas stāvoklī</h2>
      ${critical.map(n => {
        const c = conditionById(n.condition);
        return `<p style="margin:6px 0"><span class="badge" style="background:${c.color}">${c.label}</span> <b>${n.section}.</b> ${esc(n.element)}${n.description ? ' – ' + esc(n.description) : ''}</p>`;
      }).join('')}
    </div>` : ''}
    <div class="card">
      <h2>7. Kopsavilkums</h2>
      <label class="f"><span>7.1. Būves tehniskais nolietojums</span><textarea data-k="summaryWear" rows="5">${esc(s.summaryWear)}</textarea></label>
      <label class="f"><span>7.2. Secinājumi un ieteikumi</span><textarea data-k="summaryConclusions" rows="8">${esc(s.summaryConclusions)}</textarea></label>
    </div>`;
  bindFields($app, s);
}

async function loadReport(s) {
  const notes = await db.byIndex('notes', 'surveyId', s.id);
  const photos = await db.byIndex('photos', 'surveyId', s.id);
  return buildReport(s, notes, photos);
}

async function tabExport(s, tabs) {
  $app.innerHTML = `${tabs}
    <div class="card">
      <h2>Atskaites</h2>
      <div class="row">
        <button class="btn primary" id="docx">Word atzinuma melnraksts</button>
        <button class="btn primary" id="pdf">PDF atskaite ar foto</button>
      </div>
      <p class="muted">Word failu veido pēc veidlapas „Apsekošanas Atzinums_Kopējais”: tajā ir tikai apsekotās daļas, foto ir pielikumā ar numuriem.
      PDF atver drukas logu, kur izvēlieties <b>Saglabāt kā PDF</b>.</p>
    </div>
    <div class="card">
      <h2>Pārnest uz citu ierīci</h2>
      <p class="muted">Saglabā visu apsekošanu ar foto vienā failā. Otrā ierīcē sākumlapā spiediet „Ievietot failu no citas ierīces”.</p>
      <button class="btn" id="json">Saglabāt pārnešanas failu</button>
    </div>
    <div class="card">
      <button class="btn danger" id="del">Dzēst šo apsekošanu</button>
    </div>`;

  document.getElementById('docx').onclick = async e => {
    e.target.disabled = true;
    try {
      const blob = await buildDocx(await loadReport(s));
      download(blob, fileBase(s) + '.docx');
    } catch (err) { console.error(err); toast('Neizdevās izveidot Word failu'); }
    e.target.disabled = false;
  };
  document.getElementById('pdf').onclick = async () => printReport(await loadReport(s));
  document.getElementById('json').onclick = async () => {
    const data = await db.exportSurvey(s.id);
    download(new Blob([JSON.stringify(data)], { type: 'application/json' }), fileBase(s) + '.json');
  };
  document.getElementById('del').onclick = async () => {
    if (!confirm(`Dzēst apsekošanu „${s.name || 'bez nosaukuma'}” ar visām piezīmēm un foto? To nevar atsaukt.`)) return;
    await db.deleteSurvey(s.id);
    toast('Apsekošana izdzēsta');
    location.hash = '#/';
  };
}

// ---------- Piezīmes redaktors ----------

async function viewNote(surveyId, rawNoteId) {
  const [noteId, query] = rawNoteId.split('?');
  const isNew = query === 'jauna';
  const n = await db.get('notes', noteId);
  if (!n) { location.hash = `#/s/${surveyId}`; return; }
  const s = await db.get('surveys', surveyId);
  const back = `#/s/${surveyId}`;
  setHeader(isNew ? 'Jauna piezīme' : 'Piezīme', back);

  const options = CHAPTERS.map(ch => `<optgroup label="${ch.nr}. ${esc(ch.title)}">${ch.items.map(([nr, name]) =>
    `<option value="${nr}" ${nr === n.section ? 'selected' : ''}>${nr}. ${esc(name)}</option>`).join('')}</optgroup>`).join('');

  $app.innerHTML = `
    <div class="card">
      <label class="f"><span>Būves daļa</span><select id="section">${options}</select></label>
      <label class="f"><span>Elements / vieta</span><input type="text" id="element" value="${esc(n.element)}" placeholder="piem., Ziemeļu fasāde, asis A–B, 2. stāvs"></label>
      <label class="f"><span>Defekts, cēlonis, apraksts</span><textarea id="description" rows="5" placeholder="piem., Slīpa plaisa ķieģeļu mūrī virs loga ailas, platums līdz 3 mm. Iespējamais cēlonis – pamatu nevienmērīga sēšanās.">${esc(n.description)}</textarea></label>
      <span class="muted">Tehniskais stāvoklis</span>
      <div class="conds" id="conds">${CONDITIONS.map(c =>
        `<button type="button" data-c="${c.id}" class="${c.id === n.condition ? 'on' : ''}" style="${c.id === n.condition ? `background:${c.color}` : `color:${c.color}`}">${c.label}</button>`).join('')}</div>
    </div>
    <div class="card">
      <h2>Foto</h2>
      <div class="photos" id="photos"></div>
      <div class="row">
        <label class="btn primary">📷 Fotografēt<input type="file" accept="image/*" capture="environment" hidden id="cam"></label>
        <label class="btn">🖼 No galerijas<input type="file" accept="image/*" multiple hidden id="gal"></label>
      </div>
    </div>
    <div class="row">
      <button class="btn primary" id="done">Gatavs</button>
      <button class="btn" id="next">Saglabāt un nākamā</button>
      <button class="btn danger" id="del">Dzēst piezīmi</button>
    </div>`;

  const save = debounce(async () => {
    n.updated = Date.now();
    await db.put('notes', n);
    s.updated = Date.now();
    await db.put('surveys', s);
    flashSaved();
  });

  const field = id => document.getElementById(id);
  field('section').onchange = e => { n.section = e.target.value; localStorage.setItem('lastSection', n.section); save(); };
  field('element').oninput = e => { n.element = e.target.value; save(); };
  field('description').oninput = e => { n.description = e.target.value; save(); };
  field('conds').onclick = e => {
    const b = e.target.closest('button[data-c]');
    if (!b) return;
    n.condition = n.condition === b.dataset.c ? '' : b.dataset.c; // atkārtots klikšķis noņem izvēli
    field('conds').querySelectorAll('button').forEach(x => {
      const c = conditionById(x.dataset.c);
      const on = x.dataset.c === n.condition;
      x.classList.toggle('on', on);
      x.style.cssText = on ? `background:${c.color}` : `color:${c.color}`;
    });
    save();
  };

  async function renderPhotos() {
    const list = (await db.byIndex('photos', 'noteId', n.id)).sort((a, b) => a.created - b.created);
    field('photos').innerHTML = list.map(p => `
      <div class="photo" data-id="${p.id}">
        <img src="${imgUrl(p.blob)}" alt="">
        <button class="x" type="button" aria-label="Dzēst foto">✕</button>
        <input type="text" placeholder="Paraksts (nav obligāts)" value="${esc(p.caption || '')}">
      </div>`).join('');
    field('photos').querySelectorAll('.photo').forEach(el => {
      const p = list.find(x => x.id === el.dataset.id);
      el.querySelector('.x').onclick = async () => {
        if (!confirm('Dzēst šo foto?')) return;
        await db.remove('photos', p.id);
        renderPhotos();
      };
      const saveCap = debounce(async () => { await db.put('photos', p); flashSaved(); });
      el.querySelector('input').oninput = e => { p.caption = e.target.value; saveCap(); };
    });
  }

  async function addFiles(files) {
    for (const file of files) {
      try {
        const { blob, w, h } = await compressImage(file);
        await db.put('photos', { id: db.uid(), noteId: n.id, surveyId, blob, w, h, caption: '', created: Date.now() });
      } catch (err) {
        console.error(err);
        toast('Neizdevās pievienot foto');
      }
    }
    await renderPhotos();
    save();
  }
  field('cam').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
  field('gal').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
  await renderPhotos();

  // Tukšu jaunu piezīmi (bez teksta un foto) pēc aiziešanas izdzēš.
  onLeave = async () => {
    await save.flush();
    const hasPhotos = (await db.byIndex('photos', 'noteId', n.id)).length > 0;
    if (!n.element.trim() && !n.description.trim() && !n.condition && !hasPhotos) await db.deleteNote(n.id);
  };

  field('done').onclick = () => (location.hash = back);
  field('next').onclick = async () => {
    await save.flush();
    const nn = { id: db.uid(), surveyId, section: n.section, element: '', description: '', condition: '', created: Date.now(), updated: Date.now() };
    await db.put('notes', nn);
    location.hash = `#/s/${surveyId}/n/${nn.id}?jauna`;
  };
  field('del').onclick = async () => {
    if (!confirm('Dzēst šo piezīmi ar tās foto?')) return;
    onLeave = null;
    await db.deleteNote(n.id);
    location.hash = back;
  };

  if (isNew) field('element').focus();
}

// ---------- Starts ----------

window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
// Lūdz pārlūku neizdzēst datus, ja ierīcē pietrūkst vietas.
navigator.storage?.persist?.();
