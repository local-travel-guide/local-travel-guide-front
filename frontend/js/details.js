let currentDestination = null;
let currentReviews = [];
let reviewLoadError = null;
let reviewValidationError = null;
let reviewSubmitError = null;
let reviewSubmitting = false;
let currentDetailsState = null;

function getDestinationId() {
  return new URLSearchParams(window.location.search).get('id');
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

function renderDetailsState(title, message, linkText, linkHref) {
  currentDestination = null;
  currentReviews = [];
  currentDetailsState = {
    title: title,
    message: message,
    linkText: linkText,
    linkHref: linkHref
  };
  const content = document.getElementById('details-content');
  content.replaceChildren();

  const panel = el('section', { class: 'details-state' });
  panel.append(
    el('h1', { text: t(title) }),
    el('p', { text: t(message) })
  );

  if (linkText && linkHref) {
    panel.append(el('a', {
      class: 'button',
      text: t(linkText),
      attrs: { href: linkHref }
    }));
  }
  content.append(panel);
  document.title = t(title) + ' - ' + t('site.title');
}

function setupHeroImage(image, photoUrl) {
  image.addEventListener('error', function () {
    renderDetailsState(
      'details.photoMissingTitle',
      'details.photoMissingText',
      'details.backToDestinations',
      'destinations.html'
    );
  });
  image.addEventListener('load', function () {
    image.classList.add('is-loaded');
  });
  image.src = photoUrl;
}

function createDestinationFact(iconName, label, value) {
  const fact = el('div', { class: 'details-fact' });
  const content = el('div', { class: 'details-fact-content' });
  content.append(el('dt', { text: label }), el('dd', {}, value));
  fact.append(createIcon(iconName), content);
  return fact;
}

function createDestinationBookingAction() {
  const accountState = getAccountNavigationState();
  if (accountState.account && accountState.account.role === 'guide') {
    const workspaceLink = el('a', {
      class: 'button button-secondary details-guide-workspace-link',
      attrs: { href: 'guide.html' }
    });
    workspaceLink.append(
      createIcon('users'),
      el('span', { text: t('guidePortal.title') })
    );
    return workspaceLink;
  }
  if (getAuthToken() && !accountState.resolved) return null;

  const bookingLink = el('a', {
    class: 'button button-coral details-booking-link',
    attrs: { href: '#booking' }
  });
  bookingLink.append(
    createIcon('calendar'),
    el('span', { text: t('booking.title') })
  );
  return bookingLink;
}

function refreshDetailsAccountRole() {
  if (!currentDestination) return;
  const actions = document.querySelector('.details-hero-actions');
  if (actions) {
    const reviewsLink = actions.querySelector('.details-reviews-link');
    const bookingAction = createDestinationBookingAction();
    actions.replaceChildren();
    if (bookingAction) actions.append(bookingAction);
    if (reviewsLink) actions.append(reviewsLink);
  }
  refreshDestinationBooking();
}

function renderDetails(destination) {
  currentDestination = destination;
  currentDetailsState = null;
  document.title = pick(destination, 'name') + ' - ' + t('site.title');

  const content = document.getElementById('details-content');
  content.replaceChildren();

  const hero = el('section', {
    class: 'details-hero',
    attrs: { 'aria-labelledby': 'destination-title' }
  });
  const photoUrl = typeof destination.image_url === 'string'
    ? destination.image_url.trim()
    : '';
  const image = el('img', {
    class: 'details-hero-image',
    attrs: {
      alt: pick(destination, 'name'),
      loading: 'eager',
      decoding: 'async',
      fetchpriority: 'high'
    }
  });
  const iconByCategory = {
    temple: 'temple',
    beach: 'waves',
    mountain: 'mountain',
    waterfall: 'waterfall',
    nature: 'tree',
    culture: 'building'
  };
  const visual = el('div', { class: 'details-hero-visual' });
  visual.append(image);
  setupHeroImage(image, photoUrl);

  const overlay = el('div', {
    class: 'details-hero-overlay',
    attrs: { 'aria-hidden': 'true' }
  });
  const heroContent = el('div', { class: 'container details-hero-content' });
  const breadcrumb = el('nav', {
    class: 'breadcrumb',
    attrs: { 'aria-label': t('details.breadcrumb') }
  });
  breadcrumb.append(
    el('a', { text: t('details.home'), attrs: { href: 'index.html' } }),
    el('span', { text: '/' }),
    el('a', {
      text: pick(destination, 'province_name'),
      attrs: {
        href: 'province.html?id=' + encodeURIComponent(destination.province_id)
      }
    }),
    el('span', { text: '/' }),
    el('span', { text: pick(destination, 'name') })
  );

  const title = el('h1', {
    text: pick(destination, 'name'),
    attrs: { id: 'destination-title' }
  });
  const location = el('p', { class: 'details-hero-location' });
  location.append(
    createIcon('pin'),
    el('span', { text: pick(destination, 'province_name') })
  );

  const meta = el('div', { class: 'details-meta' });
  meta.append(el('span', {
    class: 'category-badge details-hero-category',
    text: t('category.' + destination.category)
  }));
  const rating = el('a', {
    class: 'details-rating',
    attrs: {
      href: '#reviews',
      'aria-label': t('details.reviews')
    }
  });
  if (destination.average_rating === null) {
    rating.append(createIcon('star'), el('span', { text: t('details.noReviews') }));
  } else {
    rating.append(
      el('span', { class: 'stars', text: renderStars(destination.average_rating) }),
      el('span', { text: formatNumber(destination.average_rating, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
      }) }),
      el('span', { text: destination.review_count === 1
        ? t('details.reviewCountOne')
        : t('details.reviewCount', { n: formatNumber(destination.review_count) }) })
    );
  }
  meta.append(rating);

  const actions = el('div', { class: 'details-hero-actions' });
  const bookingAction = createDestinationBookingAction();
  const reviewsLink = el('a', {
    class: 'button button-secondary details-reviews-link',
    attrs: { href: '#reviews' }
  });
  reviewsLink.append(
    createIcon('star'),
    el('span', { text: t('details.viewReviews') })
  );
  if (bookingAction) actions.append(bookingAction);
  actions.append(reviewsLink);

  heroContent.append(breadcrumb, title, location, meta, actions);
  hero.append(visual, overlay, heroContent);

  const overview = el('section', { class: 'details-section details-overview' });
  const overviewLayout = el('div', { class: 'container details-overview-grid' });
  const descriptionCard = el('article', { class: 'description-card details-about-card' });
  descriptionCard.append(
    el('p', { class: 'details-card-eyebrow', text: t('details.about') }),
    el('h2', { text: pick(destination, 'name') }),
    el('p', { class: 'details-description', text: pick(destination, 'description') })
  );

  const factsCard = el('aside', {
    class: 'details-facts-card',
    attrs: { 'aria-labelledby': 'details-facts-title' }
  });
  factsCard.append(el('h2', {
    text: t('details.visitInfo'),
    attrs: { id: 'details-facts-title' }
  }));
  const facts = el('dl', { class: 'details-facts-list' });
  const provinceLink = el('a', {
    text: pick(destination, 'province_name'),
    attrs: {
      href: 'province.html?id=' + encodeURIComponent(destination.province_id)
    }
  });
  facts.append(
    createDestinationFact('pin', t('destinations.provinceLabel'), provinceLink),
    createDestinationFact(
      iconByCategory[destination.category] || 'globe',
      t('details.categoryLabel'),
      el('span', { text: t('category.' + destination.category) })
    )
  );
  const ratingValue = destination.average_rating === null
    ? el('span', { text: t('details.noReviews') })
    : el('span', {
      class: 'details-fact-rating',
      text: formatNumber(destination.average_rating, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
      }) + ' · ' + (destination.review_count === 1
        ? t('details.reviewCountOne')
        : t('details.reviewCount', { n: formatNumber(destination.review_count) }))
    });
  facts.append(createDestinationFact('star', t('details.rating'), ratingValue));
  factsCard.append(facts);

  if (destination.map_url) {
    const mapLink = el('a', {
      class: 'button button-secondary details-map-button',
      attrs: {
        href: destination.map_url,
        target: '_blank',
        rel: 'noopener noreferrer'
      }
    });
    mapLink.append(createIcon('pin'), el('span', { text: t('details.openMap') }));
    factsCard.append(mapLink);
  } else {
    factsCard.append(el('p', {
      class: 'map-unavailable',
      text: t('details.mapUnavailable')
    }));
  }
  overviewLayout.append(descriptionCard, factsCard);
  overview.append(overviewLayout);

  const reviewsSection = el('section', { class: 'details-section details-reviews' });
  const reviewsContainer = el('div', { class: 'container' });
  const reviewsLayout = el('div', { class: 'reviews-layout' });
  reviewsLayout.append(
    el('section', {
      class: 'reviews-panel',
      attrs: { id: 'reviews', 'aria-live': 'polite', 'aria-busy': 'true' }
    }),
    el('aside', { class: 'review-form-panel' })
  );
  reviewsContainer.append(reviewsLayout);
  reviewsSection.append(reviewsContainer);
  content.append(
    hero,
    overview,
    renderDestinationBooking(destination),
    reviewsSection
  );
}

function refreshRating() {
  if (!currentDestination) return;
  loadDetails();
}

function validateReviewForm() {
  const authorInput = document.getElementById('author-name');
  const ratingInput = document.querySelector('input[name="rating"]:checked');
  const commentInput = document.getElementById('review-comment');
  const error = document.getElementById('review-error');
  authorInput.removeAttribute('aria-invalid');
  document.querySelector('.rating-field').removeAttribute('aria-invalid');

  const authorName = authorInput.value.trim();
  if (!authorName) {
    reviewValidationError = 'details.authorRequired';
    error.textContent = t(reviewValidationError);
    authorInput.setAttribute('aria-invalid', 'true');
    authorInput.focus();
    return null;
  }
  if (authorName.length > 100) {
    reviewValidationError = 'details.authorTooLong';
    error.textContent = t(reviewValidationError);
    authorInput.setAttribute('aria-invalid', 'true');
    authorInput.focus();
    return null;
  }
  if (!ratingInput) {
    reviewValidationError = 'details.ratingRequired';
    error.textContent = t(reviewValidationError);
    document.querySelector('.rating-field').setAttribute('aria-invalid', 'true');
    document.querySelector('.rating-options input').focus();
    return null;
  }

  error.textContent = '';
  reviewValidationError = null;
  authorInput.removeAttribute('aria-invalid');
  document.querySelector('.rating-field').removeAttribute('aria-invalid');
  return {
    author_name: authorName,
    rating: Number(ratingInput.value),
    comment: commentInput.value.trim() || null
  };
}

function renderReview(review, index) {
  const item = el('article', { class: 'review-item' });
  item.style.animationDelay = Math.min(index * 70, 420) + 'ms';

  const initial = review.author_name && review.author_name[0]
    ? review.author_name[0].toUpperCase()
    : '?';
  const avatar = el('div', {
    class: 'review-avatar',
    text: initial,
    attrs: { 'aria-hidden': 'true' }
  });

  const body = el('div');
  body.append(
    el('p', { class: 'review-author', text: review.author_name }),
    el('div', { class: 'stars', text: renderStars(review.rating) }),
    el('time', {
      class: 'review-date',
      text: formatDate(review.created_at),
      attrs: { datetime: review.created_at }
    })
  );
  if (review.comment) {
    body.append(el('p', { class: 'review-comment', text: review.comment }));
  }

  item.append(avatar, body);
  return item;
}

function renderReviewList(reviews) {
  const panel = document.querySelector('.reviews-panel');
  if (!panel) return;
  panel.replaceChildren();
  panel.setAttribute('aria-busy', 'false');

  const heading = el('div', { class: 'reviews-heading' });
  heading.append(
    el('h2', { text: t('details.reviews') }),
    el('p', { text: reviews.length === 1
      ? t('details.reviewCountOne')
      : t('details.reviewCount', { n: formatNumber(reviews.length) }) })
  );
  panel.append(heading);

  if (reviews.length === 0) {
    panel.append(el('p', { text: t('details.firstReview') }));
  } else {
    const list = el('div', { class: 'review-list' });
    reviews.forEach(function (review, index) {
      list.append(renderReview(review, index));
    });
    panel.append(list);
  }
}

function renderReviewLoadError() {
  const panel = document.querySelector('.reviews-panel');
  if (!panel || !reviewLoadError) return;
  panel.setAttribute('aria-busy', 'false');
  panel.replaceChildren(
    el('h2', { text: t('details.reviews') }),
    el('p', { text: translateError(reviewLoadError) })
  );
  const retry = el('button', {
    class: 'button',
    text: t('common.retry'),
    attrs: { type: 'button' }
  });
  retry.addEventListener('click', function () {
    loadReviews(currentDestination.id);
  });
  panel.append(retry);
}

async function loadReviews(id) {
  const panel = document.querySelector('.reviews-panel');
  const savedForm = getReviewFormState();
  if (panel) panel.setAttribute('aria-busy', 'true');
  try {
    currentReviews = await getReviews(id);
    reviewLoadError = null;
    renderReviewList(currentReviews);
    renderReviewForm(savedForm);
  } catch (error) {
    reviewLoadError = error;
    renderReviewLoadError();
    renderReviewForm(savedForm);
  }
}

function renderReviewForm(savedState) {
  const aside = document.querySelector('.review-form-panel');
  if (!aside) return;
  aside.replaceChildren();
  aside.append(
    el('h2', { text: t('details.shareExperience') }),
    el('p', { class: 'review-form-hint', text: t('details.reviewFormHint') })
  );

  const form = el('form', { class: 'review-form', attrs: { novalidate: 'novalidate' } });
  const nameField = el('div', { class: 'form-field' });
  const authorInput = el('input', {
    attrs: {
      id: 'author-name',
      name: 'author_name',
      maxlength: '100',
      autocomplete: 'name',
      required: 'required',
      'aria-describedby': 'review-error'
    }
  });
  nameField.append(
    el('label', { text: t('details.yourName'), attrs: { for: 'author-name' } }),
    authorInput
  );

  const ratingField = el('fieldset', { class: 'rating-field' });
  ratingField.setAttribute('aria-describedby', 'review-error');
  ratingField.setAttribute('aria-required', 'true');
  ratingField.append(el('legend', { text: t('details.ratingRequiredLabel') }));
  const options = el('div', { class: 'rating-options' });
  for (let rating = 5; rating >= 1; rating -= 1) {
    const id = 'rating-' + rating;
    const input = el('input', {
      attrs: {
        id: id,
        type: 'radio',
        name: 'rating',
        value: String(rating),
        required: 'required'
      }
    });
    const label = el('label', {
      text: '★',
      attrs: { for: id, 'aria-label': t('details.stars', { n: formatNumber(rating) }) }
    });
    options.append(input, label);
  }
  ratingField.append(options);

  const commentField = el('div', { class: 'form-field' });
  commentField.append(
    el('label', { text: t('details.commentOptional'), attrs: { for: 'review-comment' } }),
    el('textarea', {
      attrs: { id: 'review-comment', name: 'comment', maxlength: '1000' }
    })
  );

  const error = el('p', {
    class: 'form-error',
    attrs: { id: 'review-error', 'aria-live': 'polite' }
  });
  const submit = el('button', {
    class: 'button button-coral',
    text: t('details.submitReview'),
    attrs: { type: 'submit' }
  });
  submit.disabled = reviewSubmitting;

  form.append(nameField, ratingField, commentField, error, submit);
  aside.append(form);

  if (savedState) {
    form.querySelector('#author-name').value = savedState.authorName;
    form.querySelector('#review-comment').value = savedState.comment;
    if (savedState.rating) {
      const selectedRating = form.querySelector('input[name="rating"][value="' + savedState.rating + '"]');
      if (selectedRating) selectedRating.checked = true;
    }
  }
  if (reviewValidationError) {
    error.textContent = t(reviewValidationError);
    if (reviewValidationError === 'details.authorRequired' ||
        reviewValidationError === 'details.authorTooLong') {
      authorInput.setAttribute('aria-invalid', 'true');
    } else if (reviewValidationError === 'details.ratingRequired') {
      ratingField.setAttribute('aria-invalid', 'true');
    }
  } else if (reviewSubmitError) {
    error.textContent = translateError(reviewSubmitError);
  }

  form.addEventListener('submit', submitReview);
}

function getReviewFormState() {
  const form = document.querySelector('.review-form');
  if (!form) return null;
  const selectedRating = form.querySelector('input[name="rating"]:checked');
  return {
    authorName: form.querySelector('#author-name').value,
    rating: selectedRating ? selectedRating.value : '',
    comment: form.querySelector('#review-comment').value
  };
}

async function submitReview(event) {
  event.preventDefault();
  if (reviewSubmitting) return;
  const body = validateReviewForm();
  if (!body || !currentDestination) return;

  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  reviewSubmitting = true;
  submit.disabled = true;
  submit.textContent = t('details.submittingReview');

  try {
    await postReview(currentDestination.id, body);
    reviewSubmitError = null;
    reviewValidationError = null;
    showToast(t('details.reviewSubmitted'));
    form.reset();
    await loadReviews(currentDestination.id);
    await refreshRating();
  } catch (error) {
    reviewSubmitError = error;
    document.getElementById('review-error').textContent = translateError(error);
  } finally {
    reviewSubmitting = false;
    const activeSubmit = document.querySelector('.review-form button[type="submit"]') || submit;
    activeSubmit.disabled = false;
    activeSubmit.textContent = t('details.submitReview');
  }
}

async function loadDetails() {
  const id = getDestinationId();
  if (!id || !/^\d+$/.test(id) || Number(id) <= 0) {
    renderDetailsState(
      'details.notFound',
      'details.invalidLink',
      'details.backHome',
      'index.html'
    );
    return;
  }

  try {
    const destination = await getDestination(id);
    if (!await hasDestinationPhoto(destination)) {
      renderDetailsState(
        'details.photoMissingTitle',
        'details.photoMissingText',
        'details.backToDestinations',
        'destinations.html'
      );
      return;
    }
    renderDetails(destination);
    await loadReviews(destination.id);
  } catch (error) {
    if (error.code === 'DESTINATION_NOT_FOUND') {
      renderDetailsState(
        'details.notFound',
        'details.removed',
        'details.backHome',
        'index.html'
      );
    } else {
      renderDetailsState(
        'details.loadError',
        getErrorTranslationKey(error),
        'common.retry',
        window.location.href
      );
      const tryButton = document.querySelector('.details-state .button');
      if (tryButton) {
        tryButton.addEventListener('click', function (event) {
          event.preventDefault();
          loadDetails();
        });
      }
    }
  }
}

document.addEventListener('DOMContentLoaded', function () {
  setupMobileMenu();
  initAnimations();
  loadDetails();
  document.addEventListener('languagechange', function () {
    const button = document.querySelector('.menu-button');
    if (button) {
      button.setAttribute('aria-label', button.getAttribute('aria-expanded') === 'true'
        ? t('nav.close')
        : t('nav.open'));
    }
    const backToTop = document.querySelector('.back-to-top');
    if (backToTop) backToTop.setAttribute('aria-label', t('common.backToTop'));
  });
  document.addEventListener('languagechange', function () {
    if (!currentDestination) {
      if (currentDetailsState) {
        const state = currentDetailsState;
        renderDetailsState(state.title, state.message, state.linkText, state.linkHref);
      }
      return;
    }
    const savedReviewForm = getReviewFormState();
    renderDetails(currentDestination);
    if (reviewLoadError) {
      renderReviewLoadError();
      renderReviewForm(savedReviewForm);
    } else {
      renderReviewList(currentReviews);
      renderReviewForm(savedReviewForm);
    }
  });
  document.addEventListener('accountrolechange', refreshDetailsAccountRole);
});
