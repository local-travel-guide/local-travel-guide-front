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

  if (guide.available === true || guide.available === false) {
    const available = guide.available === true;
    const availability = el('div', {
      class: 'guide-availability ' + (available
        ? 'guide-availability--available'
        : 'guide-availability--booked'),
      attrs: { role: 'status' }
    });
    availability.append(
      createIcon(available ? 'check' : 'cross'),
      el('span', { text: t(available ? 'guide.available' : 'guide.booked') })
    );
    card.append(
      availability,
      el('p', {
        class: 'guide-availability-reason',
        text: t(available ? 'guide.availableReason' : 'guide.bookedReason')
      })
    );
  }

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

function updateFavoriteCount() {
  const badge = document.querySelector('.favorite-count');
  if (badge) {
    badge.textContent = formatNumber(getFavorites().length);
  }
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

function getFavorites() {
  try {
    const value = JSON.parse(localStorage.getItem('ctg:favorites'));
    return Array.isArray(value) ? value : [];
  } catch (error) {
    return [];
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

function showToast(message, type) {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = el('div', { class: 'toast', attrs: { 'role': 'status', 'aria-live': 'polite' } });
    document.body.append(toast);
  }
  toast.textContent = message;
  toast.className = 'toast is-visible' + (type === 'error' ? ' error' : '');
  clearTimeout(toast.hideTimer);
  toast.hideTimer = setTimeout(function () {
    toast.className = 'toast';
  }, 2600);
}
