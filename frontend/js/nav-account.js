let accountNavAccount = null;
let accountNavRequestSequence = 0;
let accountNavResolved = false;

function getAccountNavigationState() {
  return {
    account: accountNavAccount,
    resolved: accountNavResolved
  };
}

function publishAccountNavigation(account, signedIn) {
  accountNavAccount = account;
  accountNavResolved = true;
  renderAccountNavigation(account, signedIn);
  document.dispatchEvent(new CustomEvent('accountrolechange', {
    detail: { account: account, signedIn: signedIn }
  }));
}

function renderAccountNavigation(account, signedIn) {
  const guideSignedIn = Boolean(signedIn && account && account.role === 'guide');
  document.querySelectorAll('[data-account-nav]').forEach(function (link) {
    const avatar = link.querySelector('[data-account-avatar]');
    const label = link.querySelector('[data-account-label]');
    if (!avatar || !label) return;

    label.removeAttribute('data-i18n');
    link.classList.toggle('is-sign-in', !signedIn);
    link.classList.toggle('is-profile', Boolean(signedIn));
    link.classList.toggle('is-guide-profile', guideSignedIn);
    avatar.hidden = true;

    if (!signedIn) {
      link.href = 'account.html';
      label.textContent = t('nav.signIn');
      link.removeAttribute('aria-label');
      link.removeAttribute('title');
      return;
    }

    const displayName = account && typeof account.display_name === 'string'
      ? account.display_name.trim()
      : '';
    link.href = account && account.role === 'guide' ? 'guide.html' : 'account.html';
    if (!displayName) {
      label.textContent = t('nav.profile');
      link.setAttribute('aria-label', t('nav.profile'));
      link.title = t('nav.profile');
      return;
    }

    avatar.textContent = Array.from(displayName)[0] || '?';
    avatar.hidden = false;
    label.textContent = displayName;
    const profileLabel = t('nav.profileFor', { name: displayName });
    link.setAttribute('aria-label', profileLabel);
    link.title = profileLabel;
  });

  document.querySelectorAll('.nav-menu a[data-i18n="nav.booking"]').forEach(function (link) {
    link.href = guideSignedIn ? 'guide.html' : 'booking.html';
    link.textContent = t(guideSignedIn ? 'guidePortal.title' : 'nav.booking');
    link.classList.toggle('is-guide-nav', guideSignedIn);
    if (guideSignedIn && window.location.pathname.endsWith('/guide.html')) {
      link.setAttribute('aria-current', 'page');
    } else if (!guideSignedIn && window.location.pathname.endsWith('/booking.html')) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  document.querySelectorAll('.favorite-nav').forEach(function (item) {
    item.classList.toggle('is-guide-hidden', guideSignedIn);
  });
}

async function syncAccountNavigation(event) {
  const requestSequence = ++accountNavRequestSequence;
  const token = getAuthToken();
  if (!token) {
    publishAccountNavigation(null, false);
    return;
  }

  const suppliedAccount = event && event.detail && event.detail.account;
  if (suppliedAccount) {
    publishAccountNavigation(suppliedAccount, true);
    return;
  }

  renderAccountNavigation(accountNavAccount, true);
  try {
    const account = await getCurrentAccount();
    if (requestSequence !== accountNavRequestSequence) return;
    publishAccountNavigation(account, true);
  } catch (error) {
    if (requestSequence !== accountNavRequestSequence) return;
    if (error.status === 401) {
      setAuthToken('');
      return;
    }
    publishAccountNavigation(null, true);
    if (!window.location.pathname.endsWith('/account.html')) {
      showToast(translateError(error), 'error');
    }
  }
}

document.addEventListener('DOMContentLoaded', function () {
  document.addEventListener('authstatechange', syncAccountNavigation);
  document.addEventListener('languagechange', function () {
    renderAccountNavigation(accountNavAccount, Boolean(getAuthToken()));
  });
  syncAccountNavigation();
});
