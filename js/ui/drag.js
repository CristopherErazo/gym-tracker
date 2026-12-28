// Drag the ⠿ handle of a `.card.ex` to reorder the cards. The others slide out of the way; dropping calls onMove(from, to).
export function startDrag(ev, handle, root, onMove) {
  ev.preventDefault();
  const card = handle.closest('.card.ex');
  const cards = [...root.querySelectorAll('.card.ex')];
  const from = cards.indexOf(card);
  if (from < 0) return;
  const startY = ev.pageY ?? ev.clientY + scrollY;
  const centers = cards.map((c) => { const r = c.getBoundingClientRect(); return r.top + scrollY + r.height / 2; });
  const shift = card.getBoundingClientRect().height + parseFloat(getComputedStyle(card).marginBottom || '0');
  let to = from;
  let lastY = startY;
  let scroller = null;
  card.classList.add('dragging');
  handle.setPointerCapture?.(ev.pointerId);
  if (navigator.vibrate) navigator.vibrate(15);

  const update = (pageY) => {
    lastY = pageY;
    const dy = pageY - startY;
    card.style.transform = `translateY(${dy}px)`;
    const c = centers[from] + dy;
    to = from;
    while (to < cards.length - 1 && c > centers[to + 1]) to++;
    while (to > 0 && c < centers[to - 1]) to--;
    cards.forEach((x, k) => {
      if (x === card) return;
      const off = from < to && k > from && k <= to ? -shift : from > to && k >= to && k < from ? shift : 0;
      x.style.transform = off ? `translateY(${off}px)` : '';
    });
  };
  // Scroll the page when dragging near the top or bottom edge.
  const autoScroll = (clientY) => {
    clearInterval(scroller);
    const edge = clientY < 90 ? -1 : clientY > innerHeight - 150 ? 1 : 0;
    if (edge) scroller = setInterval(() => { scrollBy(0, edge * 12); update(lastY + edge * 12); }, 16);
  };
  handle.onpointermove = (e) => { update(e.pageY ?? e.clientY + scrollY); autoScroll(e.clientY); };
  const end = () => {
    clearInterval(scroller);
    handle.onpointermove = handle.onpointerup = handle.onpointercancel = null;
    card.classList.remove('dragging');
    cards.forEach((x) => { x.style.transform = ''; });
    if (to !== from) onMove(from, to);
  };
  handle.onpointerup = end;
  handle.onpointercancel = end;
}

export function moved(list, from, to) {
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}
