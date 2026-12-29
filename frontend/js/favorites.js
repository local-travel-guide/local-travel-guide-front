let savedDestinations = [];
let savedDestinationsLoading = true;
let savedDestinationsError = null;
let savedDestinationsController = null;
let savedDestinationsRequestId = 0;
let favoritesRequireSignIn = false;

function setupFavoritesMenu() {
  const button = document.querySelector('.menu-button');
  const menu = document.querySelector('.nav-menu');
  if (!button || !menu) return;

  button.addEventListener('click', function () {
    const open = menu.classList.toggle('is-open');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    button.setAttribute('aria-label', t(open ? 'nav.close' : 'nav.open'));
  });
}

function createFavoriteCard(destination, index) {
  const card = el('article', { class: 'destination-card reveal-on-scroll' });
  card.style.transitionDelay = Math.min(index * 45, 360) + 'ms';

  const media = el('div', { class: 'card-media' });
  const image = el('img', {
    attrs: {
      src: resolveImage(destination.image_url),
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

  const destinationUrl = 'destination.html?id=' + encodeURIComponent(destination.id);
  const imageLink = el('a', {
    class: 'card-link',
    attrs: { href: destinationUrl }
  });
  imageLink.append(
    image,
    el('span', {
      class: 'category-badge',
      text: t('category.' + destination.category)
    })
  );

  const favoriteButton = el('button', {
    class: 'favorite-button',
    text: '♥',
    attrs: {
      type: 'button',
      'aria-label': t('home.results.toggleFavorite', { name: pick(destination, 'name') }),
      'aria-pressed': 'true'
    }
  });
  favoriteButton.addEventListener('click', async function () {
    await toggleFavoriteForButton(destination.id, favoriteButton);
  });
  media.append(imageLink, favoriteButton);

  const ratingText = destination.average_rating === null
    ? t('home.results.noReviews')
    : formatNumber(destination.average_rating, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }) + ' · ' + (destination.review_count === 1
      ? t('home.results.reviewCountOne')
      : t('home.results.reviewCount', { n: formatNumber(destination.review_count) }));
  const body = el('div', { class: 'card-body' });
  body.append(
    el('h3', { text: pick(destination, 'name') }),
    el('p', { class: 'province-name', text: pick(destination, 'province_name') }),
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
    attrs: { href: destinationUrl }
  });
  detailsLink.append(body);
  card.append(media, detailsLink);
  return card;
}

function renderSavedDestinations() {
  const grid = document.getElementById('favorites-grid');
  const count = document.getElementById('favorites-results-count');
  grid.replaceChildren();
  grid.setAttribute('aria-busy', savedDestinationsLoading ? 'true' : 'false');

  if (favoritesRequireSignIn) {
    const panel = el('div', { class: 'state-panel' });
    const signInLink = el('a', {
      class: 'button',
      text: t('favorites.signInAction'),
      attrs: { href: 'account.html' }
    });
    panel.append(
      el('h3', { text: t('favorites.signInRequired') }),
      signInLink
    );
    grid.append(panel);
    count.textContent = t('favorites.signInRequired');
    return;
  }

  if (savedDestinationsLoading && savedDestinations.length === 0) {
    for (let index = 0; index < 4; index += 1) {
      grid.append(el('div', {
        class: 'skeleton-card',
        attrs: { 'aria-hidden': 'true' }
      }, el('div', { class: 'skeleton-block' }), el('div', { class: 'skeleton-line' })));
    }
    count.textContent = t('home.results.loading');
    return;
  }

  if (savedDestinationsError) {
    const panel = el('div', { class: 'state-panel' });
    panel.append(
      el('h3', { text: t('favorites.errorTitle') }),
      el('p', { text: translateError(savedDestinationsError) })
    );
    const retry = el('button', {
      class: 'button',
      text: t('common.retry'),
      attrs: { type: 'button' }
    });
    retry.addEventListener('click', loadSavedDestinations);
    panel.append(retry);
    grid.append(panel);
    count.textContent = t('home.results.errorText');
    return;
  }

  const visible = savedDestinations.filter(function (destination) {
    return isFavorite(destination.id);
  });
  count.textContent = visible.length === 1
    ? t('favorites.countOne')
    : t('favorites.count', { n: formatNumber(visible.length) });

  if (visible.length === 0) {
    grid.append(el('div', { class: 'state-panel' },
      el('h3', { text: t('favorites.emptyTitle') }),
      el('p', { text: t('favorites.emptyText') })
    ));
    return;
  }

  visible.forEach(function (destination, index) {
    grid.append(createFavoriteCard(destination, index));
  });
  revealOnScroll();
}

async function loadSavedDestinations() {
  const requestId = ++savedDestinationsRequestId;
  if (savedDestinationsController) savedDestinationsController.abort();
  savedDestinationsController = new AbortController();
  savedDestinationsLoading = true;
  savedDestinationsError = null;
  renderSavedDestinations();

  try {
    const result = await getDestinationsWithPhotos(
      new URLSearchParams(),
      savedDestinationsController.signal
    );
    if (requestId !== savedDestinationsRequestId) return;
    savedDestinations = result.data;
    savedDestinationsLoading = false;
    updateFavoriteCount(savedDestinations.map(function (destination) {
      return Number(destination.id);
    }));
    renderSavedDestinations();
  } catch (error) {
    if (error.name === 'AbortError' || requestId !== savedDestinationsRequestId) return;
    savedDestinationsLoading = false;
    savedDestinationsError = error;
    renderSavedDestinations();
  }
}

function updateSavedDestinationsLanguage() {
  document.title = t('favorites.title') + ' - ' + t('site.title');
  renderSavedDestinations();
}

function updateFavoritesAccess(account, signedIn) {
  if (!signedIn || !account || account.role !== 'customer') {
    favoritesRequireSignIn = true;
    savedDestinations = [];
    savedDestinationsLoading = false;
    savedDestinationsError = null;
    if (savedDestinationsController) savedDestinationsController.abort();
    renderSavedDestinations();
    return;
  }

  favoritesRequireSignIn = false;
  loadSavedDestinations();
}

document.addEventListener('DOMContentLoaded', function () {
  setupFavoritesMenu();
  document.title = t('favorites.title') + ' - ' + t('site.title');
  const navigation = getAccountNavigationState();
  if (navigation.resolved) {
    updateFavoritesAccess(navigation.account, Boolean(getAuthToken()));
  } else {
    renderSavedDestinations();
  }
  document.addEventListener('languagechange', updateSavedDestinationsLanguage);
  document.addEventListener('favoritechange', renderSavedDestinations);
  document.addEventListener('accountrolechange', function (event) {
    updateFavoritesAccess(
      event.detail ? event.detail.account : null,
      Boolean(event.detail && event.detail.signedIn)
    );
  });
});
