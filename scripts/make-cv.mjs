// Builds the downloadable CV from src/data/site.js, so the page and the PDF
// cannot drift apart. Skipped when cv.generate is false (official CV supplied).
import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { finished } from 'node:stream/promises';
import PDFDocument from 'pdfkit';
import {
  cv, dossier, exhibitions, footer, identity, publications, scholarship, thesis,
} from '../src/data/site.js';

if (!cv.generate) process.exit(0);

const root = new URL('..', import.meta.url);
const font = (path) => fileURLToPath(new URL(`node_modules/${path}`, root));
const out = fileURLToPath(new URL(`public/${cv.file}`, root));

const INK = '#171615';
const MUTED = '#68645e';
const TERRACOTTA = '#9e472a';
const OCHRE = '#c89d3c';

await mkdir(dirname(out), { recursive: true });
const doc = new PDFDocument({
  size: 'A4',
  margins: { top: 56, bottom: 72, left: 56, right: 56 },
  bufferPages: true,
  info: { Title: `Curriculum Vitae — ${identity.name}`, Author: identity.name },
});
const stream = createWriteStream(out);
doc.pipe(stream);

doc.registerFont('serif', font('@fontsource/cormorant-garamond/files/cormorant-garamond-latin-400-normal.woff'));
doc.registerFont('sans', font('@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-400-normal.woff'));
doc.registerFont('mono', font('@fontsource/space-mono/files/space-mono-latin-400-normal.woff'));

const left = doc.page.margins.left;
const width = doc.page.width - left - doc.page.margins.right;
const bottom = () => doc.page.height - doc.page.margins.bottom;
const ensure = (height) => doc.y + height > bottom() && doc.addPage();

function heading(text) {
  ensure(72);
  doc.y += 18;
  doc.font('mono').fontSize(8.5).fillColor(TERRACOTTA).text(text.toUpperCase(), left, doc.y, { characterSpacing: 0.8 });
  doc.moveTo(left, doc.y + 4).lineTo(left + width, doc.y + 4).lineWidth(0.5).strokeColor('#e3dfd6').stroke();
  doc.y += 12;
}

function row(label, title, note) {
  const inner = width - 68;
  doc.font('sans').fontSize(10);
  let height = doc.heightOfString(title, { width: inner });
  if (note) height += doc.fontSize(8.5).heightOfString(note, { width: inner });
  ensure(height + 8);
  const y = doc.y;
  doc.font('mono').fontSize(8.5).fillColor(MUTED).text(String(label), left, y + 1, { width: 60 });
  doc.font('sans').fontSize(10).fillColor(INK).text(title, left + 68, y, { width: inner });
  if (note) doc.fontSize(8.5).fillColor(MUTED).text(note, left + 68, doc.y, { width: inner });
  doc.y += 6;
}

const paragraph = (text, color = INK, size = 10) =>
  doc.font('sans').fontSize(size).fillColor(color).text(text, left, doc.y, { width, lineGap: 2 });

/* ---------- title block ---------- */
doc.font('serif').fontSize(34).fillColor(INK).text('Johnson Olarinde Oladesu', left, 56);
doc.font('mono').fontSize(8.5).fillColor(MUTED).text('CURRICULUM VITAE', { characterSpacing: 1.5 });
doc.rect(left, doc.y + 8, 96, 3).fill(OCHRE);
doc.y += 24;
paragraph(dossier.appointment.rank);
paragraph(dossier.appointment.place, MUTED);
const email = footer.contacts.find((c) => c.href?.startsWith('mailto:'));
if (email) paragraph(`${email.value}  ·  Instagram ${identity.instagram.handle}`, MUTED);

heading('Biography');
paragraph(dossier.biography);
doc.y += 4;
paragraph(`Current research: ${dossier.appointment.research}.`);

heading('Education');
for (const e of dossier.education) row(e.year, e.degree, e.place);

heading('Doctoral research');
row(thesis.year, thesis.title, thesis.degree);

heading('Professional bodies');
for (const m of dossier.memberships) row(m.since, m.name);

heading('Solo exhibitions');
for (const x of exhibitions.solo) row(x.year, x.title, x.venue);
heading('Group exhibitions');
for (const x of exhibitions.group) row(x.year, x.title, x.venue);
heading('Fairs and public showings');
for (const x of exhibitions.fairs) row(x.year, x.title, x.venue);
heading('Curatorial and jury service');
for (const x of exhibitions.curatorial) row(x.year, x.title, x.venue);
heading('Commissions');
paragraph(exhibitions.commissions);

heading('Publications');
for (const p of publications) row(p.year, p.title, [p.with && `With ${p.with}.`, p.venue].filter(Boolean).join(' '));

heading('Scholarship on the artist');
for (const s of scholarship) row(s.year, s.title, `${s.author}. ${s.venue}.`);

/* ---------- running footer ---------- */
const { start, count } = doc.bufferedPageRange();
for (let i = start; i < start + count; i++) {
  doc.switchToPage(i);
  doc.page.margins.bottom = 0;
  doc.font('mono').fontSize(7).fillColor(MUTED);
  doc.text(
    `Draft compiled for the studio archive from the public record, ${cv.compiled}. Not an official university CV.`,
    left, doc.page.height - 48, { width: width - 48 },
  );
  doc.text(`${i + 1} / ${count}`, left + width - 40, doc.page.height - 48, { width: 40, align: 'right' });
}

doc.end();
await finished(stream);
console.log(`cv ${cv.file} (${count} pages)`);
