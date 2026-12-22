// Photos en noir & blanc qui passent en couleurs quand elles arrivent au milieu de l'écran
// (le même effet que le survol à la souris, mais au défilement : utile surtout sur téléphone).
// Usage : un élément avec l'attribut `data-color-on-view` reçoit la classe `is-lit` tant qu'il est bien visible.
const els = document.querySelectorAll<HTMLElement>('[data-color-on-view]');
if (els.length && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver(
    (entries) => { for (const e of entries) e.target.classList.toggle('is-lit', e.isIntersecting); },
    // Bande centrale de l'écran : la photo se colore en approchant du milieu, et redevient grise en sortant
    { rootMargin: '-25% 0px -25% 0px', threshold: 0 },
  );
  els.forEach((el) => io.observe(el));
}
