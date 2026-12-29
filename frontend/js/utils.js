function el(tag, options, ...children) {
  const element = document.createElement(tag);

  if (options && options.class) {
    element.className = options.class;
  }
  if (options && options.text !== undefined) {
    element.textContent = options.text;
  }
  if (options && options.attrs) {
    Object.keys(options.attrs).forEach(function (key) {
      element.setAttribute(key, options.attrs[key]);
    });
  }
  children.forEach(function (child) {
    if (child !== null && child !== undefined) {
      element.append(child);
    }
  });

  return element;
}

function debounce(fn, ms) {
  let timer = null;
  return function () {
    const args = arguments;
    clearTimeout(timer);
    timer = setTimeout(function () {
      fn.apply(null, args);
    }, ms);
  };
}

function formatDate(value) {
  let date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    const parts = value.split('-').map(Number);
    date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  } else {
    date = new Date(value);
  }
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat(getLang() === 'km' ? 'km-KH' : 'en-GB', {
    dateStyle: 'medium'
  }).format(date);
}

function formatBookingDateRange(start, end) {
  return start === end
    ? formatDate(start)
    : formatDate(start) + ' – ' + formatDate(end);
}

function formatNumber(value, options) {
  return new Intl.NumberFormat(getLang() === 'km' ? 'km-KH' : 'en-GB', options).format(value);
}

function formatMoney(value) {
  return formatNumber(Number(value), { style: 'currency', currency: 'USD' });
}

function todayInCambodia() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function addDaysToIsoDate(value, days) {
  const parts = value.split('-').map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return date.toISOString().slice(0, 10);
}

function createGuideCard(guide, options) {
  const settings = options || {};
  const name = pick(guide, 'full_name');
  const initial = Array.from(name.trim())[0] || '?';
  const unavailable = settings.requireAvailable && guide.available !== true;
  const card = el('article', {
    class: 'guide-card' + (unavailable ? ' is-unavailable' : ''),
    attrs: unavailable ? { 'aria-disabled': 'true' } : {}
  });
  if (guide.is_demo !== false) {
    const demoBadge = el('span', { class: 'guide-demo-badge' });
    demoBadge.append(
      createIcon('pin'),
      el('span', { text: t('guide.demoBadge') })
    );
    card.append(demoBadge);
  }

  const heading = el('div', { class: 'guide-card-heading' });
  const avatar = el('div', {
    class: 'guide-avatar guide-avatar--' + (Number(guide.id) % 6),
    text: initial,
    attrs: { 'aria-hidden': 'true' }
  });
  const identity = el('div', { class: 'guide-identity' });
  const experience = el('p', { class: 'guide-experience' });
  experience.append(
    createIcon('clock'),
    el('span', {
      text: Number(guide.years_experience) === 1
        ? t('guide.experienceOne')
        : t('guide.experience', {
          n: formatNumber(Number(guide.years_experience))
        })
    })
  );
  identity.append(
    el('h3', { text: name }),
    experience
  );
  heading.append(avatar, identity);
  card.append(heading);

  const languagesSection = el('div', { class: 'guide-languages-section' });
  const languagesLabel = el('p', { class: 'guide-section-label' });
  languagesLabel.append(
    createIcon('globe'),
    el('span', { text: t('guide.languages') })
  );
  const languages = el('ul', {
    class: 'guide-languages',
    attrs: { 'aria-label': t('guide.languages') }
  });
  (Array.isArray(guide.languages) ? guide.languages : []).forEach(function (code) {
    languages.append(el('li', {
      class: 'guide-language-chip',
      text: t('guide.language.' + code)
    }));
  });
  languagesSection.append(languagesLabel, languages);
  card.append(languagesSection);

  const bio = getLang() === 'km' && guide.bio_km ? guide.bio_km : guide.bio_en;
  card.append(el('p', { class: 'guide-bio', text: bio || '' }));

  const pricingBlock = el('div', { class: 'guide-pricing-block' });
  pricingBlock.append(el('p', {
    class: 'guide-pricing-label',
    text: t('guide.priceHeading')
  }));
  const prices = el('dl', { class: 'guide-prices' });
  prices.append(
    el('div', { class: 'guide-price' },
      el('dt', { text: t('guide.halfDay') }),
      el('dd', { text: formatMoney(guide.price_half_day) })
    ),
    el('div', { class: 'guide-price' },
      el('dt', { text: t('guide.fullDay') }),
      el('dd', { text: formatMoney(guide.price_full_day) })
    )
  );
  pricingBlock.append(prices);
  card.append(pricingBlock);

  if (Number(guide.multi_day_discount_percent) > 0) {
    card.append(el('p', {
      class: 'guide-discount',
      text: t('guide.discount', {
        p: formatNumber(Number(guide.multi_day_discount_percent)),
        n: formatNumber(3)
      })
    }));
  }

  let availabilityState = 'unknown';
  let availabilityKey = 'guide.checkDate';
  let availabilityReasonKey = 'guide.checkDateReason';
  let availabilityIcon = 'calendar';
  if (guide.available === true) {
    availabilityState = 'available';
    availabilityKey = 'guide.available';
    availabilityReasonKey = 'guide.availableReason';
    availabilityIcon = 'check';
  } else if (guide.available === false) {
    availabilityState = 'booked';
    availabilityKey = 'guide.booked';
    availabilityReasonKey = 'guide.bookedReason';
    availabilityIcon = 'cross';
  }
  const availability = el('div', {
    class: 'guide-availability guide-availability--' + availabilityState,
    attrs: { role: 'status' }
  });
  availability.append(
    createIcon(availabilityIcon),
    el('span', { text: t(availabilityKey) })
  );
  card.append(
    availability,
    el('p', {
      class: 'guide-availability-reason',
      text: t(availabilityReasonKey)
    })
  );

  const actions = el('div', { class: 'guide-card-actions' });
  if (typeof settings.onSelect === 'function') {
    const selected = Number(settings.selectedGuideId) === Number(guide.id);
    const button = el('button', {
      class: 'button guide-select-button' + (selected ? ' is-selected' : ''),
      text: t(selected ? 'guide.selected' : 'guide.select'),
      attrs: {
        type: 'button',
        'aria-pressed': selected ? 'true' : 'false'
      }
    });
    button.disabled = Boolean(unavailable);
    button.addEventListener('click', function () {
      settings.onSelect(guide);
    });
    actions.append(button);
  }

  card.append(actions);
  return card;
}

function updateFavoriteCount(availableDestinationIds) {
  const badge = document.querySelector('.favorite-count');
  if (!badge) return;
  if (Array.isArray(availableDestinationIds)) {
    try {
      sessionStorage.setItem(
        'ctg:favorite-visible-destinations',
        JSON.stringify(availableDestinationIds.map(Number))
      );
    } catch (error) {
      // The current page still uses the verified count if session storage is unavailable.
    }
  }

  const accountNavigation = typeof getAccountNavigationState === 'function'
    ? getAccountNavigationState()
    : null;
  if (!getAuthToken() || !accountNavigation || !accountNavigation.resolved ||
      !accountNavigation.account || accountNavigation.account.role !== 'customer') {
    badge.textContent = '';
    badge.hidden = true;
    return;
  }

  let visibleIds = availableDestinationIds;
  if (!Array.isArray(visibleIds)) {
    try {
      const savedIds = JSON.parse(
        sessionStorage.getItem('ctg:favorite-visible-destinations')
      );
      if (Array.isArray(savedIds)) visibleIds = savedIds;
    } catch (error) {
      visibleIds = null;
    }
  }

  if (!Array.isArray(visibleIds)) {
    badge.textContent = '';
    badge.hidden = true;
    return;
  }

  const visibleIdSet = new Set(visibleIds.map(Number));
  const visibleCount = getFavorites().filter(function (id) {
    return visibleIdSet.has(Number(id));
  }).length;
  badge.textContent = formatNumber(visibleCount);
  badge.hidden = false;
}

function renderStars(rating) {
  if (rating === null || rating === undefined) {
    return '☆☆☆☆☆';
  }
  const rounded = Math.round(Number(rating));
  return '★'.repeat(rounded) + '☆'.repeat(5 - rounded);
}

function resolveImage(url) {
  return url || IMAGE_PLACEHOLDER;
}

const destinationPhotoCache = new Map();

function hasDestinationPhoto(destination) {
  const imagePath = destination && typeof destination.image_url === 'string'
    ? destination.image_url.trim()
    : '';
  if (!imagePath) return Promise.resolve(false);

  let photoUrl;
  try {
    photoUrl = new URL(imagePath, window.location.href);
  } catch (error) {
    return Promise.resolve(false);
  }
  const placeholderUrl = new URL(IMAGE_PLACEHOLDER, window.location.href);
  if (photoUrl.href === placeholderUrl.href) return Promise.resolve(false);
  if (destinationPhotoCache.has(photoUrl.href)) {
    return destinationPhotoCache.get(photoUrl.href);
  }

  const check = photoUrl.origin === window.location.origin
    ? fetch(photoUrl.href, { method: 'HEAD' }).then(function (response) {
      if (response.status === 405 || response.status === 501) {
        return checkDestinationImage(photoUrl.href);
      }
      const contentType = response.headers.get('Content-Type');
      return response.ok && (!contentType || contentType.toLowerCase().startsWith('image/'));
    })
    : checkDestinationImage(photoUrl.href);
  const result = check.catch(function () { return false; });
  destinationPhotoCache.set(photoUrl.href, result);
  return result;
}

function checkDestinationImage(url) {
  return new Promise(function (resolve) {
    const image = new Image();
    image.addEventListener('load', function () { resolve(true); }, { once: true });
    image.addEventListener('error', function () { resolve(false); }, { once: true });
    image.src = url;
  });
}

function createIcon(name, className) {
  const paths = {
    check: 'M20 6 9 17l-5-5',
    cross: 'm18 6-12 12M6 6l12 12',
    star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3z',
    pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0zM12 10a2.5 2.5 0 1 0 0-.01z',
    calendar: 'M8 3v4m8-4v4M4 9h16M5 5h14a1 1 0 0 1 1 1v13H4V6a1 1 0 0 1 1-1z',
    users: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm7-7.5a4 4 0 0 1 0 7.8M20 21v-2a4 4 0 0 0-3-3.87',
    clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-16v6l4 2',
    globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm-9-10h18M12 2a15 15 0 0 1 0 20m0-20a15 15 0 0 0 0 20',
    copy: 'M8 8V4h12v12h-4M4 8h12v12H4z',
    close: 'm18 6-12 12M6 6l12 12',
    eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    eyeOff: 'm3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a13.6 13.6 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7a10.7 10.7 0 0 0 2.1-.2',
    temple: 'M3 21h18M5 18h14V9l-7-5-7 5zm5 0v-5h4v5m-5-9h.01M15 10h.01',
    waves: 'M2 14c2.5-2 5-2 7.5 0s5 2 7.5 0 5-2 7 0M2 20c2.5-2 5-2 7.5 0s5 2 7.5 0 5-2 7 0M18 3v4m-2-2h4',
    mountain: 'm3 20 7-13 4 7 3-5 4 11H3zm7-13 2-4 3 6',
    waterfall: 'M4 3h16v6H4zm2 6v8m6-8v10m6-10v8M3 21h18',
    tree: 'M12 22v-8m0-11L5 12h4l-3 5h12l-3-5h4L12 3zm-4 9h8',
    building: 'M3 21h18M5 21V10m14 11V10M8 21V10m8 11V10M2 10h20L12 3z'
  };
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNamespace, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  if (className) {
    svg.setAttribute('class', className);
  }

  const path = document.createElementNS(svgNamespace, 'path');
  path.setAttribute('d', paths[name] || paths.close);
  svg.append(path);
  return svg;
}

function setupPasswordVisibility() {
  document.querySelectorAll('input[type="password"]').forEach(function (input) {
    if (input.parentElement.classList.contains('password-input-wrap')) return;

    const wrapper = el('div', { class: 'password-input-wrap' });
    const toggle = el('button', {
      class: 'password-visibility-toggle',
      attrs: {
        type: 'button',
        'aria-label': t('auth.showPassword'),
        'aria-pressed': 'false'
      }
    });
    toggle.append(createIcon('eyeOff'));
    input.parentElement.insertBefore(wrapper, input);
    wrapper.append(input, toggle);

    toggle.addEventListener('click', function () {
      const isVisible = input.type === 'text';
      input.type = isVisible ? 'password' : 'text';
      toggle.setAttribute('aria-pressed', isVisible ? 'false' : 'true');
      toggle.setAttribute(
        'aria-label',
        t(isVisible ? 'auth.showPassword' : 'auth.hidePassword')
      );
      toggle.replaceChildren(createIcon(isVisible ? 'eyeOff' : 'eye'));
    });
  });
}

function updatePasswordVisibilityLabels() {
  document.querySelectorAll('.password-visibility-toggle').forEach(function (toggle) {
    const isVisible = toggle.getAttribute('aria-pressed') === 'true';
    toggle.setAttribute(
      'aria-label',
      t(isVisible ? 'auth.hidePassword' : 'auth.showPassword')
    );
  });
}

document.addEventListener('DOMContentLoaded', setupPasswordVisibility);
document.addEventListener('languagechange', updatePasswordVisibilityLabels);

function getFavorites() {
  if (typeof getAuthToken === 'function' && !getAuthToken()) return [];
  try {
    const value = JSON.parse(localStorage.getItem('ctg:favorites'));
    if (!Array.isArray(value)) return [];
    return Array.from(new Set(value.map(Number).filter(function (id) {
      return Number.isSafeInteger(id) && id > 0;
    })));
  } catch (error) {
    return [];
  }
}

function getFavoriteOwner() {
  try {
    return localStorage.getItem('ctg:favorites-account') || '';
  } catch (error) {
    return '';
  }
}

function storeFavorites(ids, accountId) {
  try {
    localStorage.setItem('ctg:favorites', JSON.stringify(ids));
    if (accountId) {
      localStorage.setItem('ctg:favorites-account', String(accountId));
    } else {
      localStorage.removeItem('ctg:favorites-account');
    }
    return true;
  } catch (error) {
    return false;
  }
}

function announceFavoriteChange() {
  updateFavoriteCount();
  document.dispatchEvent(new CustomEvent('favoritechange'));
}

async function syncAccountFavorites(account, signedIn) {
  const syncId = (syncAccountFavorites.requestId || 0) + 1;
  syncAccountFavorites.requestId = syncId;
  const owner = getFavoriteOwner();

  if (!signedIn) {
    let hadFavorites = Boolean(owner);
    try {
      const saved = JSON.parse(localStorage.getItem('ctg:favorites'));
      hadFavorites = hadFavorites || (Array.isArray(saved) && saved.length > 0);
    } catch (error) {
      hadFavorites = Boolean(owner);
    }
    if (!storeFavorites([], '')) {
      showToast(t('home.results.favoriteStorageError'), 'error');
    } else if (hadFavorites) {
      announceFavoriteChange();
    }
    return;
  }
  if (account && account.role !== 'customer') {
    if (!storeFavorites([], '')) {
      showToast(t('home.results.favoriteStorageError'), 'error');
    } else {
      announceFavoriteChange();
    }
    return;
  }
  if (!account || !account.id) return;
  if (owner !== String(account.id)) {
    if (storeFavorites([], String(account.id))) announceFavoriteChange();
    else showToast(t('home.results.favoriteStorageError'), 'error');
  }

  try {
    const accountFavorites = await getAccountFavorites();
    if (syncId !== syncAccountFavorites.requestId) return;

    if (!storeFavorites(accountFavorites, account.id)) {
      showToast(t('home.results.favoriteStorageError'), 'error');
      return;
    }
    announceFavoriteChange();
  } catch (error) {
    if (syncId === syncAccountFavorites.requestId) {
      showToast(translateError(error), 'error');
    }
  }
}

function isFavorite(id) {
  return getFavorites().some(function (item) {
    return Number(item) === Number(id);
  });
}

function toggleFavoriteId(id) {
  const favorites = getFavorites();
  const numberId = Number(id);
  let updated;

  if (isFavorite(numberId)) {
    updated = favorites.filter(function (item) {
      return Number(item) !== numberId;
    });
  } else {
    updated = favorites.concat([numberId]);
  }

  try {
    localStorage.setItem('ctg:favorites', JSON.stringify(updated));
  } catch (error) {
    return favorites;
  }
  return updated;
}

async function setFavoriteStatus(id, saved) {
  if (!getAuthToken()) {
    return { success: false, requiresSignIn: true };
  }
  const navigation = typeof getAccountNavigationState === 'function'
    ? getAccountNavigationState()
    : null;
  if (navigation && navigation.resolved &&
      (!navigation.account || navigation.account.role !== 'customer')) {
    return { success: false, requiresSignIn: true };
  }

  const destinationId = Number(id);
  const current = isFavorite(destinationId);
  if (current === saved) {
    return { success: true, changed: false };
  }

  const updated = toggleFavoriteId(destinationId);
  const nowSaved = updated.some(function (item) {
    return Number(item) === destinationId;
  });
  if (nowSaved !== saved) {
    return { success: false, storageError: true };
  }

  try {
    if (saved) await saveAccountFavorite(destinationId);
    else await removeAccountFavorite(destinationId);
    announceFavoriteChange();
    return { success: true, changed: true };
  } catch (error) {
    toggleFavoriteId(destinationId);
    announceFavoriteChange();
    return { success: false, error: error };
  }
}

async function toggleFavoriteForButton(id, button) {
  const saved = !isFavorite(id);
  button.disabled = true;
  const result = await setFavoriteStatus(id, saved);
  button.disabled = false;

  if (!result.success) {
    showToast(
      result.requiresSignIn
        ? t('favorites.signInRequired')
        : result.storageError
        ? t('home.results.favoriteStorageError')
        : translateError(result.error),
      'error'
    );
    return false;
  }

  showToast(t(saved
    ? 'home.results.addedFavorite'
    : 'home.results.removedFavorite'));
  return true;
}

function showToast(message, type) {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = el('div', { class: 'toast', attrs: { 'role': 'status', 'aria-live': 'polite' } });
    document.body.append(toast);
  }

  document.addEventListener('accountrolechange', function (event) {
    syncAccountFavorites(
      event.detail ? event.detail.account : null,
      Boolean(event.detail && event.detail.signedIn)
    );
  });
  toast.textContent = message;
  toast.className = 'toast is-visible' + (type === 'error' ? ' error' : '');
  clearTimeout(toast.hideTimer);
  toast.hideTimer = setTimeout(function () {
    toast.className = 'toast';
  }, 2600);
}
