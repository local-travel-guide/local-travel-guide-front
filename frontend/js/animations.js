function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function revealOnScroll() {
  const items = document.querySelectorAll('.reveal-on-scroll');
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    items.forEach(function (item) {
      item.classList.add('is-revealed');
    });
    return;
  }

  const observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-revealed');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });

  items.forEach(function (item) {
    observer.observe(item);
  });
}

function createScrollProgress() {
  const bar = el('div', {
    class: 'scroll-progress',
    attrs: { 'aria-hidden': 'true' }
  });
  document.body.append(bar);

  window.addEventListener('scroll', function () {
    const height = document.documentElement.scrollHeight - window.innerHeight;
    const percent = height > 0 ? (window.scrollY / height) * 100 : 0;
    bar.style.transform = 'scaleX(' + (percent / 100) + ')';
  }, { passive: true });
}

function createBackToTop() {
  const button = el('button', {
    class: 'back-to-top',
    text: '↑',
    attrs: { type: 'button', 'aria-label': t('common.backToTop') }
  });
  document.body.append(button);

  window.addEventListener('scroll', function () {
    button.classList.toggle('is-visible', window.scrollY > 500);
  }, { passive: true });
  button.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  });
}

function setupHeaderScroll() {
  const header = document.querySelector('.site-header');
  window.addEventListener('scroll', function () {
    if (header) {
      header.classList.toggle('is-scrolled', window.scrollY > 30);
    }
  }, { passive: true });
}

function initAnimations() {
  createScrollProgress();
  createBackToTop();
  setupHeaderScroll();
  revealOnScroll();
}
