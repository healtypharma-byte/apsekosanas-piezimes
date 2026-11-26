// PDF atskaite: sagatavo drukas skatu un atver pārlūka drukas logu,
// kur izvēlas "Saglabāt kā PDF" (darbojas gan datorā, gan telefonā).

import { GENERAL_FIELDS } from './template.js';
import { noteText, fmtDate, fileBase } from './report.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nl = s => esc(s).replace(/\n/g, '<br>');

export async function printReport(report) {
  const { survey: s, chapters, photos } = report;
  const urls = [];
  const imgUrl = blob => { const u = URL.createObjectURL(blob); urls.push(u); return u; };

  const general = GENERAL_FIELDS.filter(([nr]) => s.general?.[nr])
    .map(([nr, label]) => `<tr><td class="nr">${nr}</td><td>${esc(label)}</td><td><b>${esc(s.general[nr])}</b></td></tr>`).join('');

  const sections = chapters.map(ch => `
    <h2>${ch.nr}. ${esc(ch.title)}</h2>
    ${ch.items.map(it => `
      <section class="item">
        <h3>${it.nr}. ${esc(it.name)}
          ${it.worst ? `<span class="badge" style="background:${it.worst.color}">${esc(it.worst.label)}</span>` : ''}
          ${it.wear !== '' ? `<span class="wear">nolietojums ${esc(it.wear)}%</span>` : ''}
        </h3>
        ${it.notes.map(n => `
          <div class="note">
            <p>${nl(noteText(n))}</p>
            ${n.photos.length ? `<div class="thumbs">${n.photos.map(p => `
              <figure><img src="${imgUrl(p.blob)}"><figcaption>Foto Nr. ${p.num}${p.caption ? ' – ' + esc(p.caption) : ''}</figcaption></figure>`).join('')}</div>` : ''}
          </div>`).join('')}
      </section>`).join('')}`).join('');

  const html = `
    <header>
      <div class="muted">${nl(s.inspector)}</div>
      <h1>Apsekošanas atskaite</h1>
      <div class="obj"><b>${esc(s.name)}</b>${s.address ? ', ' + esc(s.address) : ''}${s.cadastre ? ' (kad. nr. ' + esc(s.cadastre) + ')' : ''}</div>
      <div class="muted">Apsekošanas datums: ${fmtDate(s.date)}${s.client ? ' · Pasūtītājs: ' + esc(s.client) : ''}</div>
      ${s.task ? `<div class="muted">Uzdevums: ${esc(s.task)}</div>` : ''}
    </header>
    ${general ? `<h2>1. Vispārīgas ziņas par būvi</h2><table class="gen">${general}</table>` : ''}
    ${sections || '<p class="muted">Nav piezīmju.</p>'}
    ${s.summaryWear || s.summaryConclusions ? `
      <h2>7. Kopsavilkums</h2>
      ${s.summaryWear ? `<h3>7.1. Būves tehniskais nolietojums</h3><p>${nl(s.summaryWear)}</p>` : ''}
      ${s.summaryConclusions ? `<h3>7.2. Secinājumi un ieteikumi</h3><p>${nl(s.summaryConclusions)}</p>` : ''}` : ''}
    <p class="muted foot">Kopā foto: ${photos.length}</p>`;

  const host = document.getElementById('print');
  host.innerHTML = html;
  await Promise.all([...host.querySelectorAll('img')].map(i => i.decode().catch(() => {})));

  const prevTitle = document.title;
  document.title = fileBase(s); // drukas logā kļūst par PDF faila nosaukumu
  const cleanup = () => {
    document.title = prevTitle;
    host.innerHTML = '';
    urls.forEach(URL.revokeObjectURL);
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
}
