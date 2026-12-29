let lookedUpBooking = null;
let bookingLookupError = null;
let bookingLookupLoading = false;
let bookingCancelError = null;
let bookingCancelLoading = false;
let bookingCancelConfirmation = false;
let customerBookings = [];
let customerBookingsError = null;
let customerBookingsLoading = false;
let customerBookingCancelCode = '';
let customerBookingCancelError = null;
let customerBookingCancelErrorCode = '';
let customerBookingCancelLoading = false;
let bookingSignInMessageKey = '';

function setupBookingMobileMenu() {
  const button = document.querySelector('.menu-button');
  const menu = document.querySelector('.nav-menu');
  if (!button || !menu) return;
  button.addEventListener('click', function () {
    const open = menu.classList.toggle('is-open');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    button.setAttribute('aria-label', t(open ? 'nav.close' : 'nav.open'));
  });
}

function renderBookingLookupResult() {
  const container = document.getElementById('booking-lookup-result');
  container.replaceChildren();
  if (bookingLookupLoading) {
    container.append(el('div', {
      class: 'booking-lookup-loading',
      text: t('booking.loadingBooking'),
      attrs: { role: 'status', 'aria-live': 'polite' }
    }));
    return;
  }
  if (!lookedUpBooking) return;

  const booking = lookedUpBooking;
  const card = el('article', {
    class: 'booking-result-card',
    attrs: { 'aria-labelledby': 'booking-result-heading' }
  });
  const title = el('h2', {
    text: t('booking.resultTitle'),
    attrs: { id: 'booking-result-heading' }
  });
  card.append(title, renderBookingStatusTimeline(booking.status));

  const guideName = getLang() === 'km' && booking.guide_name_km
    ? booking.guide_name_km
    : booking.guide_name;
  const placeName = getLang() === 'km' && booking.destination_name_km
    ? booking.destination_name_km
    : booking.destination_name;
  const provinceName = getLang() === 'km' && booking.province_name_km
    ? booking.province_name_km
    : booking.province_name;
  const summary = el('dl', { class: 'booking-result-summary' });
  [
    ['booking.codeLabel', booking.code],
    ['booking.guideLabel', guideName],
    ['booking.placeLabel', placeName],
    ['booking.provinceLabel', provinceName],
    ['booking.dateLabel', formatBookingDateRange(booking.start_date, booking.end_date)],
    ['booking.sessionLabel', t('session.' + booking.session)],
    ['booking.daysLabel', formatNumber(Number(booking.days))],
    ['booking.groupSize', formatNumber(Number(booking.group_size))],
    ['booking.totalLabel', formatMoney(booking.total_price)],
    ['booking.statusLabel', t('booking.status.' + booking.status)]
  ].forEach(function (item) {
    summary.append(el('div', {},
      el('dt', { text: t(item[0]) }),
      el('dd', { text: item[1] })
    ));
  });
  card.append(summary);

  if (bookingCancelError) {
    card.append(el('p', {
      class: 'booking-error-summary',
      text: translateError(bookingCancelError),
      attrs: { role: 'alert' }
    }));
  }

  if (bookingCancelConfirmation) {
    const confirmation = el('div', {
      class: 'booking-cancel-confirmation',
      attrs: { 'aria-live': 'polite' }
    });
    confirmation.append(
      el('p', { text: t('booking.cancelPrompt') })
    );
    const actions = el('div', { class: 'booking-actions' });
    const keep = el('button', {
      class: 'button button-secondary',
      text: t('booking.keepBooking'),
      attrs: { type: 'button' }
    });
    keep.addEventListener('click', function () {
      bookingCancelConfirmation = false;
      renderBookingLookupResult();
    });
    const cancel = el('button', {
      class: 'button button-danger',
      text: t(bookingCancelLoading ? 'booking.cancelling' : 'booking.confirmCancel'),
      attrs: { type: 'button' }
    });
    cancel.disabled = bookingCancelLoading;
    cancel.addEventListener('click', cancelLookedUpBooking);
    actions.append(keep, cancel);
    confirmation.append(actions);
    card.append(confirmation);
  } else if (booking.status !== 'cancelled') {
    const cancel = el('button', {
      class: 'button button-danger',
      text: t('booking.cancelBooking'),
      attrs: { type: 'button' }
    });
    cancel.addEventListener('click', function () {
      bookingCancelConfirmation = true;
      bookingCancelError = null;
      renderBookingLookupResult();
    });
    card.append(cancel);
  }

  card.append(
    el('p', { class: 'booking-contact-note', text: t('booking.directPayment') }),
    el('p', {
      class: 'booking-disclaimer',
      text: t('booking.feeDisclaimer')
    })
  );
  const destinationLink = el('a', {
    class: 'button button-secondary',
    text: t('booking.backToPlace'),
    attrs: {
      href: 'destination.html?id=' + encodeURIComponent(booking.destination_id)
    }
  });
  card.append(destinationLink);
  container.append(card);
}

function renderBookingStatusTimeline(status) {
  const timeline = el('ol', {
    class: 'booking-timeline',
    attrs: { 'aria-label': t('booking.statusTimeline') }
  });
  const entries = [
    { status: 'pending', label: 'booking.status.pending' },
    status === 'cancelled'
      ? { status: 'cancelled', label: 'booking.status.cancelled' }
      : { status: 'confirmed', label: 'booking.status.confirmed' }
  ];
  entries.forEach(function (entry) {
    const active = status === entry.status;
    const complete = status !== 'pending' && entry.status === 'pending';
    const item = el('li', {
      class: 'booking-timeline-item' +
        (active ? ' is-current' : '') +
        (complete ? ' is-complete' : ''),
      attrs: active ? { 'aria-current': 'step' } : {}
    });
    item.append(
      el('span', { class: 'booking-timeline-dot', attrs: { 'aria-hidden': 'true' } }),
      el('span', { text: t(entry.label) })
    );
    timeline.append(item);
  });
  return timeline;
}

function localizedBookingName(booking, field) {
  const khmerField = field + '_km';
  return getLang() === 'km' && booking[khmerField]
    ? booking[khmerField]
    : booking[field];
}

function renderCustomerBookingList() {
  const container = document.getElementById('booking-account-list');
  container.replaceChildren();

  if (customerBookingsLoading) {
    container.append(el('p', {
      class: 'booking-lookup-loading',
      text: t('common.loading'),
      attrs: { role: 'status' }
    }));
    return;
  }
  if (customerBookingsError) {
    const error = el('p', {
      class: 'booking-error-summary',
      text: translateError(customerBookingsError),
      attrs: { role: 'alert' }
    });
    const retry = el('button', {
      class: 'button button-secondary',
      text: t('common.retry'),
      attrs: { type: 'button' }
    });
    retry.addEventListener('click', loadCustomerBookingList);
    container.append(error, retry);
    return;
  }
  if (customerBookings.length === 0) {
    container.append(el('p', {
      class: 'booking-account-empty',
      text: t('booking.accountListEmpty')
    }));
    return;
  }

  customerBookings.forEach(function (booking) {
    const card = el('article', { class: 'booking-history-card' });
    const heading = el('div', { class: 'booking-history-heading' });
    heading.append(
      el('h3', { text: localizedBookingName(booking, 'destination_name') }),
      el('span', {
        class: 'booking-history-status booking-history-status--' + booking.status,
        text: t('booking.status.' + booking.status)
      })
    );
    const summary = el('dl', { class: 'booking-result-summary' });
    [
      ['booking.codeLabel', booking.code],
      ['booking.guideLabel', localizedBookingName(booking, 'guide_name')],
      ['booking.provinceLabel', localizedBookingName(booking, 'province_name')],
      ['booking.dateLabel', formatBookingDateRange(booking.start_date, booking.end_date)],
      ['booking.sessionLabel', t('session.' + booking.session)],
      ['booking.groupSize', formatNumber(Number(booking.group_size))],
      ['booking.totalLabel', formatMoney(booking.total_price)]
    ].forEach(function (item) {
      summary.append(el('div', {},
        el('dt', { text: t(item[0]) }),
        el('dd', { text: item[1] })
      ));
    });
    card.append(heading, summary);

    if (customerBookingCancelErrorCode === booking.code && customerBookingCancelError) {
      card.append(el('p', {
        class: 'booking-error-summary',
        text: translateError(customerBookingCancelError),
        attrs: { role: 'alert' }
      }));
    }

    if (customerBookingCancelCode === booking.code) {
      const actions = el('div', { class: 'booking-actions' });
      const keep = el('button', {
        class: 'button button-secondary',
        text: t('booking.keepBooking'),
        attrs: { type: 'button' }
      });
      keep.addEventListener('click', function () {
        customerBookingCancelCode = '';
        customerBookingCancelError = null;
        customerBookingCancelErrorCode = '';
        renderCustomerBookingList();
      });
      const confirm = el('button', {
        class: 'button button-danger',
        text: t(customerBookingCancelLoading ? 'booking.cancelling' : 'booking.confirmCancel'),
        attrs: { type: 'button' }
      });
      confirm.disabled = customerBookingCancelLoading;
      confirm.addEventListener('click', function () {
        cancelCustomerBooking(booking.code);
      });
      actions.append(keep, confirm);
      card.append(el('p', {
        class: 'booking-cancel-prompt',
        text: t('booking.cancelPrompt')
      }), actions);
    } else if (booking.status !== 'cancelled') {
      const cancel = el('button', {
        class: 'button button-danger',
        text: t('booking.cancelBooking'),
        attrs: { type: 'button' }
      });
      cancel.addEventListener('click', function () {
        customerBookingCancelCode = booking.code;
        customerBookingCancelError = null;
        customerBookingCancelErrorCode = '';
        renderCustomerBookingList();
      });
      card.append(cancel);
    }

    container.append(card);
  });
}

async function loadCustomerBookingList() {
  if (customerBookingsLoading) return;
  customerBookingsLoading = true;
  customerBookingsError = null;
  renderCustomerBookingList();
  try {
    customerBookings = await getMyBookings();
  } catch (error) {
    customerBookingsError = error;
    if (error.code === 'AUTH_REQUIRED') {
      setAuthToken('');
      showBookingSignIn('auth.signInRequired');
    } else if (error.code === 'PASSWORD_CHANGE_REQUIRED') {
      showBookingSignIn('auth.passwordChangeRequired');
    }
  } finally {
    customerBookingsLoading = false;
    renderCustomerBookingList();
  }
}

async function cancelCustomerBooking(code) {
  if (customerBookingCancelLoading) return;
  customerBookingCancelLoading = true;
  customerBookingCancelError = null;
  customerBookingCancelErrorCode = '';
  renderCustomerBookingList();
  try {
    const updated = await cancelMyBooking(code);
    customerBookings = customerBookings.map(function (booking) {
      return booking.code === code ? updated : booking;
    });
    customerBookingCancelCode = '';
  } catch (error) {
    customerBookingCancelError = error;
    customerBookingCancelErrorCode = code;
  } finally {
    customerBookingCancelLoading = false;
    renderCustomerBookingList();
  }
}

function showBookingSignIn(messageKey, queryCode) {
  bookingSignInMessageKey = messageKey;
  document.getElementById('booking-lookup-form').hidden = true;
  document.getElementById('booking-account-section').hidden = true;
  document.getElementById('booking-sign-in-needed').hidden = false;
  document.getElementById('booking-sign-in-message').textContent = t(messageKey);
  const returnTo = 'booking.html' +
    (queryCode ? '?code=' + encodeURIComponent(queryCode) : '');
  document.getElementById('booking-sign-in-link').href =
    'account.html?return=' + encodeURIComponent(returnTo);
}

async function initializeBookingPage(queryCode) {
  const form = document.getElementById('booking-lookup-form');
  form.hidden = true;
  document.getElementById('booking-account-section').hidden = true;
  document.getElementById('booking-sign-in-needed').hidden = true;

  if (!getAuthToken()) {
    showBookingSignIn('auth.signInRequired', queryCode);
    return;
  }

  try {
    const account = await getCurrentAccount();
    if (account.role === 'guide') {
      window.location.replace('guide.html');
      return;
    }
    if (account.role !== 'customer') {
      showBookingSignIn('auth.signInRequired', queryCode);
      return;
    }
    if (account.must_change_password) {
      showBookingSignIn('auth.passwordChangeRequired', queryCode);
      return;
    }
    document.getElementById('booking-sign-in-needed').hidden = true;
    form.hidden = false;
    document.getElementById('booking-account-section').hidden = false;
    await loadCustomerBookingList();
    if (queryCode) {
      document.getElementById('booking-code-input').value = queryCode;
      await lookupBooking(queryCode);
    }
  } catch (error) {
    setAuthToken('');
    showBookingSignIn('auth.signInRequired', queryCode);
  }
}

async function lookupBooking(code) {
  if (bookingLookupLoading) return;
  bookingLookupLoading = true;
  bookingLookupError = null;
  lookedUpBooking = null;
  const bookingCode = code.trim();
  document.getElementById('booking-code-input').value = bookingCode;
  document.getElementById('booking-lookup-error').textContent = '';
  const button = document.getElementById('booking-lookup-button');
  button.disabled = true;
  button.textContent = t('booking.searching');
  renderBookingLookupResult();
  try {
    lookedUpBooking = await getBooking(bookingCode);
    bookingCancelConfirmation = false;
    bookingCancelError = null;
  } catch (error) {
    bookingLookupError = error;
    document.getElementById('booking-lookup-error').textContent = translateError(error);
  } finally {
    bookingLookupLoading = false;
    button.disabled = false;
    button.textContent = t('booking.lookupButton');
    renderBookingLookupResult();
  }
}

async function cancelLookedUpBooking() {
  if (!lookedUpBooking || bookingCancelLoading) return;
  bookingCancelLoading = true;
  bookingCancelError = null;
  renderBookingLookupResult();
  try {
    lookedUpBooking = await cancelBooking(lookedUpBooking.code);
    bookingCancelConfirmation = false;
  } catch (error) {
    bookingCancelError = error;
  } finally {
    bookingCancelLoading = false;
    renderBookingLookupResult();
  }
}

document.addEventListener('DOMContentLoaded', function () {
  setupBookingMobileMenu();
  initAnimations();

  const form = document.getElementById('booking-lookup-form');
  const input = document.getElementById('booking-code-input');
  const button = document.getElementById('booking-lookup-button');
  const queryCode = new URLSearchParams(window.location.search).get('code');
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    lookupBooking(input.value);
  });

  document.addEventListener('languagechange', function () {
    const menuButton = document.querySelector('.menu-button');
    menuButton.setAttribute('aria-label',
      menuButton.getAttribute('aria-expanded') === 'true' ? t('nav.close') : t('nav.open'));
    const backToTop = document.querySelector('.back-to-top');
    if (backToTop) backToTop.setAttribute('aria-label', t('common.backToTop'));
    document.title = t('booking.pageTitle');
    button.textContent = t(bookingLookupLoading ? 'booking.searching' : 'booking.lookupButton');
    if (bookingLookupError) {
      document.getElementById('booking-lookup-error').textContent =
        translateError(bookingLookupError);
    }
    if (bookingSignInMessageKey) {
      document.getElementById('booking-sign-in-message').textContent =
        t(bookingSignInMessageKey);
    }
    renderCustomerBookingList();
    renderBookingLookupResult();
  });

  initializeBookingPage(queryCode);
});
