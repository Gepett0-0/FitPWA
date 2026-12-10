// Küçük arayüz yardımcıları: kaçış, toast, alt sayfa (sheet), onay penceresi.

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

let toastTimer;
export function toast(msg, tone = '') {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.className = `toast show ${tone}`;
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// Alttan açılan sayfa. render(body, close) içeriği doldurur.
export function openSheet({ title, render, onClose }) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-backdrop"></div>
    <div class="sheet" role="dialog" aria-modal="true">
      <div class="sheet-grip"></div>
      <div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn sheet-x" aria-label="Kapat">✕</button></div>
      <div class="sheet-body"></div>
    </div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  requestAnimationFrame(() => wrap.classList.add('open'));
  const close = () => {
    wrap.classList.remove('open');
    document.body.classList.remove('no-scroll');
    setTimeout(() => wrap.remove(), 250);
    onClose?.();
  };
  $('.sheet-backdrop', wrap).onclick = close;
  $('.sheet-x', wrap).onclick = close;
  render($('.sheet-body', wrap), close);
  return close;
}

export function confirmDialog({ title, text, ok = 'Tamam', cancel = 'Vazgeç', tone = '' }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'dialog-wrap';
    wrap.innerHTML = `<div class="dialog" role="alertdialog" aria-modal="true">
      <h3>${esc(title)}</h3><p>${text}</p>
      <div class="dialog-actions">
        ${cancel ? `<button class="btn ghost" data-v="0">${esc(cancel)}</button>` : ''}
        <button class="btn ${tone || 'primary'}" data-v="1">${esc(ok)}</button>
      </div></div>`;
    document.body.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('open'));
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-v]');
      if (!b) return;
      wrap.remove();
      resolve(b.dataset.v === '1');
    });
  });
}

export function numVal(input) {
  const v = parseFloat(String(input.value).replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}

export function haptic() {
  if (navigator.vibrate) navigator.vibrate(10);
}
