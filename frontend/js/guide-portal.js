let guideAccount = null;
let guideBookings = [];
let guideStatusError = null;
let guideBusyCode = '';
let guideErrorBookingCode = '';
let guidePasswordError = null;
let guidePasswordMessageKey = '';

function renderGuidePasswordMessage() {
  const message = document.getElementById('guide-password-message');
  if (!message) return;
  message.textContent = guidePasswordError
    ? translateError(guidePasswordError)
    : guidePasswordMessageKey
      ? t(guidePasswordMessageKey)
      : '';
  message.classList.toggle('is-error', Boolean(guidePasswordError));
}

function setupGuideMenu() {
  const button = document.querySelector('.menu-button');
  const menu = document.querySelector('.nav-menu');
  if (!button || !menu) return;
  button.addEventListener('click', function () {
    const open = menu.classList.toggle('is-open');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    button.setAttribute('aria-label', t(open ? 'nav.close' : 'nav.open'));
  });
}

function renderGuideBookings() {
  const container = document.getElementById('guide-bookings');
  if (!container) return;
  container.replaceChildren();
  if (guideStatusError && !guideErrorBookingCode) {
    container.append(el('p', {
      class: 'account-message is-error',
      text: translateError(guideStatusError),
      attrs: { role: 'alert' }
    }), el('button', {
      class: 'button button-secondary',
      text: t('common.retry'),
      attrs: { type: 'button' }
    }));
    container.querySelector('button').addEventListener('click', loadGuideBookings);
    return;
  }
  if (!guideBookings.length) {
    container.append(el('p', { text: t('guidePortal.noRequests') }));
    return;
  }

  guideBookings.forEach(function (booking) {
    const card = el('article', { class: 'account-booking-card' });
    const heading = el('div', { class: 'account-booking-heading' });
    heading.append(
      el('h3', { text: pick(booking, 'destination_name') }),
      el('span', {
        class: 'account-status' +
          (booking.status === 'confirmed'
            ? ' is-confirmed'
            : booking.status === 'cancelled'
              ? ' is-cancelled'
              : ''),
        text: t('booking.status.' + booking.status)
      })
    );
    card.append(heading);
    const customer = el('div', { class: 'guide-request-customer' });
    customer.append(
      el('strong', { text: t('guidePortal.customer') + ': ' + booking.customer_name }),
      el('span', { text: t('guidePortal.contact') + ': ' + booking.customer_phone })
    );
    if (booking.customer_email) {
      customer.append(el('span', { text: booking.customer_email }));
    }
    card.append(customer);
    const details = el('dl');
    [
      ['booking.codeLabel', booking.code],
      ['booking.dateLabel', formatBookingDateRange(booking.start_date, booking.end_date)],
      ['booking.sessionLabel', t('session.' + booking.session)],
      ['booking.groupSize', formatNumber(Number(booking.group_size))],
      ['booking.totalLabel', formatMoney(booking.total_price)]
    ].forEach(function (item) {
      details.append(el('div', {},
        el('dt', { text: t(item[0]) }),
        el('dd', { text: item[1] })
      ));
    });
    card.append(details);
    if (guideStatusError && guideErrorBookingCode === booking.code) {
      card.append(el('p', {
        class: 'account-message is-error',
        text: translateError(guideStatusError),
        attrs: { role: 'alert' }
      }));
    }
    if (booking.status === 'pending') {
      const actions = el('div', { class: 'account-booking-actions' });
      [
        ['confirmed', 'guidePortal.accept', 'button'],
        ['cancelled', 'guidePortal.decline', 'button button-secondary']
      ].forEach(function (action) {
        const button = el('button', {
          class: action[2],
          text: t(guideBusyCode === booking.code ? 'common.loading' : action[1]),
          attrs: { type: 'button' }
        });
        button.disabled = guideBusyCode === booking.code;
        button.addEventListener('click', function () {
          updateGuideRequest(booking.code, action[0]);
        });
        actions.append(button);
      });
      card.append(actions);
    }
    container.append(card);
  });
}

async function loadGuideBookings() {
  const container = document.getElementById('guide-bookings');
  guideStatusError = null;
  guideErrorBookingCode = '';
  container.replaceChildren(el('p', {
    text: t('common.loading'),
    attrs: { role: 'status', 'aria-live': 'polite' }
  }));
  try {
    guideBookings = await getGuideBookings();
    guideStatusError = null;
  } catch (error) {
    guideStatusError = error;
    guideErrorBookingCode = '';
  }
  renderGuideBookings();
}

async function updateGuideRequest(code, status) {
  if (guideBusyCode) return;
  guideBusyCode = code;
  guideStatusError = null;
  guideErrorBookingCode = '';
  renderGuideBookings();
  try {
    const updated = await updateGuideBookingStatus(code, status);
    guideBookings = guideBookings.map(function (booking) {
      return booking.code === code ? updated : booking;
    });
  } catch (error) {
    guideStatusError = error;
    guideErrorBookingCode = code;
  } finally {
    guideBusyCode = '';
    renderGuideBookings();
  }
}

async function changeGuidePassword(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  guidePasswordError = null;
  guidePasswordMessageKey = '';
  renderGuidePasswordMessage();
  try {
    await changeAccountPassword({
      current_password: form.elements.current_password.value,
      new_password: form.elements.new_password.value
    });
    form.reset();
    form.hidden = true;
    document.getElementById('guide-request-panel').hidden = false;
    guidePasswordMessageKey = 'guidePortal.passwordSaved';
    renderGuidePasswordMessage();
    await loadGuideBookings();
  } catch (error) {
    guidePasswordError = error;
    renderGuidePasswordMessage();
  }
}

async function signOutGuide() {
  try {
    await logoutAccount();
  } catch (error) {
    guideStatusError = error;
  }
  window.location.href = 'account.html?role=guide';
}

document.addEventListener('DOMContentLoaded', async function () {
  setupGuideMenu();
  initAnimations();
  document.getElementById('guide-password-form').addEventListener('submit', changeGuidePassword);
  document.getElementById('guide-sign-out').addEventListener('click', signOutGuide);
  document.addEventListener('languagechange', function () {
    const menuButton = document.querySelector('.menu-button');
    if (menuButton) {
      menuButton.setAttribute('aria-label',
        menuButton.getAttribute('aria-expanded') === 'true' ? t('nav.close') : t('nav.open'));
    }
    document.title = t('guidePortal.title');
    if (guideAccount) {
      document.getElementById('guide-workspace-title').textContent =
        t('auth.welcome', { name: guideAccount.display_name });
      renderGuideBookings();
    }
    renderGuidePasswordMessage();
  });
  if (!getAuthToken()) {
    document.getElementById('guide-login-required').hidden = false;
    return;
  }
  try {
    guideAccount = await getCurrentAccount();
    if (guideAccount.role !== 'guide') {
      window.location.href = 'account.html';
      return;
    }
    document.getElementById('guide-workspace').hidden = false;
    document.getElementById('guide-workspace-title').textContent =
      t('auth.welcome', { name: guideAccount.display_name });
    if (guideAccount.must_change_password) {
      document.getElementById('guide-password-form').hidden = false;
      return;
    }
    document.getElementById('guide-request-panel').hidden = false;
    await loadGuideBookings();
  } catch (error) {
    setAuthToken('');
    document.getElementById('guide-login-required').hidden = false;
  }
});
