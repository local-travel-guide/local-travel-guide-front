const PROVINCE_PAGE_LIMIT = 12;
const PROVINCE_COVER_IMAGES = {
  'KH-1': 'images/province-covers/banteay-meanchey.jpg',
  'KH-2': 'images/province-covers/battambang.jpg',
  'KH-6': 'images/province-covers/kampong-thom.jpg',
  'KH-12': 'images/province-covers/phnom-penh.jpg',
  'KH-13': 'images/province-covers/preah-vihear.jpg',
  'KH-15': 'images/province-covers/pursat.jpg',
  'KH-17': 'images/province-covers/siem-reap.jpg',
  'KH-22': 'images/province-covers/oddar-meanchey.jpg',
  'KH-24': 'images/province-covers/pailin.jpg'
};
const PROVINCE_CATEGORIES = [
  'all',
  'temple',
  'beach',
  'mountain',
  'waterfall',
  'culture',
  'nature',
  'other'
];

let currentProvince = null;
let provinceBannerImageFailedCode = null;
let provincePageError = null;
let provinceDestinations = [];
let provinceDestinationTotal = 0;
let provinceCurrentPage = 0;
let provinceCategory = 'all';
let provinceDestinationError = null;
let provinceLoadMoreError = null;
let provinceLoading = false;
let provinceLoadingMore = false;
let provinceRequestId = 0;
let provinceLoadController = null;
let provinceSearchTimer = null;
let provinceGuides = [];
let provinceGuidesLoading = false;
let provinceGuidesError = null;
let provinceGuidesRequestId = 0;
let provinceGuidesController = null;
let provinceSelectedGuideId = null;
let provinceGuideSelectionCleared = false;

function getRequestedProvinceId() {
  const id = new URLSearchParams(window.location.search).get('id');
  if (!id || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    return null;
  }
  return id;
}

function setupProvinceMobileMenu() {
  const button = document.querySelector('.menu-button');
  const menu = document.querySelector('.nav-menu');
  if (!button || !menu) return;
  button.addEventListener('click', function () {
    const open = menu.classList.toggle('is-open');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    button.setAttribute('aria-label', t(open ? 'nav.close' : 'nav.open'));
  });
}

function renderProvinceBanner() {
  if (!currentProvince) return;
  const banner = document.querySelector('.province-banner');
  const bannerImage = document.getElementById('province-banner-image');
  const imageUrl = PROVINCE_COVER_IMAGES[currentProvince.code];
  if (imageUrl && provinceBannerImageFailedCode !== currentProvince.code) {
    bannerImage.alt = t('province.bannerImageAlt', {
      province: pick(currentProvince, 'name')
    });
    bannerImage.onerror = function () {
      provinceBannerImageFailedCode = currentProvince.code;
      bannerImage.hidden = true;
      banner.classList.remove('has-cover');
    };
    bannerImage.hidden = false;
    if (bannerImage.getAttribute('src') !== imageUrl) {
      bannerImage.setAttribute('src', imageUrl);
    }
    banner.classList.add('has-cover');
  } else {
    bannerImage.hidden = true;
    bannerImage.removeAttribute('src');
    bannerImage.alt = '';
    bannerImage.onerror = null;
    banner.classList.remove('has-cover');
  }

  const title = document.getElementById('province-heading');
  const breadcrumb = document.getElementById('province-breadcrumb-name');
  const facts = document.getElementById('province-facts');
  title.textContent = pick(currentProvince, 'name');
  breadcrumb.textContent = pick(currentProvince, 'name');
  document.title = pick(currentProvince, 'name') + ' - ' + t('site.title');
  document.getElementById('province-search').placeholder = t(
    'province.searchPlaceholder',
    { province: pick(currentProvince, 'name') }
  );
  facts.replaceChildren();

  if (currentProvince.is_capital) {
    facts.append(el('span', {
      class: 'province-capital-badge',
      text: t('province.capitalBadge')
    }));
  }
  facts.append(
    el('span', {
      class: 'province-fact',
      text: t('province.placesCount', {
        n: formatNumber(Number(currentProvince.destination_count))
      })
    }),
    el('span', {
      class: 'province-fact',
      text: t('province.guidesCount', {
        n: formatNumber(Number(currentProvince.guide_count))
      })
    })
  );
}

function renderProvinceCategories() {
  const container = document.getElementById('province-category-chips');
  container.replaceChildren();

  PROVINCE_CATEGORIES.forEach(function (category) {
    const active = provinceCategory === category;
    const chip = el('button', {
      class: 'category-chip' + (active ? ' is-active' : ''),
      text: t('category.' + category),
      attrs: {
        type: 'button',
        'data-category': category,
        'aria-pressed': active ? 'true' : 'false'
      }
    });
    chip.addEventListener('click', function () {
      if (provinceCategory === category) return;
      provinceCategory = category;
      renderProvinceCategories();
      loadProvinceDestinations(false);
    });
    container.append(chip);
  });
}

function setupProvinceImageFallback(image) {
  image.addEventListener('error', function () {
    const card = image.closest('.destination-card');
    if (card) card.remove();
  });
  image.addEventListener('load', function () {
    image.classList.add('is-loaded');
  });
}

function createProvinceDestinationCard(destination, index) {
  const card = el('article', {
    class: 'destination-card reveal-on-scroll'
  });
  card.style.transitionDelay = Math.min(index * 70, 420) + 'ms';

  const media = el('div', { class: 'card-media' });
  const mediaLink = el('a', {
    class: 'card-link',
    attrs: {
      href: 'destination.html?id=' + encodeURIComponent(destination.id)
    }
  });
  const image = el('img', {
    attrs: {
      alt: pick(destination, 'name'),
      loading: 'lazy',
      decoding: 'async'
    }
  });
  setupProvinceImageFallback(image);
  image.src = resolveImage(destination.image_url);

  mediaLink.append(
    image,
    el('span', {
      class: 'category-badge',
      text: t('category.' + destination.category)
    })
  );
  media.append(mediaLink);

  const body = el('div', { class: 'card-body' });
  const detailsLink = el('a', {
    class: 'card-link',
    attrs: {
      href: 'destination.html?id=' + encodeURIComponent(destination.id)
    }
  });
  detailsLink.append(
    el('h3', { text: pick(destination, 'name') }),
    el('div', { class: 'rating-row' }),
    el('span', {
      class: 'card-cta',
      text: t('home.results.viewDetails')
    })
  );

  const ratingRow = detailsLink.querySelector('.rating-row');
  if (destination.average_rating !== null) {
    ratingRow.append(el('span', {
      class: 'stars',
      text: renderStars(destination.average_rating),
      attrs: { 'aria-hidden': 'true' }
    }));
  }
  const reviewText = destination.average_rating === null
    ? t('home.results.noReviews')
    : formatNumber(Number(destination.average_rating), {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }) + ' · ' + (Number(destination.review_count) === 1
      ? t('home.results.reviewCountOne')
      : t('home.results.reviewCount', {
        n: formatNumber(Number(destination.review_count))
      }));
  ratingRow.append(el('span', { class: 'review-copy', text: reviewText }));
  body.append(detailsLink);
  card.append(media, body);
  updateProvinceDestinationGuideLinks(card);
  return card;
}

function updateProvinceDestinationGuideLinks(root) {
  const container = root || document.getElementById('province-destination-grid');
  if (!container) return;
  container.querySelectorAll('a[href^="destination.html"]').forEach(function (link) {
    const url = new URL(link.getAttribute('href'), window.location.href);
    if (provinceSelectedGuideId) {
      url.searchParams.set('guide_id', String(provinceSelectedGuideId));
      const date = document.getElementById('province-guide-date').value;
      if (date) {
        url.searchParams.set('date', date);
        url.searchParams.set('session',
          document.getElementById('province-guide-session').value);
      } else {
        url.searchParams.delete('date');
        url.searchParams.delete('session');
      }
    } else {
      url.searchParams.delete('guide_id');
      url.searchParams.delete('date');
      url.searchParams.delete('session');
    }
    link.setAttribute('href', url.pathname.split('/').pop() + url.search + url.hash);
  });
}

function renderProvinceSkeletons() {
  const grid = document.getElementById('province-destination-grid');
  grid.replaceChildren();
  grid.setAttribute('aria-busy', 'true');
  for (let index = 0; index < 6; index += 1) {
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
  document.getElementById('province-results-count').textContent = t('province.loadingPlaces');
}

function renderProvinceState(title, message, actionText, action) {
  const grid = document.getElementById('province-destination-grid');
  grid.replaceChildren();
  grid.setAttribute('aria-busy', 'false');
  const panel = el('div', { class: 'state-panel' });
  panel.append(
    el('h3', { text: title }),
    el('p', { text: message })
  );
  if (actionText && action) {
    const button = el('button', {
      class: 'button',
      text: actionText,
      attrs: { type: 'button' }
    });
    button.addEventListener('click', action);
    panel.append(button);
  }
  grid.append(panel);
}

function renderProvincePageError() {
  const error = provincePageError;
  const notFound = error && (
    error.code === 'PROVINCE_NOT_FOUND' || error.code === 'ID_INVALID'
  );
  document.getElementById('province-heading').textContent = t(
    notFound ? 'province.notFound' : 'province.loadError'
  );
  document.getElementById('province-breadcrumb-name').textContent = t(
    notFound ? 'province.notFound' : 'province.loadError'
  );
  document.getElementById('province-facts').replaceChildren();
  document.getElementById('province-results-count').textContent = '';
  document.getElementById('province-load-more').hidden = true;
  document.querySelector('.province-guides').hidden = true;
  document.title = t(notFound ? 'province.notFound' : 'province.loadError') + ' - ' + t('site.title');

  if (notFound) {
    renderProvinceState(
      t('province.notFound'),
      t('province.invalidLink'),
      t('province.backHome'),
      function () {
        window.location.href = 'index.html';
      }
    );
    return;
  }

  renderProvinceState(
    t('province.loadError'),
    translateError(error),
    t('common.retry'),
    loadProvince
  );
}

function renderNoProvinceDestinations() {
  const panel = el('div', { class: 'state-panel' });
  panel.append(
    el('h3', { text: t('province.noResultsTitle') }),
    el('p', { text: t('province.noResultsText') })
  );
  const clear = el('button', {
    class: 'button',
    text: t('province.clearFilters'),
    attrs: { type: 'button' }
  });
  clear.addEventListener('click', clearProvinceFilters);
  panel.append(clear);
  document.getElementById('province-destination-grid').append(panel);
}

function renderLoadMoreStatus() {
  const status = document.getElementById('province-load-more-status');
  status.replaceChildren();
  if (provinceLoadingMore) {
    status.textContent = t('province.loadingMore');
    return;
  }
  if (!provinceLoadMoreError) return;

  status.append(el('span', { text: translateError(provinceLoadMoreError) }));
  const retry = el('button', {
    class: 'button button-secondary province-retry-more',
    text: t('common.retry'),
    attrs: { type: 'button' }
  });
  retry.addEventListener('click', function () {
    loadProvinceDestinations(true);
  });
  status.append(retry);
}

function renderProvinceDestinations() {
  const grid = document.getElementById('province-destination-grid');
  const loadMore = document.getElementById('province-load-more');
  grid.replaceChildren();
  grid.setAttribute('aria-busy', provinceLoading ? 'true' : 'false');
  renderLoadMoreStatus();

  if (provinceLoading) {
    renderProvinceSkeletons();
    loadMore.hidden = true;
    return;
  }
  if (provinceDestinationError) {
    document.getElementById('province-results-count').textContent = '';
    loadMore.hidden = true;
    renderProvinceState(
      t('province.loadError'),
      translateError(provinceDestinationError),
      t('common.retry'),
      function () {
        loadProvinceDestinations(false);
      }
    );
    return;
  }

  document.getElementById('province-results-count').textContent =
    provinceDestinationTotal === 1
      ? t('province.resultsCountOne')
      : t('province.resultsCount', {
        n: formatNumber(provinceDestinationTotal)
      });

  if (provinceDestinations.length === 0) {
    renderNoProvinceDestinations();
    loadMore.hidden = true;
    return;
  }

  provinceDestinations.forEach(function (destination, index) {
    grid.append(createProvinceDestinationCard(destination, index));
  });
  loadMore.hidden = provinceDestinations.length >= provinceDestinationTotal;
  loadMore.disabled = provinceLoadingMore;
  loadMore.textContent = t(provinceLoadingMore ? 'province.loadingMore' : 'province.loadMore');
  revealOnScroll();
}

function renderProvincePage() {
  if (provincePageError) {
    renderProvincePageError();
    return;
  }
  if (!currentProvince) return;
  document.querySelector('.province-guides').hidden = false;
  renderProvinceBanner();
  renderProvinceCategories();
  renderProvinceDestinations();
  renderProvinceGuides();
}

function clearProvinceFilters() {
  document.getElementById('province-search').value = '';
  document.getElementById('province-sort').value = 'rating';
  provinceCategory = 'all';
  renderProvinceCategories();
  loadProvinceDestinations(false);
}

async function loadProvinceDestinations(append) {
  if (!currentProvince) return;
  clearTimeout(provinceSearchTimer);
  provinceSearchTimer = null;
  const requestId = ++provinceRequestId;
  if (provinceLoadController) provinceLoadController.abort();
  provinceLoadController = new AbortController();
  const requestedPage = append ? provinceCurrentPage + 1 : 1;

  provinceLoadMoreError = null;
  provinceDestinationError = null;
  if (append) {
    provinceLoadingMore = true;
  } else {
    provinceLoadingMore = false;
    provinceLoading = true;
    provinceDestinations = [];
    provinceDestinationTotal = 0;
    provinceCurrentPage = 0;
  }
  renderProvinceDestinations();

  const params = new URLSearchParams();
  params.set('province', String(currentProvince.id));
  params.set('limit', String(PROVINCE_PAGE_LIMIT));
  params.set('page', String(requestedPage));
  params.set('sort', document.getElementById('province-sort').value);
  const search = document.getElementById('province-search').value.trim();
  if (search) params.set('search', search);
  if (provinceCategory !== 'all') params.set('category', provinceCategory);

  try {
    const result = await getDestinationsWithPhotos(params, provinceLoadController.signal);
    if (requestId !== provinceRequestId) return;
    provinceDestinations = append
      ? provinceDestinations.concat(result.data)
      : result.data;
    provinceDestinationTotal = Number(result.total || 0);
    provinceCurrentPage = requestedPage;
    provinceLoading = false;
    provinceLoadingMore = false;
    renderProvinceDestinations();
  } catch (error) {
    if (error.name === 'AbortError' || requestId !== provinceRequestId) return;
    if (append) {
      provinceLoadingMore = false;
      provinceLoadMoreError = error;
    } else {
      provinceLoading = false;
      provinceDestinationError = error;
    }
    renderProvinceDestinations();
  }
}

function renderProvinceGuides() {
  const grid = document.getElementById('province-guide-grid');
  const count = document.getElementById('province-guides-count');
  const selectionStatus = document.getElementById('province-guide-selection-status');
  const accountState = getAccountNavigationState();
  const guideAccount = Boolean(
    accountState.account && accountState.account.role === 'guide'
  );
  const checkingAccount = Boolean(getAuthToken() && !accountState.resolved);
  if (guideAccount && provinceSelectedGuideId) {
    provinceSelectedGuideId = null;
    provinceGuideSelectionCleared = false;
  }
  grid.replaceChildren();
  grid.setAttribute('aria-busy', provinceGuidesLoading ? 'true' : 'false');
  selectionStatus.textContent = guideAccount
    ? t('province.guideBrowseOnly')
    : checkingAccount
      ? t('common.loading')
      : provinceGuideSelectionCleared
        ? t('province.guideSelectionCleared')
        : provinceSelectedGuideId
          ? t('province.guideSelectionNotice')
          : '';

  if (provinceGuidesLoading) {
    count.textContent = t('province.guidesLoading');
    for (let index = 0; index < 3; index += 1) {
      const skeleton = el('div', {
        class: 'skeleton-card guide-skeleton',
        attrs: { 'aria-hidden': 'true' }
      });
      skeleton.append(
        el('div', { class: 'skeleton-line' }),
        el('div', { class: 'skeleton-line' }),
        el('div', { class: 'skeleton-line short' })
      );
      grid.append(skeleton);
    }
    return;
  }

  if (provinceGuidesError) {
    count.textContent = '';
    const panel = el('div', { class: 'state-panel' });
    panel.append(
      el('h3', { text: t('province.guidesLoadError') }),
      el('p', { text: translateError(provinceGuidesError) })
    );
    const retry = el('button', {
      class: 'button',
      text: t('common.retry'),
      attrs: { type: 'button' }
    });
    retry.addEventListener('click', loadProvinceGuides);
    panel.append(retry);
    grid.append(panel);
    return;
  }

  const date = document.getElementById('province-guide-date').value;
  const availableCount = provinceGuides.filter(function (guide) {
    return guide.available === true;
  }).length;
  count.textContent = date
    ? t('province.guideAvailabilityCount', {
      available: formatNumber(availableCount),
      total: formatNumber(provinceGuides.length)
    })
    : t('province.guideCount', { n: formatNumber(provinceGuides.length) });

  if (provinceGuides.length === 0) {
    const panel = el('div', { class: 'state-panel' });
    panel.append(
      el('h3', { text: t('province.noGuides') }),
      el('p', {
        text: date ? t('province.noGuidesAvailable') : t('province.noGuidesText')
      })
    );
    grid.append(panel);
    return;
  }

  provinceGuides.forEach(function (guide) {
    grid.append(createGuideCard(guide, {
      selectedGuideId: provinceSelectedGuideId,
      requireAvailable: Boolean(date),
      onSelect: guideAccount || checkingAccount
        ? null
        : toggleProvinceSelectedGuide
    }));
  });
}

function toggleProvinceSelectedGuide(guide) {
  const accountState = getAccountNavigationState();
  if (accountState.account && accountState.account.role === 'guide') return;
  provinceSelectedGuideId = Number(provinceSelectedGuideId) === Number(guide.id)
    ? null
    : guide.id;
  provinceGuideSelectionCleared = false;
  updateProvinceDestinationGuideLinks();
  renderProvinceGuides();
}

async function loadProvinceGuides() {
  if (!currentProvince) return;
  const requestId = ++provinceGuidesRequestId;
  if (provinceGuidesController) provinceGuidesController.abort();
  provinceGuidesController = new AbortController();
  provinceGuidesLoading = true;
  provinceGuidesError = null;
  renderProvinceGuides();

  const params = new URLSearchParams();
  params.set('province', String(currentProvince.id));
  params.set('sort', document.getElementById('province-guide-sort').value);
  const language = document.getElementById('province-guide-language').value;
  const date = document.getElementById('province-guide-date').value;
  if (language) params.set('language', language);
  if (date) {
    params.set('date', date);
    params.set('session', document.getElementById('province-guide-session').value);
  }

  try {
    const guides = await getGuides(params, provinceGuidesController.signal);
    if (requestId !== provinceGuidesRequestId) return;
    provinceGuides = guides;
    provinceGuidesLoading = false;
    const selectedGuide = provinceGuides.find(function (guide) {
      return Number(guide.id) === Number(provinceSelectedGuideId);
    });
    if (provinceSelectedGuideId && (!selectedGuide ||
        (date && selectedGuide.available !== true))) {
      provinceSelectedGuideId = null;
      provinceGuideSelectionCleared = true;
      updateProvinceDestinationGuideLinks();
    }
    renderProvinceGuides();
  } catch (error) {
    if (error.name === 'AbortError' || requestId !== provinceGuidesRequestId) return;
    provinceGuidesLoading = false;
    provinceGuidesError = error;
    renderProvinceGuides();
  }
}

async function loadProvince() {
  const id = getRequestedProvinceId();
  if (!id) {
    provincePageError = { code: 'ID_INVALID' };
    renderProvincePage();
    return;
  }

  provincePageError = null;
  try {
    currentProvince = await getProvince(id);
    provinceLoading = true;
    renderProvincePage();
    loadProvinceDestinations(false);
    loadProvinceGuides();
  } catch (error) {
    provincePageError = error;
    renderProvincePage();
  }
}

document.addEventListener('DOMContentLoaded', function () {
  setupProvinceMobileMenu();
  initAnimations();
  renderProvinceCategories();

  const search = document.getElementById('province-search');
  document.getElementById('province-filter-form').addEventListener('submit', function (event) {
    event.preventDefault();
    clearTimeout(provinceSearchTimer);
    loadProvinceDestinations(false);
  });
  search.addEventListener('input', function () {
    clearTimeout(provinceSearchTimer);
    provinceSearchTimer = setTimeout(function () {
      loadProvinceDestinations(false);
    }, 300);
  });
  document.getElementById('province-sort').addEventListener('change', function () {
    loadProvinceDestinations(false);
  });
  document.getElementById('province-load-more').addEventListener('click', function () {
    loadProvinceDestinations(true);
  });
  const guideDate = document.getElementById('province-guide-date');
  guideDate.min = todayInCambodia();
  guideDate.addEventListener('change', function () {
    if (provinceSelectedGuideId) {
      provinceSelectedGuideId = null;
      provinceGuideSelectionCleared = true;
      updateProvinceDestinationGuideLinks();
    }
    loadProvinceGuides();
  });
  document.getElementById('province-guide-session').addEventListener('change', function () {
    if (provinceSelectedGuideId) {
      provinceSelectedGuideId = null;
      provinceGuideSelectionCleared = true;
      updateProvinceDestinationGuideLinks();
    }
    loadProvinceGuides();
  });
  document.getElementById('province-guide-language').addEventListener('change', loadProvinceGuides);
  document.getElementById('province-guide-sort').addEventListener('change', loadProvinceGuides);

  document.addEventListener('languagechange', function () {
    const menuButton = document.querySelector('.menu-button');
    menuButton.setAttribute('aria-label', menuButton.getAttribute('aria-expanded') === 'true'
      ? t('nav.close')
      : t('nav.open'));
    const backToTop = document.querySelector('.back-to-top');
    if (backToTop) backToTop.setAttribute('aria-label', t('common.backToTop'));
    renderProvincePage();
  });

  document.addEventListener('accountrolechange', function () {
    if (currentProvince) renderProvinceGuides();
  });

  loadProvince();
});
