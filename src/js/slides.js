// the arrows on the mountain photos. without javascript you can still swipe or scroll through them.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

for (const slides of document.querySelectorAll('.slides')) {
  const track = slides.querySelector('.track'), count = slides.querySelector('.count');
  const total = track.children.length, here = () => Math.round(track.scrollLeft / track.clientWidth);
  let at = 0, still = 0;   // at is where it's heading, so fast clicks don't get lost

  const label = () => { count.textContent = `${at + 1}/${total}`; };
  function go(by) {
    at = (at + by + total) % total;
    track.scrollTo({ left: at * track.clientWidth, behavior: calm.matches ? 'instant' : 'smooth' });
    label();
  }
  track.addEventListener('scroll', () => {
    clearTimeout(still);
    still = setTimeout(() => { at = here(); label(); }, 120);
  }, { passive: true });

  for (const b of slides.querySelectorAll('button')) b.addEventListener('click', () => go(+b.dataset.by));
  slides.querySelector('.arrows').hidden = false;
  label();
}
