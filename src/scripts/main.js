// Progressive enhancement: every section reads without this file.
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/* ---------- scroll reveal ---------- */

const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (prefersReduced || !('IntersectionObserver' in window)) {
  $$('[data-reveal]').forEach((el) => el.classList.add('is-visible'));
} else {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          // Honour any intent-built stagger without ever creating a layout wait.
          const delay = Number(entry.target.dataset.revealDelay || 0);
          entry.target.style.transitionDelay = `${delay}ms`;
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      }
    },
    { rootMargin: '0px 0px -12% 0px', threshold: 0.12 },
  );
  $$('[data-reveal]').forEach((el) => revealObserver.observe(el));
}

/* ---------- mobile menu and current section ---------- */

const toggle = $('.menu-toggle');
const menu = $('#site-menu');

function setMenu(open) {
  menu.classList.toggle('is-open', open);
  toggle.setAttribute('aria-expanded', String(open));
}

toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
menu.addEventListener('click', (event) => event.target.closest('a') && setMenu(false));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.classList.contains('is-open')) {
    setMenu(false);
    toggle.focus();
  }
});
document.addEventListener('click', (event) => {
  if (menu.classList.contains('is-open') && !event.target.closest('.site-header')) setMenu(false);
});

const navLinks = $$('#site-menu li a');
const navTargets = navLinks.map((link) => $(link.getAttribute('href')));
let ticking = false;

function markCurrent() {
  ticking = false;
  const probe = window.innerHeight * 0.35;
  navLinks.forEach((link, i) => {
    const box = navTargets[i].getBoundingClientRect();
    if (box.top <= probe && box.bottom > probe) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
}

window.addEventListener(
  'scroll',
  () => {
    if (!ticking) requestAnimationFrame(markCurrent);
    ticking = true;
  },
  { passive: true },
);
markCurrent();

/* ---------- touch gallery controls ---------- */

const carousels = $$('[data-carousel]').map((track) => {
  const controls = $(`[data-controls="${track.dataset.carousel}"]`);
  const counter = $('.swipe-count', controls);
  const [previous, next] = $$('[data-step]', controls);
  const items = () => [...track.children].filter((child) => !child.hidden);
  const offset = (item) => item.offsetLeft - items()[0].offsetLeft;

  function index() {
    const list = items();
    // The final card cannot scroll to the left edge, so treat the end as last.
    if (track.scrollLeft >= track.scrollWidth - track.clientWidth - 4) return list.length - 1;
    let best = 0;
    list.forEach((item, i) => {
      if (Math.abs(offset(item) - track.scrollLeft) < Math.abs(offset(list[best]) - track.scrollLeft)) best = i;
    });
    return best;
  }

  function update() {
    const total = items().length;
    const at = total ? index() : 0;
    controls.hidden = total < 2;
    counter.textContent = `${at + 1} / ${total}`;
    previous.disabled = at <= 0;
    next.disabled = at >= total - 1;
  }

  controls.addEventListener('click', (event) => {
    const button = event.target.closest('[data-step]');
    if (!button) return;
    const list = items();
    const target = list[Math.max(0, Math.min(list.length - 1, index() + Number(button.dataset.step)))];
    track.scrollTo({ left: offset(target), behavior: 'smooth' });
  });
  track.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
  window.addEventListener('resize', update);
  update();
  return { track, update };
});

/* ---------- catalogue filters ---------- */

const cards = $$('.card');
const pills = $$('.pill');
const availableOnly = $('#available-only');
const count = $('#result-count');
const empty = $('#works-empty');
const ledger = $('#early-ledger');
let series = 'all';

function applyFilters() {
  let shown = 0;
  for (const card of cards) {
    const inSeries = series === 'all' || card.dataset.series.split(' ').includes(series);
    const match = inSeries && (!availableOnly.checked || card.dataset.available === 'true');
    card.hidden = !match;
    if (match) card.dataset.slot = String(shown++ % 4);
  }

  const early = series === 'early';
  const titles = $$('li', ledger).length;
  ledger.hidden = !early || availableOnly.checked;
  empty.hidden = shown > 0 || (early && !availableOnly.checked);
  empty.textContent = early
    ? 'No works from this period are currently offered. Switch off “Show Available Only” to see the titles on record.'
    : 'No works match this selection.';
  count.textContent =
    early && !availableOnly.checked && !shown
      ? `${titles} titles on record • reproductions to follow`
      : `Showing ${shown} of ${cards.length} works`;

  const gallery = carousels.find((c) => c.track.id === 'works-track');
  gallery.track.scrollLeft = 0;
  gallery.update();
}

pills.forEach((pill) =>
  pill.addEventListener('click', () => {
    series = pill.dataset.series;
    pills.forEach((other) => other.setAttribute('aria-pressed', String(other === pill)));
    applyFilters();
  }),
);
availableOnly.addEventListener('change', applyFilters);
if (availableOnly.checked) applyFilters(); // restored by the browser on reload

/* ---------- dialogs ---------- */

for (const dialog of $$('dialog')) {
  let pressedOnBackdrop = false;
  dialog.addEventListener('pointerdown', (event) => (pressedOnBackdrop = event.target === dialog));
  dialog.addEventListener('click', (event) => {
    if ((event.target === dialog && pressedOnBackdrop) || event.target.closest('[data-close]')) dialog.close();
    pressedOnBackdrop = false;
  });
}

// Remember what opened the first dialog so focus can return to it, even when a
// panel hands over to the inquiry drawer.
let opener = null;

function openDialog(dialog, trigger) {
  const open = $('dialog[open]');
  if (!open) opener = trigger;
  else open.close();
  dialog.showModal();
  dialog.scrollTop = 0;
}

$$('dialog').forEach((dialog) =>
  dialog.addEventListener('close', () => {
    if (!$('dialog[open]')) opener?.focus?.({ preventScroll: true });
  }),
);

/* ---------- inquiry drawer ---------- */

const drawer = $('#inquiry-drawer');
const form = $('#inquiry-form');
const done = $('#inquiry-done');
const workSummary = $('#inquiry-work');
let subject = '';
let workLine = '';

function openInquiry(trigger) {
  const card = trigger.dataset.inquire ? $(`[data-work="${trigger.dataset.inquire}"]`) : null;
  const request = trigger.dataset.message ?? '';

  form.reset();
  form.hidden = false;
  done.hidden = true;
  workSummary.hidden = !card;
  $('#inquiry-heading').textContent = card ? 'Acquisition inquiry' : 'General inquiry';

  if (card) {
    const { title, year, dims, thumb } = card.dataset;
    $('#inquiry-thumb').src = thumb;
    $('#inquiry-title').textContent = title;
    $('#inquiry-dims').textContent = `${year} • ${dims}`;
    subject = `Acquisition inquiry: ${title} (${year})`;
    workLine = `Work: ${title}, ${year}, ${dims}`;
  } else {
    subject = request ? 'Request for a publication' : 'Studio inquiry';
    workLine = '';
  }
  form.elements.message.value = request;
  openDialog(drawer, trigger);
  form.elements.name.focus();
}

function showDone(title, text, body) {
  form.hidden = true;
  done.hidden = false;
  $('#done-title').textContent = title;
  $('#done-text').textContent = text;
  $('#done-copy').hidden = !body;
  $('#done-body').value = body ?? '';
  $('#copy-inquiry').textContent = 'Copy text';
  done.focus();
}

form.addEventListener('input', (event) => {
  event.target.setCustomValidity?.('');
  event.target.removeAttribute('aria-invalid');
});

function validate() {
  let ok = true;
  for (const field of [form.elements.name, form.elements.message]) {
    const valid = Boolean(field.value.trim());
    field.setCustomValidity(valid ? '' : 'Please fill in this field.');
    field.setAttribute('aria-invalid', String(!valid));
    if (!valid) ok = false;
  }
  return ok && form.reportValidity();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!validate()) return;

  const data = {
    name: form.elements.name.value.trim(),
    collectorType: form.elements.collector.value,
    message: form.elements.message.value.trim(),
    subject,
    work: workLine,
  };
  const body = [workLine, `Name: ${data.name}`, `Collector type: ${data.collectorType}`, '', data.message]
    .filter((line, i) => i > 0 || line)
    .join('\n');
  const { email, endpoint } = form.dataset;

  if (endpoint) {
    const button = $('[type="submit"]', form);
    button.setAttribute('aria-busy', 'true');
    button.disabled = true;
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error(String(response.status));
      showDone('Inquiry sent', 'The studio will reply as soon as it can.');
    } catch {
      showDone('Not sent', `Something went wrong. Please copy the text below and email it to ${email}.`, body);
    } finally {
      button.removeAttribute('aria-busy');
      button.disabled = false;
    }
    return;
  }

  window.location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  showDone(
    'Your draft is ready',
    `Press send in your email app to complete the inquiry. If nothing opened, copy the text below and email it to ${email}.`,
    body,
  );
});

$('#copy-inquiry').addEventListener('click', async (event) => {
  const field = $('#done-body');
  try {
    await navigator.clipboard.writeText(field.value);
  } catch {
    field.select();
    if (!document.execCommand('copy')) return;
  }
  event.target.textContent = 'Copied';
});

/* ---------- reading panel ---------- */

const panel = $('#panel');

function openPanel(trigger, template) {
  $('#panel-body').replaceChildren(template.content.cloneNode(true));
  openDialog(panel, trigger);
}

/* ---------- zoom viewer ---------- */

const viewer = $('#viewer');
const stage = $('#viewer-stage');
const image = $('#viewer-image');
const zoomButton = $('#viewer-zoom');

function setZoom(on, point = { x: 0.5, y: 0.5 }) {
  stage.classList.toggle('is-zoomed', on);
  zoomButton.textContent = on ? 'Fit to screen' : 'Zoom in';
  zoomButton.setAttribute('aria-pressed', String(on));
  if (on) {
    stage.scrollLeft = point.x * image.offsetWidth - stage.clientWidth / 2;
    stage.scrollTop = point.y * image.offsetHeight - stage.clientHeight / 2;
  }
}

function openViewer(trigger) {
  image.src = trigger.dataset.view;
  image.alt = $('img', trigger)?.alt ?? '';
  $('#viewer-title').textContent = trigger.dataset.title;
  $('#viewer-meta').textContent = trigger.dataset.meta;
  openDialog(viewer, trigger);
  setZoom(false);
}

// Where on the picture was the click, allowing for object-fit: contain.
function pointOn(event) {
  const box = image.getBoundingClientRect();
  const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight) || 1;
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  return {
    x: (event.clientX - box.left - (box.width - width) / 2) / width,
    y: (event.clientY - box.top - (box.height - height) / 2) / height,
  };
}

zoomButton.addEventListener('click', () => setZoom(!stage.classList.contains('is-zoomed')));

let drag = null;
let dragged = false;
stage.addEventListener('pointerdown', (event) => {
  dragged = false;
  if (event.pointerType !== 'mouse' || !stage.classList.contains('is-zoomed')) return;
  drag = { x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop };
});
window.addEventListener('pointermove', (event) => {
  if (!drag) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (Math.hypot(dx, dy) > 4) dragged = true;
  stage.scrollLeft = drag.left - dx;
  stage.scrollTop = drag.top - dy;
});
window.addEventListener('pointerup', () => (drag = null));
image.addEventListener('click', (event) => {
  if (dragged) return;
  setZoom(!stage.classList.contains('is-zoomed'), pointOn(event));
});

const pan = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

viewer.addEventListener('keydown', (event) => {
  if (event.key === '+' || event.key === '=') setZoom(true);
  else if (event.key === '-') setZoom(false);
  else if (pan[event.key] && stage.classList.contains('is-zoomed')) {
    event.preventDefault();
    stage.scrollBy(pan[event.key][0] * 80, pan[event.key][1] * 80);
  }
});

/* ---------- hero loupe ---------- */

for (const frame of $$('.zoomable')) {
  frame.addEventListener('pointermove', (event) => {
    const box = frame.getBoundingClientRect();
    frame.style.setProperty('--zx', `${((event.clientX - box.left) / box.width) * 100}%`);
    frame.style.setProperty('--zy', `${((event.clientY - box.top) / box.height) * 100}%`);
  });
}

/* ---------- triggers ---------- */

document.addEventListener('click', (event) => {
  const trigger = event.target.closest('[data-inquire], [data-panel], [data-view]');
  if (!trigger || event.metaKey || event.ctrlKey || event.shiftKey) return;

  if (trigger.hasAttribute('data-inquire')) {
    event.preventDefault();
    openInquiry(trigger);
  } else if (trigger.hasAttribute('data-panel')) {
    const template = document.getElementById(`tpl-${trigger.dataset.panel}`);
    if (!template) return;
    event.preventDefault();
    openPanel(trigger, template);
  } else {
    openViewer(trigger);
  }
});
