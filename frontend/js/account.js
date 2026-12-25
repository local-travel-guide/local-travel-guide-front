let accountMode = 'login';
let currentAccount = null;
let customerBookings = [];
let accountActionError = null;
let accountActionBusy = false;
let pendingCancelCode = '';
let accountAuthError = null;
let customerBookingsLoadError = null;
let customerPasswordError = null;
let customerPasswordMessageKey = '';

function setupAccountMenu() {
  const button = document.querySelector('.menu-button');
  const menu = document.querySelector('.nav-menu');
  if (!button || !menu) return;
  button.addEventListener('click', function () {
    const open = menu.classList.toggle('is-open');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    button.setAttribute('aria-label', t(open ? 'nav.close' : 'nav.open'));
  });
}

function setAccountMessage(message, isError) {
  const element = document.getElementById('account-auth-message');
  accountAuthError = isError ? message : null;
  element.textContent = isError ? translateError(message) : (message || '');
  element.classList.toggle('is-error', Boolean(isError));
}

function setAccountMode(mode) {
  accountMode = mode;
  const guideLogin = new URLSearchParams(window.location.search).get('role') === 'guide';
  document.getElementById('account-login-form').hidden = mode !== 'login';
  document.getElementById('account-register-form').hidden = mode !== 'register' || guideLogin;
  document.getElementById('account-show-login').classList.toggle('is-selected', mode === 'login');
  document.getElementById('account-show-register').classList.toggle('is-selected', mode === 'register');
  document.getElementById('account-auth-tabs').hidden = guideLogin;
  document.getElementById('account-guide-note').hidden = !guideLogin;
  document.getElementById('guide-sign-in-link').hidden = guideLogin;
  const intro = document.getElementById('account-intro');
  intro.hidden = guideLogin;
  document.getElementById('account-title').textContent =
    t(guideLogin ? 'auth.guideSignIn' : 'auth.title');
  document.title = t(guideLogin ? 'auth.guideSignIn' : 'auth.title');
}

function safeReturnTarget() {
  const requested = new URLSearchParams(window.location.search).get('return');
  if (!requested) return '';
  try {
    const target = new URL(requested, window.location.href);
    if (target.protocol !== window.location.protocol ||
        target.origin !== window.location.origin ||
        !/\/(destination|province|booking)\.html$/.test(target.pathname)) {
      return '';
    }
    return target.pathname + target.search + target.hash;
  } catch (error) {
    return '';
  }
}

async function afterAccountSignIn(account) {
  if (account.role === 'guide') {
    window.location.href = 'guide.html';
    return;
  }
  const returnTarget = safeReturnTarget();
  const mustChangePassword = Boolean(account.must_change_password);
  if (returnTarget && !mustChangePassword) {
    window.location.href = returnTarget;
    return;
  }
  currentAccount = account;
  document.getElementById('account-auth').hidden = true;
  document.getElementById('customer-dashboard').hidden = false;
  document.getElementById('customer-bookings-panel').hidden = mustChangePassword;
  document.getElementById('customer-password-required').hidden = !mustChangePassword;
  document.getElementById('customer-dashboard-title').textContent =
    t('auth.welcome', { name: account.display_name });
  if (!mustChangePassword) await loadCustomerBookings();
}

async function handleAccountLogin(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const button = document.getElementById('account-login-button');
  button.disabled = true;
  setAccountMessage('', false);
  try {
    const result = await loginAccount({
      email: form.elements.email.value,
      password: form.elements.password.value
    });
    form.reset();
    await afterAccountSignIn(result.account);
  } catch (error) {
    setAccountMessage(error, true);
  } finally {
    button.disabled = false;
  }
}

async function handleAccountRegistration(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const button = document.getElementById('account-register-button');
  button.disabled = true;
  setAccountMessage('', false);
  try {
    const result = await registerCustomer({
      display_name: form.elements.display_name.value,
      customer_phone: form.elements.customer_phone.value,
      email: form.elements.email.value,
      password: form.elements.password.value
    });
    form.reset();
    await afterAccountSignIn(result.account);
  } catch (error) {
    setAccountMessage(error, true);
  } finally {
    button.disabled = false;
  }
}

function accountBookingCard(booking) {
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
  const details = el('dl');
  [
    ['booking.codeLabel', booking.code],
    ['booking.guideLabel', pick(booking, 'guide_name')],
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

  if (accountActionError && pendingCancelCode === booking.code) {
    card.append(el('p', {
      class: 'account-message is-error',
      text: translateError(accountActionError),
      attrs: { role: 'alert' }
    }));
  }
  if (booking.status !== 'cancelled') {
    const actions = el('div', { class: 'account-booking-actions' });
    if (pendingCancelCode === booking.code) {
      const confirm = el('button', {
        class: 'button button-danger',
        text: t(accountActionBusy ? 'booking.cancelling' : 'auth.confirmCancel'),
        attrs: { type: 'button' }
      });
      confirm.disabled = accountActionBusy;
      confirm.addEventListener('click', function () {
        cancelCustomerBooking(booking.code);
      });
      const keep = el('button', {
        class: 'button button-secondary',
        text: t('auth.keepRequest'),
        attrs: { type: 'button' }
      });
      keep.addEventListener('click', function () {
        pendingCancelCode = '';
        accountActionError = null;
        renderCustomerBookings();
      });
      actions.append(confirm, keep);
    } else {
      const cancel = el('button', {
        class: 'button button-ghost',
        text: t('auth.cancelRequest'),
        attrs: { type: 'button' }
      });
      cancel.addEventListener('click', function () {
        pendingCancelCode = booking.code;
        accountActionError = null;
        renderCustomerBookings();
      });
      actions.append(cancel);
    }
    card.append(actions);
  }
  return card;
}

function renderCustomerBookings() {
  const container = document.getElementById('customer-bookings');
  if (!container) return;
  container.replaceChildren();
  if (customerBookingsLoadError) {
    container.append(el('p', {
      class: 'account-message is-error',
      text: translateError(customerBookingsLoadError),
      attrs: { role: 'alert' }
    }), el('button', {
      class: 'button button-secondary',
      text: t('common.retry'),
      attrs: { type: 'button' }
    }));
    container.querySelector('button').addEventListener('click', loadCustomerBookings);
  } else if (accountActionBusy && !pendingCancelCode) {
    container.append(el('p', { text: t('common.loading'), attrs: { role: 'status' } }));
  } else if (customerBookings.length === 0) {
    container.append(el('p', { text: t('auth.noBookings') }));
  } else {
    customerBookings.forEach(function (booking) {
      container.append(accountBookingCard(booking));
    });
  }
}

async function loadCustomerBookings() {
  const container = document.getElementById('customer-bookings');
  customerBookingsLoadError = null;
  container.replaceChildren(el('p', {
    text: t('common.loading'),
    attrs: { role: 'status', 'aria-live': 'polite' }
  }));
  try {
    customerBookings = await getMyBookings();
  } catch (error) {
    customerBookingsLoadError = error;
    renderCustomerBookings();
    return;
  }
  renderCustomerBookings();
}

async function cancelCustomerBooking(code) {
  if (accountActionBusy) return;
  accountActionBusy = true;
  accountActionError = null;
  renderCustomerBookings();
  try {
    const updated = await cancelMyBooking(code);
    customerBookings = customerBookings.map(function (booking) {
      return booking.code === code ? updated : booking;
    });
    pendingCancelCode = '';
  } catch (error) {
    accountActionError = error;
  } finally {
    accountActionBusy = false;
    renderCustomerBookings();
  }
}

async function signOutCustomer() {
  let signOutError = null;
  try {
    await logoutAccount();
  } catch (error) {
    signOutError = error;
  }
  currentAccount = null;
  customerBookings = [];
  document.getElementById('customer-dashboard').hidden = true;
  document.getElementById('account-auth').hidden = false;
  if (signOutError) setAccountMessage(signOutError, true);
  else setAccountMessage('', false);
  setAccountMode('login');
}

async function changeCustomerPassword(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const message = document.getElementById('customer-password-message');
  message.textContent = '';
  customerPasswordError = null;
  customerPasswordMessageKey = '';
  try {
    await changeAccountPassword({
      current_password: form.elements.current_password.value,
      new_password: form.elements.new_password.value
    });
    form.reset();
    if (currentAccount && currentAccount.must_change_password) {
      currentAccount.must_change_password = false;
      document.getElementById('customer-password-required').hidden = true;
      document.getElementById('customer-bookings-panel').hidden = false;
      await loadCustomerBookings();
    }
    message.textContent = t('auth.passwordChanged');
    message.classList.remove('is-error');
    customerPasswordMessageKey = 'auth.passwordChanged';
  } catch (error) {
    message.textContent = translateError(error);
    message.classList.add('is-error');
    customerPasswordError = error;
  }
}

document.addEventListener('DOMContentLoaded', async function () {
  setupAccountMenu();
  initAnimations();
  const guideLogin = new URLSearchParams(window.location.search).get('role') === 'guide';
  setAccountMode(new URLSearchParams(window.location.search).get('mode') === 'register'
    ? 'register'
    : 'login');
  if (guideLogin) {
    document.getElementById('account-title').textContent = t('auth.guideSignIn');
  }

  document.getElementById('account-show-login').addEventListener('click', function () {
    setAccountMode('login');
  });
  document.getElementById('account-show-register').addEventListener('click', function () {
    setAccountMode('register');
  });
  document.getElementById('account-login-form').addEventListener('submit', handleAccountLogin);
  document.getElementById('account-register-form').addEventListener('submit', handleAccountRegistration);
  document.getElementById('account-sign-out').addEventListener('click', signOutCustomer);
  document.getElementById('customer-password-form').addEventListener('submit', changeCustomerPassword);

  if (getAuthToken()) {
    try {
      const account = await getCurrentAccount();
      await afterAccountSignIn(account);
    } catch (error) {
      setAuthToken('');
      setAccountMessage(error, true);
    }
  }
  document.addEventListener('languagechange', function () {
    const menuButton = document.querySelector('.menu-button');
    if (menuButton) {
      menuButton.setAttribute('aria-label',
        menuButton.getAttribute('aria-expanded') === 'true' ? t('nav.close') : t('nav.open'));
    }
    const guideLogin = new URLSearchParams(window.location.search).get('role') === 'guide';
    document.title = t(guideLogin ? 'auth.guideSignIn' : 'auth.title');
    setAccountMode(accountMode);
    if (currentAccount) {
      document.getElementById('customer-dashboard-title').textContent =
        t('auth.welcome', { name: currentAccount.display_name });
      renderCustomerBookings();
    }
    if (accountAuthError) setAccountMessage(accountAuthError, true);
    if (customerPasswordError) {
      document.getElementById('customer-password-message').textContent =
        translateError(customerPasswordError);
    } else if (customerPasswordMessageKey) {
      document.getElementById('customer-password-message').textContent =
        t(customerPasswordMessageKey);
    }
  });
});
