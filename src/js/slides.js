// the arrows on the mountain photos. without javascript you can still swipe or scroll through them.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

for (const slides of document.querySelectorAll('.slides')) {
  const track = slides.querySelector('.track'), count = slides.querySelector('.count'), total = track.children.length;
  let at = 0, asked = false, still = 0;   // asked means an arrow is moving it, not a finger

  const label = () => { count.textContent = `${at + 1}/${total}`; };
  const move = behavior => track.scrollTo({ left: at * track.clientWidth, behavior });
  const wait = () => { clearTimeout(still); still = setTimeout(settle, 150); };

  // once it stops moving. a click while it's still snapping into place can get dropped by the browser, so check.
  function settle() {
    const here = Math.round(track.scrollLeft / track.clientWidth);
    if (asked && here !== at) move('instant');
    else at = here;
    asked = false;
    label();
  }
  for (const b of slides.querySelectorAll('[data-by]')) b.addEventListener('click', () => {
    at = (at + +b.dataset.by + total) % total; asked = true;
    move(calm.matches ? 'instant' : 'smooth'); label(); wait();
  });
  track.addEventListener('scroll', wait, { passive: true });
  for (const by of ['pointerdown', 'wheel', 'keydown']) track.addEventListener(by, () => { asked = false; }, { passive: true });

  slides.querySelector('.arrows').hidden = slides.querySelector('.bar').hidden = false;
  label();
}
