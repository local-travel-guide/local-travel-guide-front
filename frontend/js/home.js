const categories = ['all', 'temple', 'beach', 'mountain', 'waterfall', 'culture', 'nature', 'other'];

let activeCategory = 'all';
let favoritesOnly = false;
let loadController = null;
let destinationsCache = [];
let provincesCache = [];
let statsLoaded = false;
let destinationLoadError = null;
let popularDestinations = [];
let latestDestinations = [];
let latestDestinationsError = null;
let statsCache = null;
let allProvincesPromise = null;
let allDestinationsPromise = null;

function fetchAllProvinces() {
  if (!allProvincesPromise) {
    allProvincesPromise = getProvinces().catch(function (error) {
      allProvincesPromise = null;
      throw error;
    });
  }
  return allProvincesPromise;
}

function fetchAllDestinations() {
  if (!allDestinationsPromise) {
    allDestinationsPromise = getDestinationsWithPhotos(new URLSearchParams(), null)
      .then(function (result) {
        return result.data;
      })
      .catch(function (error) {
        allDestinationsPromise = null;
        throw error;
      });
  }
  return allDestinationsPromise;
}

async function loadProvinces() {
  const select = document.getElementById('province-select');
  try {
    provincesCache = await fetchAllProvinces();
    renderProvinceOptions();
  } catch (error) {
    showToast(translateError(error), 'error');
  }
}

function renderProvinceOptions() {
  const select = document.getElementById('province-select');
  if (!select) return;
  const selectedProvince = select.value ||
    new URLSearchParams(window.location.search).get('province') ||
    '';
  const allOption = el('option', {
    text: t('home.search.allProvinces'),
    attrs: { value: '', 'data-i18n': 'home.search.allProvinces' }
  });
  select.replaceChildren(allOption);
  provincesCache.forEach(function (province) {
    select.append(el('option', {
      text: pick(province, 'name'),
      attrs: { value: String(province.id) }
    }));
  });
  select.value = selectedProvince;
}

function readFiltersFromUrl() {
  const params = new URLSearchParams(window.location.search);
  document.getElementById('search-input').value = params.get('search') || '';
  document.getElementById('province-select').value = params.get('province') || '';
  activeCategory = params.get('category') || 'all';
  document.getElementById('sort-select').value = params.get('sort') || 'rating';
  favoritesOnly = params.get('favorites') === '1';
  document.getElementById('favorites-toggle').setAttribute(
    'aria-pressed',
    favoritesOnly ? 'true' : 'false'
  );
}

function syncFiltersToUrl() {
  const params = new URLSearchParams();
  const search = document.getElementById('search-input').value.trim();
  const province = document.getElementById('province-select').value;
  const sort = document.getElementById('sort-select').value;

  if (search) params.set('search', search);
  if (province) params.set('province', province);
  if (activeCategory !== 'all') params.set('category', activeCategory);
  if (sort) params.set('sort', sort);
  if (favoritesOnly) params.set('favorites', '1');

  const query = params.toString();
  const hash = window.location.hash;
  history.replaceState(null, '', (query ? 'index.html?' + query : 'index.html') + hash);
}

function renderSkeletons() {
  const grid = document.getElementById('destination-grid');
  grid.replaceChildren();
  grid.setAttribute('aria-busy', 'true');
  for (let index = 0; index < 6; index += 1) {
    const skeleton = el('div', { class: 'skeleton-card', attrs: { 'aria-hidden': 'true' } });
    skeleton.append(
      el('div', { class: 'skeleton-block' }),
      el('div', { class: 'skeleton-line' }),
      el('div', { class: 'skeleton-line short' })
    );
    grid.append(skeleton);
  }
  document.getElementById('results-count').textContent = t('home.results.loading');
}

async function loadDestinations() {
  syncFiltersToUrl();
  renderSkeletons();
  destinationLoadError = null;

  if (loadController) {
    loadController.abort();
  }
  loadController = new AbortController();

  const params = new URLSearchParams();
  const search = document.getElementById('search-input').value.trim();
  const province = document.getElementById('province-select').value;
  const sort = document.getElementById('sort-select').value;

  if (search) params.set('search', search);
  if (province) params.set('province', province);
  if (activeCategory !== 'all') params.set('category', activeCategory);
  if (sort) params.set('sort', sort);

  try {
    const result = await getDestinationsWithPhotos(params, loadController.signal);
    destinationsCache = result.data;
    destinationLoadError = null;
    renderCards();
  } catch (error) {
    if (error.name === 'AbortError') return;
    destinationLoadError = error;
    renderError(translateError(error));
  }
}

function applyFilters() {
  loadDestinations();
}

function setupCategoryChips() {
  const container = document.querySelector('.category-chips');
  container.replaceChildren();
  categories.forEach(function (category) {
    const chip = el('button', {
      class: 'category-chip' + (category === activeCategory ? ' is-active' : ''),
      text: t('category.' + category),
      attrs: {
        type: 'button',
        'data-category': category,
        'aria-pressed': category === activeCategory ? 'true' : 'false'
      }
    });
    chip.addEventListener('click', function () {
      activeCategory = category;
      container.querySelectorAll('.category-chip').forEach(function (item) {
        item.classList.remove('is-active');
        item.setAttribute('aria-pressed', 'false');
      });
      chip.classList.add('is-active');
      chip.setAttribute('aria-pressed', 'true');
      applyFilters();
    });
    container.append(chip);
  });
}

function setupDestinationPhotoGuard(image) {
  image.addEventListener('error', function () {
    const card = image.closest('.destination-card, .map-feature-card');
    if (card) card.remove();
  });
  image.addEventListener('load', function () {
    image.classList.add('is-loaded');
  });
}

async function toggleFavorite(id, button) {
  const changed = await toggleFavoriteForButton(id, button);
  if (changed && favoritesOnly) {
    applyFilters();
  }
}

function renderCards() {
  const grid = document.getElementById('destination-grid');
  grid.replaceChildren();
  grid.setAttribute('aria-busy', 'false');
  if (destinationLoadError) {
    renderError(translateError(destinationLoadError));
    return;
  }

  let visible = destinationsCache;
  if (favoritesOnly) {
    visible = visible.filter(function (destination) {
      return isFavorite(destination.id);
    });
  }

  document.getElementById('results-count').textContent = visible.length === 1
    ? t('home.results.countOne')
    : t('home.results.count', { n: formatNumber(visible.length) });

  if (visible.length === 0) {
    renderEmpty();
    return;
  }

  visible.forEach(function (destination, index) {
    grid.append(createDestinationCard(destination, index));
  });

  revealOnScroll();
}

function createDestinationCard(destination, index) {
  const card = el('article', {
    class: 'destination-card reveal-on-scroll'
  });
  card.style.transitionDelay = Math.min(index * 70, 420) + 'ms';

  const media = el('div', { class: 'card-media' });
  const image = el('img', {
    attrs: {
      src: resolveImage(destination.image_url, destination.category),
      alt: pick(destination, 'name'),
      loading: 'lazy',
      decoding: 'async'
    }
  });
  setupDestinationPhotoGuard(image);

  const badge = el('span', {
    class: 'category-badge',
    text: t('category.' + destination.category)
  });
  const favoriteButton = el('button', {
    class: 'favorite-button',
    text: isFavorite(destination.id) ? '♥' : '♡',
    attrs: {
      type: 'button',
      'aria-label': t('home.results.toggleFavorite', { name: pick(destination, 'name') }),
      'aria-pressed': isFavorite(destination.id) ? 'true' : 'false'
    }
  });
  favoriteButton.addEventListener('click', function (event) {
    event.preventDefault();
    event.stopPropagation();
    toggleFavorite(destination.id, favoriteButton);
  });

  const destinationUrl = 'destination.html?id=' + encodeURIComponent(destination.id);
  const mediaLink = el('a', {
    class: 'card-link',
    attrs: { href: destinationUrl }
  });
  mediaLink.append(image, badge);
  media.append(mediaLink, favoriteButton);

  const body = el('div', { class: 'card-body' });
  body.append(
    el('h3', { text: pick(destination, 'name') }),
    el('p', { class: 'province-name', text: pick(destination, 'province_name') }),
    el('div', { class: 'rating-row' })
  );

  const ratingRow = body.querySelector('.rating-row');
  const ratingText = destination.average_rating === null
    ? t('home.results.noReviews')
    : formatNumber(destination.average_rating, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    });
  ratingRow.append(
    el('span', {
      class: 'stars',
      text: destination.average_rating === null ? '' : renderStars(destination.average_rating)
    }),
    el('span', {
      class: 'review-copy',
      text: destination.average_rating === null
        ? t('home.results.noReviews')
        : ratingText + ' · ' + (destination.review_count === 1
          ? t('home.results.reviewCountOne')
          : t('home.results.reviewCount', { n: formatNumber(destination.review_count) }))
    })
  );
  body.append(el('span', {
    class: 'card-cta',
    text: t('home.results.viewDetails')
  }));

  const detailsLink = el('a', {
    class: 'card-link',
    attrs: { href: destinationUrl }
  });
  detailsLink.append(body);
  card.append(media, detailsLink);
  return card;
}

function renderLatestDestinations() {
  const grid = document.getElementById('latest-destination-grid');
  if (!grid) return;
  grid.replaceChildren();
  grid.setAttribute('aria-busy', 'false');

  if (latestDestinationsError) {
    const panel = el('div', { class: 'state-panel' });
    panel.append(
      el('h3', { text: t('home.latest.errorTitle') }),
      el('p', { text: translateError(latestDestinationsError) })
    );
    const retry = el('button', {
      class: 'button',
      text: t('common.retry'),
      attrs: { type: 'button' }
    });
    retry.addEventListener('click', loadLatestDestinations);
    panel.append(retry);
    grid.append(panel);
    return;
  }

  if (latestDestinations.length === 0) {
    grid.append(el('p', { class: 'state-panel', text: t('home.latest.empty') }));
    return;
  }

  latestDestinations.forEach(function (destination, index) {
    grid.append(createDestinationCard(destination, index));
  });
  revealOnScroll();
}

function renderPopularDestinations() {
  const grid = document.getElementById('popular-destination-grid');
  if (!grid) return;
  grid.replaceChildren();
  grid.setAttribute('aria-busy', 'false');

  if (latestDestinationsError) {
    const panel = el('div', { class: 'state-panel' });
    panel.append(
      el('h3', { text: t('home.popular.errorTitle') }),
      el('p', { text: translateError(latestDestinationsError) })
    );
    const retry = el('button', {
      class: 'button',
      text: t('common.retry'),
      attrs: { type: 'button' }
    });
    retry.addEventListener('click', loadLatestDestinations);
    panel.append(retry);
    grid.append(panel);
    return;
  }

  if (popularDestinations.length === 0) {
    grid.append(el('p', { class: 'state-panel', text: t('home.popular.empty') }));
    return;
  }

  popularDestinations.forEach(function (destination, index) {
    grid.append(createDestinationCard(destination, index));
  });
  revealOnScroll();
}

function renderHighlightSkeletons(gridId) {
  const grid = document.getElementById(gridId);
  if (!grid) return;
  grid.replaceChildren();
  grid.setAttribute('aria-busy', 'true');
  for (let index = 0; index < 3; index += 1) {
    const skeleton = el('div', {
      class: 'skeleton-card',
      attrs: { 'aria-hidden': 'true' }
    });
    skeleton.append(
      el('div', { class: 'skeleton-block' }),
      el('div', { class: 'skeleton-line' }),
      el('div', { class: 'skeleton-line short' })
    );
    grid.append(skeleton);
  }
}

async function loadLatestDestinations() {
  latestDestinationsError = null;
  renderHighlightSkeletons('popular-destination-grid');
  renderHighlightSkeletons('latest-destination-grid');
  try {
    const allDestinations = await fetchAllDestinations();
    latestDestinations = allDestinations.slice()
      .sort(function (first, second) {
        return Number(second.id) - Number(first.id);
      })
      .slice(0, 6);
    popularDestinations = allDestinations.filter(function (destination) {
      return destination.average_rating !== null;
    }).sort(function (first, second) {
      const ratingDifference = Number(second.average_rating || 0) -
        Number(first.average_rating || 0);
      if (ratingDifference !== 0) return ratingDifference;
      const reviewDifference = Number(second.review_count || 0) -
        Number(first.review_count || 0);
      return reviewDifference || Number(second.id) - Number(first.id);
    })
      .slice(0, 6);
  } catch (error) {
    latestDestinationsError = error;
  }
  renderPopularDestinations();
  renderLatestDestinations();
}

function renderEmpty() {
  const grid = document.getElementById('destination-grid');
  const panel = el('div', { class: 'state-panel' });
  panel.append(
    el('h3', { text: t('home.results.emptyTitle') }),
    el('p', { text: t('home.results.emptyText') })
  );
  const button = el('button', {
    class: 'button',
    text: t('home.results.clear'),
    attrs: { type: 'button' }
  });
  button.addEventListener('click', function () {
    document.getElementById('search-input').value = '';
    document.getElementById('province-select').value = '';
    document.getElementById('sort-select').value = 'rating';
    activeCategory = 'all';
    favoritesOnly = false;
    document.getElementById('favorites-toggle').setAttribute('aria-pressed', 'false');
    setupCategoryChipsActive('all');
    applyFilters();
  });
  panel.append(button);
  grid.append(panel);
  document.getElementById('results-count').textContent = t('home.results.count', { n: '0' });
}

function setupCategoryChipsActive(category) {
  document.querySelectorAll('.category-chip').forEach(function (chip) {
    const active = chip.getAttribute('data-category') === category;
    chip.classList.toggle('is-active', active);
    chip.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function renderError(message) {
  const grid = document.getElementById('destination-grid');
  grid.replaceChildren();
  grid.setAttribute('aria-busy', 'false');
  document.getElementById('results-count').textContent = t('home.results.errorText');

  const panel = el('div', { class: 'state-panel' });
  panel.append(
    el('h3', { text: t('home.results.errorTitle') }),
    el('p', { text: message || t('error.generic') })
  );
  const button = el('button', {
    class: 'button',
    text: t('common.retry'),
    attrs: { type: 'button' }
  });
  button.addEventListener('click', applyFilters);
  panel.append(button);
  grid.append(panel);
}

function animateNumber(element, target) {
  if (prefersReducedMotion()) {
    element.textContent = formatNumber(target);
    return;
  }

  const duration = 700;
  const start = performance.now();
  function tick(now) {
    const progress = Math.min((now - start) / duration, 1);
    element.textContent = formatNumber(Math.round(target * progress));
    if (progress < 1) window.requestAnimationFrame(tick);
  }
  window.requestAnimationFrame(tick);
}

function renderStats() {
  if (!statsCache) return;
  Object.keys(statsCache).forEach(function (key) {
    const element = document.querySelector('[data-stat="' + key + '"]');
    if (element) animateNumber(element, statsCache[key]);
  });
}

async function updateStats() {
  if (statsLoaded) {
    renderStats();
    return;
  }
  statsLoaded = true;
  let provinces = 0;
  let reviews = 0;
  let destinationCount = 0;

  try {
    const allDestinations = await fetchAllDestinations();
    destinationCount = allDestinations.length;
    allDestinations.forEach(function (destination) {
      reviews += Number(destination.review_count || 0);
    });
    provinces = (await fetchAllProvinces()).length;
  } catch (error) {
    statsLoaded = false;
    showToast(translateError(error), 'error');
    return;
  }

  statsCache = {
    destinations: destinationCount,
    provinces: provinces,
    reviews: reviews
  };
  renderStats();
}

function setupWordReveal() {
  const heading = document.querySelector('.word-reveal');
  if (!heading) return;
  const words = heading.textContent.trim().split(/\s+/);
  heading.replaceChildren();
  words.forEach(function (word, index) {
    if (index > 0) {
      heading.append(document.createTextNode(' '));
    }
    const wordElement = el('span', {
      class: 'word-reveal-word',
      text: word,
      attrs: { 'aria-hidden': 'true' }
    });
    wordElement.style.animationDelay = index * 90 + 'ms';
    heading.append(wordElement);
  });
  heading.setAttribute('aria-label', words.join(' '));
}

function setupHeroSlideshow() {
  const hero = document.querySelector('.hero');
  const slides = Array.from(hero.querySelectorAll('.hero-slide'));
  const dots = document.querySelector('.hero-dots');
  const caption = document.querySelector('.hero-caption');
  const captionTitle = document.querySelector('.hero-caption-title');
  const captionPlace = document.querySelector('.hero-caption-place');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let activeIndex = 0;
  let timer = null;
  let paused = prefersReducedMotion();
  let captionAnnouncementTimer = null;

  function updateMotionState() {
    paused = prefersReducedMotion();
    caption.setAttribute('aria-live', paused ? 'polite' : 'off');
  }

  function showSlide(nextIndex, announce) {
    activeIndex = (nextIndex + slides.length) % slides.length;
    if (captionAnnouncementTimer) {
      window.clearTimeout(captionAnnouncementTimer);
      captionAnnouncementTimer = null;
    }
    caption.setAttribute('aria-live', announce || paused ? 'polite' : 'off');
    slides.forEach(function (slide, index) {
      const active = index === activeIndex;
      slide.classList.toggle('is-active', active);
      slide.setAttribute('aria-hidden', active ? 'false' : 'true');
    });
    dots.querySelectorAll('.hero-dot').forEach(function (dot, index) {
      dot.classList.toggle('is-active', index === activeIndex);
      if (index === activeIndex) {
        dot.setAttribute('aria-current', 'true');
      } else {
        dot.removeAttribute('aria-current');
      }
    });

    function updateCaption() {
      captionTitle.textContent = t(slides[activeIndex].dataset.titleKey);
      captionPlace.textContent = t(slides[activeIndex].dataset.placeKey);
      caption.classList.remove('is-changing');
    }

    if (prefersReducedMotion()) {
      updateCaption();
    } else {
      caption.classList.add('is-changing');
      window.setTimeout(updateCaption, 180);
    }
    if (announce && !paused) {
      captionAnnouncementTimer = window.setTimeout(function () {
        caption.setAttribute('aria-live', 'off');
      }, 1400);
    }
  }

  function stopTimer() {
    window.clearInterval(timer);
    timer = null;
  }

  function startTimer() {
    stopTimer();
    if (!paused && !prefersReducedMotion()) {
      timer = window.setInterval(function () {
        showSlide(activeIndex + 1);
      }, 6500);
    }
  }

  slides.forEach(function (slide, index) {
    const image = slide.querySelector('img');
    image.addEventListener('error', function () {
      const fallback = resolveImage(null);
      if (image.getAttribute('src') !== fallback) {
        image.src = fallback;
      }
    });

    const dot = el('button', {
      class: 'hero-dot' + (index === 0 ? ' is-active' : ''),
      attrs: {
        type: 'button',
        'aria-label': t('home.slideshow.showScene', { n: formatNumber(index + 1) }),
        'aria-current': index === 0 ? 'true' : 'false'
      }
    });
    dot.addEventListener('click', function () {
      showSlide(index, true);
      startTimer();
    });
    dots.append(dot);
  });

  document.querySelectorAll('.hero-arrow').forEach(function (button) {
    button.addEventListener('click', function () {
      showSlide(activeIndex + Number(button.dataset.direction), true);
      startTimer();
    });
  });

  hero.addEventListener('mouseenter', stopTimer);
  hero.addEventListener('mouseleave', startTimer);
  hero.addEventListener('focusin', stopTimer);
  hero.addEventListener('focusout', function (event) {
    if (!hero.contains(event.relatedTarget)) startTimer();
  });

  function handleMotionPreferenceChange() {
    updateMotionState();
    if (paused) stopTimer();
    if (!paused) startTimer();
  }
  if (typeof reducedMotionQuery.addEventListener === 'function') {
    reducedMotionQuery.addEventListener('change', handleMotionPreferenceChange);
  } else {
    reducedMotionQuery.addListener(handleMotionPreferenceChange);
  }

  updateMotionState();
  showSlide(0);
  startTimer();
  document.addEventListener('languagechange', function () {
    dots.querySelectorAll('.hero-dot').forEach(function (dot, index) {
      dot.setAttribute('aria-label', t('home.slideshow.showScene', {
        n: formatNumber(index + 1)
      }));
    });
    showSlide(activeIndex, true);
  });
}

function setupMobileMenu() {
  const button = document.querySelector('.menu-button');
  const menu = document.querySelector('.nav-menu');
  if (!button || !menu) return;
  button.addEventListener('click', function () {
    const open = menu.classList.toggle('is-open');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    button.setAttribute('aria-label', t(open ? 'nav.close' : 'nav.open'));
  });
}

document.addEventListener('DOMContentLoaded', function () {
  setupWordReveal();
  setupMobileMenu();
  readFiltersFromUrl();
  setupCategoryChips();
  updateFavoriteCount();
  initAnimations();

  const searchForm = document.getElementById('hero-search');
  searchForm.addEventListener('submit', function (event) {
    event.preventDefault();
    applyFilters();
  });

  document.getElementById('province-select').addEventListener('change', applyFilters);
  document.getElementById('sort-select').addEventListener('change', applyFilters);
  document.getElementById('favorites-toggle').addEventListener('click', function (event) {
    if (!getAuthToken()) {
      showToast(t('favorites.signInRequired'), 'error');
      return;
    }
    favoritesOnly = event.currentTarget.getAttribute('aria-pressed') !== 'true';
    event.currentTarget.setAttribute('aria-pressed', favoritesOnly ? 'true' : 'false');
    applyFilters();
  });

  const debouncedSearch = debounce(applyFilters, 350);
  document.getElementById('search-input').addEventListener('input', debouncedSearch);
  document.getElementById('search-input').addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      applyFilters();
    }
  });

  loadProvinces();
  initializeProvinceMap();
  loadDestinations();
  loadLatestDestinations();
  setupHeroSlideshow();
  updateStats();
  document.addEventListener('languagechange', function () {
    setupWordReveal();
    renderProvinceOptions();
    setupCategoryChips();
    setupCategoryChipsActive(activeCategory);
    renderCards();
    renderPopularDestinations();
    renderLatestDestinations();
    updateStats();
    const menuButton = document.querySelector('.menu-button');
    if (menuButton) {
      menuButton.setAttribute('aria-label', menuButton.getAttribute('aria-expanded') === 'true'
        ? t('nav.close')
        : t('nav.open'));
    }
  });
  document.addEventListener('favoritechange', function () {
    renderCards();
    renderPopularDestinations();
    renderLatestDestinations();
  });
});
