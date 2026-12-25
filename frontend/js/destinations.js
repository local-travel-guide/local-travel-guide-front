const DIRECTORY_CATEGORIES = [
  'all', 'temple', 'beach', 'mountain', 'waterfall', 'culture', 'nature', 'other'
];
const DIRECTORY_PAGE_SIZE = 24;

let directoryCategory = 'all';
let directoryPage = 0;
let directoryTotal = 0;
let directoryDestinations = [];
let directoryLoading = false;
let directoryError = null;
let directoryController = null;
let directorySearchTimer = null;
let directoryRequestId = 0;
let directoryProvinces = [];

function setupDirectoryMenu() {
  const button = document.querySelector('.menu-button');
  const menu = document.querySelector('.nav-menu');
  if (!button || !menu) return;
  button.addEventListener('click', function () {
    const open = menu.classList.toggle('is-open');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    button.setAttribute('aria-label', t(open ? 'nav.close' : 'nav.open'));
  });
}

function renderDirectoryCategories() {
  const container = document.getElementById('directory-categories');
  container.replaceChildren();
  DIRECTORY_CATEGORIES.forEach(function (category) {
    const active = directoryCategory === category;
    const chip = el('button', {
      class: 'category-chip' + (active ? ' is-active' : ''),
      text: t('category.' + category),
      attrs: {
        type: 'button',
        'aria-pressed': active ? 'true' : 'false'
      }
    });
    chip.addEventListener('click', function () {
      directoryCategory = category;
      renderDirectoryCategories();
      loadDirectoryDestinations(false);
    });
    container.append(chip);
  });
}

async function loadDirectoryProvinces() {
  const select = document.getElementById('directory-province');
  const selected = new URLSearchParams(location.search).get('province') || '';
  try {
    directoryProvinces = await getProvinces();
    directoryProvinces.forEach(function (province) {
      select.append(el('option', {
        text: pick(province, 'name'),
        attrs: { value: String(province.id) }
      }));
    });
    select.value = selected;
  } catch (error) {
    showToast(translateError(error), 'error');
  }
}

function createDirectoryDestinationCard(destination, index) {
  const card = el('article', { class: 'destination-card reveal-on-scroll' });
  card.style.transitionDelay = Math.min(index * 45, 360) + 'ms';
  const media = el('div', { class: 'card-media' });
  const image = el('img', {
    attrs: {
      src: resolveImage(destination.image_url, destination.category),
      alt: pick(destination, 'name'),
      loading: 'lazy',
      decoding: 'async'
    }
  });
  image.addEventListener('error', function () {
    card.remove();
  });
  image.addEventListener('load', function () {
    image.classList.add('is-loaded');
  });
  const mediaLink = el('a', {
    class: 'card-link',
    attrs: { href: 'destination.html?id=' + encodeURIComponent(destination.id) }
  });
  mediaLink.append(image, el('span', {
    class: 'category-badge',
    text: t('category.' + destination.category)
  }));
  const favorite = isFavorite(destination.id);
  const favoriteButton = el('button', {
    class: 'favorite-button',
    text: favorite ? '♥' : '♡',
    attrs: {
      type: 'button',
      'aria-label': t('home.results.toggleFavorite', { name: pick(destination, 'name') }),
      'aria-pressed': favorite ? 'true' : 'false'
    }
  });
  favoriteButton.addEventListener('click', function () {
    const updated = toggleFavoriteId(destination.id);
    const active = updated.some(function (id) {
      return Number(id) === Number(destination.id);
    });
    favoriteButton.textContent = active ? '♥' : '♡';
    favoriteButton.setAttribute('aria-pressed', active ? 'true' : 'false');
    updateFavoriteCount();
    showToast(t(active ? 'home.results.addedFavorite' : 'home.results.removedFavorite'));
    renderDirectoryDestinations();
  });
  media.append(mediaLink, favoriteButton);

  const body = el('div', { class: 'card-body' });
  body.append(
    el('h3', { text: pick(destination, 'name') }),
    el('p', { class: 'province-name', text: pick(destination, 'province_name') })
  );
  const ratingText = destination.average_rating === null
    ? t('home.results.noReviews')
    : formatNumber(destination.average_rating, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }) + ' · ' + (destination.review_count === 1
      ? t('home.results.reviewCountOne')
      : t('home.results.reviewCount', { n: formatNumber(destination.review_count) }));
  body.append(
    el('div', { class: 'rating-row' },
      el('span', {
        class: 'stars',
        text: destination.average_rating === null ? '' : renderStars(destination.average_rating)
      }),
      el('span', { class: 'review-copy', text: ratingText })
    ),
    el('span', { class: 'card-cta', text: t('home.results.viewDetails') })
  );
  const detailsLink = el('a', {
    class: 'card-link',
    attrs: { href: 'destination.html?id=' + encodeURIComponent(destination.id) }
  });
  detailsLink.append(body);
  card.append(media, detailsLink);
  return card;
}

function renderDirectoryDestinations() {
  const grid = document.getElementById('directory-grid');
  const loadMore = document.getElementById('directory-load-more');
  grid.replaceChildren();
  grid.setAttribute('aria-busy', directoryLoading ? 'true' : 'false');
  loadMore.hidden = true;
  if (directoryLoading && directoryDestinations.length === 0) {
    for (let index = 0; index < 6; index += 1) {
      grid.append(el('div', {
        class: 'skeleton-card',
        attrs: { 'aria-hidden': 'true' }
      }, el('div', { class: 'skeleton-block' }), el('div', { class: 'skeleton-line' })));
    }
    document.getElementById('directory-results-count').textContent = t('home.results.loading');
    return;
  }
  if (directoryError) {
    const panel = el('div', { class: 'state-panel' });
    panel.append(
      el('h3', { text: t('home.results.errorTitle') }),
      el('p', { text: translateError(directoryError) })
    );
    const retry = el('button', {
      class: 'button',
      text: t('common.retry'),
      attrs: { type: 'button' }
    });
    retry.addEventListener('click', function () { loadDirectoryDestinations(false); });
    panel.append(retry);
    grid.append(panel);
    document.getElementById('directory-results-count').textContent = t('home.results.errorText');
    return;
  }

  let visible = directoryDestinations;
  const favoritesOnly = document.getElementById('directory-favorites')
    .getAttribute('aria-pressed') === 'true';
  if (favoritesOnly) {
    visible = visible.filter(function (item) { return isFavorite(item.id); });
  }
  document.getElementById('directory-results-count').textContent =
    (favoritesOnly ? visible.length : directoryTotal) === 1
      ? t('home.results.countOne')
      : t('home.results.count', {
        n: formatNumber(favoritesOnly ? visible.length : directoryTotal)
      });
  if (visible.length === 0) {
    grid.append(el('div', { class: 'state-panel' },
      el('h3', { text: t('home.results.emptyTitle') }),
      el('p', { text: t('home.results.emptyText') })
    ));
    return;
  }
  visible.forEach(function (item, index) {
    grid.append(createDirectoryDestinationCard(item, index));
  });
  loadMore.hidden = directoryDestinations.length >= directoryTotal || favoritesOnly;
  loadMore.disabled = directoryLoading;
  loadMore.textContent = t(directoryLoading ? 'province.loadingMore' : 'province.loadMore');
  revealOnScroll();
}

async function loadDirectoryDestinations(append) {
  const requestId = ++directoryRequestId;
  if (directoryController) directoryController.abort();
  directoryController = new AbortController();
  directoryError = null;
  directoryLoading = true;
  const nextPage = append ? directoryPage + 1 : 1;
  if (!append) {
    directoryPage = 0;
    directoryDestinations = [];
    directoryTotal = 0;
  }
  renderDirectoryDestinations();
  const params = new URLSearchParams();
  const search = document.getElementById('directory-search').value.trim();
  const province = document.getElementById('directory-province').value;
  const sort = document.getElementById('directory-sort').value;
  const favoritesOnly = document.getElementById('directory-favorites')
    .getAttribute('aria-pressed') === 'true';
  if (search) params.set('search', search);
  if (province) params.set('province', province);
  if (directoryCategory !== 'all') params.set('category', directoryCategory);
  params.set('sort', sort);
  params.set('limit', String(favoritesOnly ? 100 : DIRECTORY_PAGE_SIZE));
  params.set('page', String(nextPage));
  try {
    const result = await getDestinationsWithPhotos(params, directoryController.signal);
    if (requestId !== directoryRequestId) return;
    directoryTotal = Number(result.total || 0);
    let loadedDestinations = result.data;
    if (favoritesOnly && !append) {
      let page = 2;
      while (loadedDestinations.length < directoryTotal) {
        params.set('page', String(page));
        const nextResult = await getDestinationsWithPhotos(params, directoryController.signal);
        if (requestId !== directoryRequestId) return;
        loadedDestinations = loadedDestinations.concat(nextResult.data);
        page += 1;
      }
    }
    directoryDestinations = append
      ? directoryDestinations.concat(loadedDestinations)
      : loadedDestinations;
    directoryPage = favoritesOnly
      ? Math.max(1, Math.ceil(directoryTotal / 100))
      : nextPage;
    directoryLoading = false;
    renderDirectoryDestinations();
  } catch (error) {
    if (error.name === 'AbortError' || requestId !== directoryRequestId) return;
    directoryLoading = false;
    directoryError = error;
    renderDirectoryDestinations();
  }
}

function updateDirectoryLanguage() {
  document.title = t('destinations.title');
  const select = document.getElementById('directory-province');
  const selected = select.value;
  if (select.options.length > 1) {
    select.options[0].textContent = t('home.search.allProvinces');
    Array.from(select.options).slice(1).forEach(function (option) {
      const province = directoryProvinces.find(function (item) {
        return String(item.id) === option.value;
      });
      if (province) option.textContent = pick(province, 'name');
    });
    select.value = selected;
  }
  renderDirectoryCategories();
  renderDirectoryDestinations();
}

document.addEventListener('DOMContentLoaded', function () {
  setupDirectoryMenu();
  renderDirectoryCategories();
  updateFavoriteCount();
  initAnimations();
  const params = new URLSearchParams(location.search);
  document.getElementById('directory-search').value = params.get('search') || '';
  document.getElementById('directory-sort').value = params.get('sort') || 'rating';
  document.getElementById('directory-favorites').setAttribute(
    'aria-pressed',
    params.get('favorites') === '1' ? 'true' : 'false'
  );
  loadDirectoryProvinces().then(function () {
    loadDirectoryDestinations(false);
  });
  document.getElementById('destination-filter-form').addEventListener('submit', function (event) {
    event.preventDefault();
    loadDirectoryDestinations(false);
  });
  document.getElementById('directory-province').addEventListener('change', function () {
    loadDirectoryDestinations(false);
  });
  document.getElementById('directory-sort').addEventListener('change', function () {
    loadDirectoryDestinations(false);
  });
  document.getElementById('directory-search').addEventListener('input', function () {
    clearTimeout(directorySearchTimer);
    directorySearchTimer = setTimeout(function () { loadDirectoryDestinations(false); }, 300);
  });
  document.getElementById('directory-favorites').addEventListener('click', function (event) {
    const active = event.currentTarget.getAttribute('aria-pressed') !== 'true';
    event.currentTarget.setAttribute('aria-pressed', active ? 'true' : 'false');
    if (active) {
      loadDirectoryDestinations(false);
    } else {
      renderDirectoryDestinations();
    }
  });
  document.getElementById('directory-load-more').addEventListener('click', function () {
    loadDirectoryDestinations(true);
  });
  document.addEventListener('languagechange', updateDirectoryLanguage);
});
