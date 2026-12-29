// Runs before the first paint: the choice of paper, and the class that turns the page into a deck.
(() => {
  const root = document.documentElement;
  root.classList.add('js');
  try {
    const paper = localStorage.getItem('table-paper');
    if (paper === 'light' || paper === 'dark') root.dataset.paper = paper;
  } catch { /* Follow the system. */ }
  // If the deck script does not arrive, the page goes back to the plain version with all slides.
  setTimeout(() => { if (!root.hasAttribute('data-deck')) root.classList.remove('js'); }, 8000);
})();
