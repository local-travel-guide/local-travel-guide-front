const BOOKING_LANGUAGE_CODES = ['km', 'en', 'zh', 'fr', 'ja', 'ko', 'th', 'vi'];
let destinationBookingState = null;

function createDestinationBookingState(destination) {
  const today = todayInCambodia();
  const params = new URLSearchParams(window.location.search);
  let draft = null;
  try {
    const savedDraft = sessionStorage.getItem('ctg_booking_draft');
    if (savedDraft) {
      const parsedDraft = JSON.parse(savedDraft);
      if (Number(parsedDraft.destinationId) === Number(destination.id)) {
        draft = parsedDraft;
      }
      sessionStorage.removeItem('ctg_booking_draft');
    }
  } catch (error) {
    draft = null;
  }
  const requestedGuide = params.get('guide_id');
  const requestedDate = params.get('date');
  const requestedSession = params.get('session');
  const savedStartDate = draft && draft.startDate;
  const startDate = savedStartDate && isValidBookingIsoDate(savedStartDate) &&
    savedStartDate >= today && savedStartDate <= addDaysToIsoDate(today, 365)
    ? savedStartDate
    : requestedDate && isValidBookingIsoDate(requestedDate) &&
    requestedDate >= today &&
    requestedDate <= addDaysToIsoDate(today, 365)
    ? requestedDate
    : today;
  return {
    destinationId: Number(destination.id),
    step: draft ? 2 : 1,
    startDate: startDate,
    endDate: draft && isValidBookingIsoDate(draft.endDate) ? draft.endDate : startDate,
    multiDay: Boolean(draft && draft.multiDay),
    session: draft && SESSION_CODES.indexOf(draft.session) >= 0
      ? draft.session
      : SESSION_CODES.indexOf(requestedSession) >= 0
        ? requestedSession
      : 'full_day',
    groupSize: draft && Number.isInteger(draft.groupSize) &&
      draft.groupSize >= 1 && draft.groupSize <= 15 ? draft.groupSize : 1,
    guides: [],
    guidesLoading: false,
    guidesError: null,
    guideRequestId: 0,
    needsGuideLoad: Boolean(draft),
    guideController: null,
    selectedGuideId: null,
    preferredGuideId: draft && Number.isSafeInteger(Number(draft.guideId))
      ? Number(draft.guideId)
      : requestedGuide && /^[1-9]\d*$/.test(requestedGuide)
        ? Number(requestedGuide)
      : null,
    guideLanguage: '',
    guideSort: 'name',
    noticeKey: draft ? 'booking.signInReturnNotice' : null,
    account: null,
    note: '',
    errors: {},
    submitError: null,
    validationSummaryKey: null,
    submitting: false,
    booking: null,
    hasScrolledToBooking: false
  };
}

function ensureDestinationBookingState(destination) {
  if (!destinationBookingState ||
      destinationBookingState.destinationId !== Number(destination.id)) {
    destinationBookingState = createDestinationBookingState(destination);
  }
  return destinationBookingState;
}

function renderGuideBookingNotice() {
  const section = el('section', {
    class: 'booking-section booking-guide-notice',
    attrs: {
      id: 'booking',
      'aria-labelledby': 'booking-section-title'
    }
  });
  const container = el('div', { class: 'container booking-container' });
  const heading = el('div', { class: 'booking-section-heading' });
  heading.append(
    el('h2', {
      text: t('booking.guideBlockedTitle'),
      attrs: { id: 'booking-section-title' }
    }),
    el('p', { text: t('booking.guideBlockedText') })
  );
  container.append(
    heading,
    el('a', {
      class: 'button button-secondary',
      text: t('booking.guideWorkspaceLink'),
      attrs: { href: 'guide.html' }
    })
  );
  section.append(container);
  return section;
}

function renderBookingRoleLoading() {
  return el('section', {
    class: 'booking-section',
    attrs: {
      id: 'booking',
      role: 'status',
      'aria-live': 'polite'
    }
  }, el('div', {
    class: 'container booking-container'
  }, el('p', { text: t('common.loading') })));
}

function renderDestinationBooking(destination) {
  const accountState = getAccountNavigationState();
  if (accountState.account && accountState.account.role === 'guide') {
    return renderGuideBookingNotice();
  }
  if (getAuthToken() && !accountState.resolved) {
    return renderBookingRoleLoading();
  }

  const state = ensureDestinationBookingState(destination);
  if (state.needsGuideLoad && !state.guidesLoading) {
    state.needsGuideLoad = false;
    window.setTimeout(loadDestinationGuides, 0);
  }
  const section = el('section', {
    class: 'booking-section',
    attrs: {
      id: 'booking',
      'aria-labelledby': 'booking-section-title'
    }
  });
  const container = el('div', { class: 'container booking-container' });
  const header = el('div', { class: 'booking-section-heading' });
  header.append(
    el('p', { class: 'booking-eyebrow', text: t('booking.eyebrow') }),
    el('h2', {
      text: t('booking.title'),
      attrs: { id: 'booking-section-title' }
    }),
    el('p', { text: t('booking.intro') })
  );
  container.append(header, renderBookingStepper(state.step));
  container.append(el('p', {
    class: 'booking-disclaimer booking-section-disclaimer',
    text: t('booking.feeDisclaimer')
  }));

  if (state.step === 1) {
    container.append(renderBookingDatesStep(state));
  } else if (state.step === 2) {
    container.append(renderBookingGuideStep(state));
  } else if (state.step === 3) {
    container.append(renderBookingDetailsStep(destination, state));
  } else {
    container.append(renderBookingSuccessStep(destination, state));
  }
  section.append(container);

  if (window.location.hash === '#booking' && !state.hasScrolledToBooking) {
    state.hasScrolledToBooking = true;
    window.requestAnimationFrame(function () {
      section.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });
  }
  return section;
}

function refreshDestinationBooking() {
  const current = document.getElementById('booking');
  if (!current || !currentDestination) return;
  current.replaceWith(renderDestinationBooking(currentDestination));
}

function renderBookingStepper(activeStep) {
  const steps = [
    t('booking.step.when'),
    t('booking.step.guide'),
    t('booking.step.details'),
    t('booking.step.done')
  ];
  const list = el('ol', {
    class: 'booking-stepper',
    attrs: { 'aria-label': t('booking.stepperLabel'), 'aria-live': 'polite' }
  });
  steps.forEach(function (label, index) {
    const step = index + 1;
    const item = el('li', {
      class: 'booking-step' + (step === activeStep
        ? ' is-current'
        : step < activeStep
          ? ' is-complete'
          : ''),
      attrs: step === activeStep ? { 'aria-current': 'step' } : {}
    });
    item.append(
      el('span', {
        class: 'booking-step-number',
        text: formatNumber(step),
        attrs: { 'aria-hidden': 'true' }
      }),
      el('span', { text: label })
    );
    list.append(item);
  });
  return list;
}

function renderBookingDatesStep(state) {
  const panel = el('div', {
    class: 'booking-panel',
    attrs: { 'aria-labelledby': 'booking-step-heading' }
  });
  const form = el('form', { class: 'booking-form', attrs: { novalidate: 'novalidate' } });
  const heading = el('h3', {
    text: t('booking.whenHeading'),
    attrs: { id: 'booking-step-heading', tabindex: '-1' }
  });
  const startField = createBookingField(
    'booking-start-date',
    'booking.startDate',
    'date',
    'start_date',
    true
  );
  const startInput = startField.querySelector('input');
  startInput.value = state.startDate;
  startInput.min = todayInCambodia();
  startInput.max = addDaysToIsoDate(todayInCambodia(), 365);

  const sessionGroup = el('fieldset', { class: 'booking-session-field' });
  sessionGroup.append(el('legend', { text: t('booking.sessionLabel') }));
  const sessionOptions = el('div', {
    class: 'booking-session-options',
    attrs: { role: 'group', 'aria-label': t('booking.sessionLabel') }
  });
  const sessionModes = SESSION_CODES.map(function (code) {
    return { mode: code, code: code };
  }).concat([{ mode: 'multi_day', code: 'full_day' }]);
  sessionModes.forEach(function (item) {
    const active = item.mode === 'multi_day'
      ? state.multiDay
      : !state.multiDay && state.session === item.code;
    const button = el('button', {
      class: 'booking-session-option' + (active ? ' is-active' : ''),
      text: t(item.mode === 'multi_day' ? 'booking.multiDay' : 'session.' + item.code),
      attrs: {
        type: 'button',
        'aria-pressed': active ? 'true' : 'false',
        'data-booking-mode': item.mode
      }
    });
    button.addEventListener('click', function () {
      chooseBookingSession(item.mode);
    });
    sessionOptions.append(button);
  });
  sessionGroup.append(sessionOptions);

  const timeHint = el('p', {
    class: 'booking-help',
    text: t('booking.sessionTime.' + (state.multiDay ? 'full_day' : state.session))
  });
  const dateError = el('p', {
    class: 'form-error',
    attrs: { id: 'booking-date-error', 'aria-live': 'polite' }
  });
  if (state.errors.start_date) {
    dateError.textContent = t(state.errors.start_date);
    startInput.setAttribute('aria-invalid', 'true');
    startInput.setAttribute('aria-describedby', 'booking-date-error');
  }

  form.append(heading, startField, sessionGroup, timeHint);
  if (state.multiDay) {
    const endField = createBookingField(
      'booking-end-date',
      'booking.endDate',
      'date',
      'end_date',
      true
    );
    const endInput = endField.querySelector('input');
    endInput.value = state.endDate;
    endInput.min = state.startDate;
    endInput.max = addDaysToIsoDate(state.startDate, 13);
    if (state.errors.end_date) {
      const error = endField.querySelector('.form-error');
      error.textContent = t(state.errors.end_date);
      endInput.setAttribute('aria-invalid', 'true');
      endInput.setAttribute('aria-describedby', 'booking-end-date-error');
    }
    endInput.addEventListener('change', function () {
      state.endDate = endInput.value || state.startDate;
      delete state.errors.end_date;
      endInput.removeAttribute('aria-invalid');
      const endError = endField.querySelector('.form-error');
      if (endError) endError.textContent = '';
      clearSelectedBookingGuide();
    });
    form.append(endField);
  }
  form.append(dateError);

  const groupField = el('div', { class: 'booking-group-field' });
  groupField.append(el('span', {
    class: 'booking-field-label',
    text: t('booking.groupSize')
  }));
  const groupControl = el('div', {
    class: 'booking-group-control',
    attrs: { role: 'group', 'aria-label': t('booking.groupSize') }
  });
  const decrement = el('button', {
    class: 'booking-stepper-button',
    text: '−',
    attrs: {
      type: 'button',
      'aria-label': t('booking.decreaseGroup')
    }
  });
  decrement.disabled = state.groupSize <= 1;
  decrement.addEventListener('click', function () {
    state.groupSize = Math.max(1, state.groupSize - 1);
    state.errors = {};
    refreshDestinationBooking();
  });
  const count = el('output', {
    class: 'booking-group-count',
    text: formatNumber(state.groupSize),
    attrs: { 'aria-live': 'polite' }
  });
  const increment = el('button', {
    class: 'booking-stepper-button',
    text: '+',
    attrs: {
      type: 'button',
      'aria-label': t('booking.increaseGroup')
    }
  });
  increment.disabled = state.groupSize >= 15;
  increment.addEventListener('click', function () {
    state.groupSize = Math.min(15, state.groupSize + 1);
    state.errors = {};
    refreshDestinationBooking();
  });
  groupControl.append(decrement, count, increment);
  groupField.append(groupControl);
  if (state.errors.group_size) {
    groupField.append(el('p', {
      class: 'form-error',
      text: t(state.errors.group_size)
    }));
  }
  form.append(groupField);

  const actions = el('div', { class: 'booking-actions booking-actions--end' });
  const next = el('button', {
    class: 'button button-coral',
    text: t('booking.findGuides'),
    attrs: { type: 'submit' }
  });
  actions.append(next);
  form.append(actions);
  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!validateBookingDates(state)) {
      refreshDestinationBooking();
      focusBookingError();
      return;
    }
    state.step = 2;
    state.errors = {};
    state.submitError = null;
    await loadDestinationGuides();
  });
  startInput.addEventListener('change', function () {
    state.startDate = startInput.value;
    if (!state.startDate) return;
    state.errors = {};
    startInput.removeAttribute('aria-invalid');
    startInput.removeAttribute('aria-describedby');
    dateError.textContent = '';
    if (state.endDate < state.startDate) state.endDate = state.startDate;
    if (state.endDate > addDaysToIsoDate(state.startDate, 13)) {
      state.endDate = addDaysToIsoDate(state.startDate, 13);
    }
    const endDateInput = document.getElementById('booking-end-date');
    if (endDateInput) {
      endDateInput.min = state.startDate;
      endDateInput.max = addDaysToIsoDate(state.startDate, 13);
      endDateInput.value = state.endDate;
      endDateInput.removeAttribute('aria-invalid');
      endDateInput.removeAttribute('aria-describedby');
      const endDateError = endDateInput.parentElement.querySelector('.form-error');
      if (endDateError) endDateError.textContent = '';
    }
    clearSelectedBookingGuide();
  });
  panel.append(form);
  return panel;
}

function chooseBookingSession(mode) {
  const state = destinationBookingState;
  state.multiDay = mode === 'multi_day';
  state.session = mode === 'morning' || mode === 'afternoon'
    ? mode
    : 'full_day';
  if (!state.multiDay) state.endDate = state.startDate;
  state.errors = {};
  clearSelectedBookingGuide();
  refreshDestinationBooking();
}

function clearSelectedBookingGuide() {
  const state = destinationBookingState;
  if (state.selectedGuideId || state.preferredGuideId) {
    state.selectedGuideId = null;
    state.preferredGuideId = null;
    state.noticeKey = 'booking.guideSelectionCleared';
  }
}

function isValidBookingIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = value.split('-').map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return date.getUTCFullYear() === parts[0] &&
    date.getUTCMonth() === parts[1] - 1 &&
    date.getUTCDate() === parts[2];
}

function getBookingDays(startDate, endDate) {
  const start = startDate.split('-').map(Number);
  const end = endDate.split('-').map(Number);
  return Math.round((
    Date.UTC(end[0], end[1] - 1, end[2]) -
    Date.UTC(start[0], start[1] - 1, start[2])
  ) / 86400000) + 1;
}

function validateBookingDates(state) {
  state.errors = {};
  if (!isValidBookingIsoDate(state.startDate)) {
    state.errors.start_date = 'error.DATE_INVALID';
  } else if (state.startDate < todayInCambodia()) {
    state.errors.start_date = 'error.DATE_IN_PAST';
  } else if (state.startDate > addDaysToIsoDate(todayInCambodia(), 365)) {
    state.errors.start_date = 'error.DATE_TOO_FAR';
  }

  if (state.multiDay) {
    if (!isValidBookingIsoDate(state.endDate)) {
      state.errors.end_date = 'error.DATE_INVALID';
    } else if (state.endDate < state.startDate) {
      state.errors.end_date = 'error.DATE_ORDER_INVALID';
    } else if (getBookingDays(state.startDate, state.endDate) > 14) {
      state.errors.end_date = 'error.BOOKING_TOO_LONG';
    }
  }
  if (!Number.isInteger(state.groupSize) ||
      state.groupSize < 1 || state.groupSize > 15) {
    state.errors.group_size = 'error.GROUP_SIZE_INVALID';
  }
  return Object.keys(state.errors).length === 0;
}

function renderBookingGuideStep(state) {
  const panel = el('section', {
    class: 'booking-panel',
    attrs: { 'aria-labelledby': 'booking-step-heading' }
  });
  const heading = el('h3', {
    text: t('booking.chooseGuide'),
    attrs: { id: 'booking-step-heading', tabindex: '-1' }
  });
  panel.append(heading);
  if (state.noticeKey) {
    panel.append(el('p', {
      class: 'booking-notice',
      text: t(state.noticeKey),
      attrs: { role: 'status', 'aria-live': 'polite' }
    }));
  }
  panel.append(el('p', {
    class: 'booking-help',
    text: t('booking.dateSessionSummary', {
      start: formatDate(state.startDate),
      end: state.multiDay ? formatDate(state.endDate) : formatDate(state.startDate),
      session: t('session.' + state.session)
    })
  }));

  const filters = el('div', { class: 'booking-guide-filters' });
  filters.append(
    createGuideLanguageFilter(state),
    createGuideSortFilter(state)
  );
  panel.append(filters);

  const status = el('p', {
    class: 'booking-guide-status',
    attrs: { role: 'status', 'aria-live': 'polite' }
  });
  const grid = el('div', {
    class: 'guide-grid',
    attrs: { 'aria-busy': state.guidesLoading ? 'true' : 'false' }
  });

  if (state.guidesLoading) {
    status.textContent = t('booking.loadingGuides');
    for (let index = 0; index < 3; index += 1) {
      grid.append(el('div', {
        class: 'skeleton-card guide-skeleton',
        attrs: { 'aria-hidden': 'true' }
      }, el('div', { class: 'skeleton-line' }),
      el('div', { class: 'skeleton-line' }),
      el('div', { class: 'skeleton-line short' })));
    }
  } else if (state.guidesError) {
    status.textContent = translateError(state.guidesError);
    const retry = el('button', {
      class: 'button',
      text: t('common.retry'),
      attrs: { type: 'button' }
    });
    retry.addEventListener('click', loadDestinationGuides);
    grid.append(el('div', { class: 'state-panel' }, retry));
  } else if (state.guides.length === 0) {
    status.textContent = t('booking.noGuides');
    grid.append(el('div', {
      class: 'state-panel',
      text: t('booking.noGuidesText')
    }));
  } else {
    const availableCount = state.guides.filter(function (guide) {
      return guide.available === true;
    }).length;
    status.textContent = t('booking.availableGuideCount', {
      available: formatNumber(availableCount),
      total: formatNumber(state.guides.length)
    });
    if (availableCount === 0) {
      grid.append(el('div', {
        class: 'state-panel booking-empty-availability',
        text: t('booking.noAvailable')
      }));
    }
    state.guides.forEach(function (guide) {
      grid.append(createGuideCard(guide, {
        selectedGuideId: state.selectedGuideId,
        requireAvailable: true,
        onSelect: selectBookingGuide
      }));
    });
  }
  panel.append(status, grid);

  if (state.submitError) {
    panel.append(el('p', {
      class: 'booking-error-summary',
      text: translateError(state.submitError),
      attrs: { role: 'alert', tabindex: '-1', id: 'booking-submit-error' }
    }));
  }

  const actions = el('div', { class: 'booking-actions' });
  const back = el('button', {
    class: 'button button-secondary',
    text: t('booking.back'),
    attrs: { type: 'button' }
  });
  back.addEventListener('click', function () {
    state.step = 1;
    state.submitError = null;
    refreshDestinationBooking();
    focusBookingHeading();
  });
  const next = el('button', {
    class: 'button button-coral',
    text: t('booking.continue'),
    attrs: { type: 'button' }
  });
  next.disabled = !state.selectedGuideId || state.guidesLoading ||
    Boolean(state.guidesError);
  next.addEventListener('click', function () {
    continueToBookingDetails(state);
  });
  actions.append(back, next);
  panel.append(actions);
  return panel;
}

async function continueToBookingDetails(state) {
  state.submitError = null;
  if (!getAuthToken()) {
    try {
      sessionStorage.setItem('ctg_booking_draft', JSON.stringify({
        destinationId: state.destinationId,
        startDate: state.startDate,
        endDate: state.multiDay ? state.endDate : state.startDate,
        multiDay: state.multiDay,
        session: state.session,
        groupSize: state.groupSize,
        guideId: state.selectedGuideId
      }));
    } catch (error) {
      state.submitError = error;
      refreshDestinationBooking();
      return;
    }
    const returnTo = window.location.pathname + window.location.search + '#booking';
    window.location.href = 'account.html?return=' + encodeURIComponent(returnTo);
    return;
  }

  try {
    state.account = await getCurrentAccount();
    if (state.account.role === 'guide') {
      window.location.href = 'guide.html';
      return;
    }
    if (state.account.role !== 'customer') {
      state.submitError = { code: 'ACCOUNT_ROLE_INVALID' };
      refreshDestinationBooking();
      return;
    }
    state.step = 3;
    refreshDestinationBooking();
    focusBookingHeading();
  } catch (error) {
    state.submitError = error;
    refreshDestinationBooking();
  }
}

function createGuideLanguageFilter(state) {
  const label = el('label', {
    class: 'form-field',
    text: t('booking.filterLanguage')
  });
  const select = el('select');
  select.append(el('option', {
    text: t('guide.allLanguages'),
    attrs: { value: '' }
  }));
  BOOKING_LANGUAGE_CODES.forEach(function (code) {
    select.append(el('option', {
      text: t('guide.language.' + code),
      attrs: { value: code }
    }));
  });
  select.value = state.guideLanguage;
  select.addEventListener('change', function () {
    state.guideLanguage = select.value;
    loadDestinationGuides();
  });
  label.append(select);
  return label;
}

function createGuideSortFilter(state) {
  const label = el('label', {
    class: 'form-field',
    text: t('booking.sortGuides')
  });
  const select = el('select');
  [
    ['name', 'booking.sortName'],
    ['price', 'booking.sortPrice'],
    ['experience', 'booking.sortExperience']
  ].forEach(function (item) {
    select.append(el('option', {
      text: t(item[1]),
      attrs: { value: item[0] }
    }));
  });
  select.value = state.guideSort;
  select.addEventListener('change', function () {
    state.guideSort = select.value;
    loadDestinationGuides();
  });
  label.append(select);
  return label;
}

function selectBookingGuide(guide) {
  const state = destinationBookingState;
  if (guide.available !== true) return;
  state.selectedGuideId = Number(guide.id);
  state.preferredGuideId = null;
  state.noticeKey = null;
  state.submitError = null;
  refreshDestinationBooking();
}

async function loadDestinationGuides() {
  const state = destinationBookingState;
  const destination = currentDestination;
  if (!state || !destination) return;
  const requestId = ++state.guideRequestId;
  if (state.guideController) state.guideController.abort();
  state.guideController = new AbortController();
  state.guidesLoading = true;
  state.guidesError = null;
  refreshDestinationBooking();

  const params = new URLSearchParams();
  params.set('province', String(destination.province_id));
  params.set('date', state.startDate);
  params.set('end_date', state.multiDay ? state.endDate : state.startDate);
  params.set('session', state.session);
  params.set('sort', state.guideSort);
  if (state.guideLanguage) params.set('language', state.guideLanguage);

  try {
    const guides = await getGuides(params, state.guideController.signal);
    if (requestId !== state.guideRequestId) return;
    state.guides = guides;
    state.guidesLoading = false;
    state.guidesError = null;
    const preferred = state.preferredGuideId;
    if (preferred) {
      const match = guides.find(function (guide) {
        return Number(guide.id) === preferred && guide.available === true;
      });
      if (match) {
        state.selectedGuideId = match.id;
        state.noticeKey = 'booking.preferredGuideSelected';
      } else {
        state.noticeKey = 'booking.preferredGuideUnavailable';
      }
      state.preferredGuideId = null;
    } else if (state.selectedGuideId) {
      const selected = guides.find(function (guide) {
        return Number(guide.id) === Number(state.selectedGuideId);
      });
      if (!selected || selected.available !== true) {
        state.selectedGuideId = null;
        state.noticeKey = 'booking.guideSelectionCleared';
      }
    }
    refreshDestinationBooking();
  } catch (error) {
    if (error.name === 'AbortError' || requestId !== state.guideRequestId) return;
    state.guidesLoading = false;
    state.guidesError = error;
    refreshDestinationBooking();
  }
}

function createBookingField(id, labelKey, type, name, required) {
  const field = el('div', { class: 'form-field' });
  const label = el('label', {
    text: t(labelKey),
    attrs: { for: id }
  });
  const attributes = {
    id: id,
    name: name,
    type: type
  };
  if (required) attributes.required = 'required';
  if (name !== 'start_date') attributes['aria-describedby'] = id + '-error';
  const input = el('input', { attrs: attributes });
  if (required) input.required = true;
  field.append(label, input);
  if (name !== 'start_date') {
    field.append(el('p', {
      class: 'form-error',
      attrs: { id: id + '-error', 'aria-live': 'polite' }
    }));
  }
  return field;
}

function renderBookingDetailsStep(destination, state) {
  const panel = el('section', {
    class: 'booking-panel',
    attrs: { 'aria-labelledby': 'booking-step-heading' }
  });
  panel.append(el('h3', {
    text: t('booking.yourDetails'),
    attrs: { id: 'booking-step-heading', tabindex: '-1' }
  }));

  const form = el('form', {
    class: 'booking-form booking-customer-form',
    attrs: { novalidate: 'novalidate' }
  });
  if (state.submitError) {
    const errorSummary = el('div', {
      class: 'booking-error-summary',
      text: translateError(state.submitError),
      attrs: { role: 'alert', tabindex: '-1', id: 'booking-submit-error' }
    });
    form.append(errorSummary);
  } else if (state.validationSummaryKey) {
    form.append(el('div', {
      class: 'booking-error-summary',
      text: t(state.validationSummaryKey),
      attrs: { role: 'alert', tabindex: '-1', id: 'booking-validation-summary' }
    }));
  }

  const accountContact = el('p', {
    class: 'booking-contact-note',
    text: t('booking.accountContact', {
      name: state.account ? state.account.display_name : '',
      phone: state.account ? state.account.customer_phone : ''
    })
  });
  const note = el('div', { class: 'form-field' });
  note.append(
    el('label', {
      text: t('booking.noteOptional'),
      attrs: { for: 'booking-note' }
    }),
    el('textarea', {
      attrs: {
        id: 'booking-note',
        name: 'note',
        maxlength: '500',
        'aria-describedby': 'booking-note-error'
      }
    }),
    el('p', {
      class: 'form-error',
      attrs: { id: 'booking-note-error', 'aria-live': 'polite' }
    })
  );
  note.querySelector('textarea').value = state.note;
  const fieldByError = { note: note };
  Object.keys(fieldByError).forEach(function (fieldName) {
    if (state.errors[fieldName]) {
      const field = fieldByError[fieldName];
      const input = field.querySelector('input, textarea');
      const errorElement = field.querySelector('.form-error');
      errorElement.textContent = t(state.errors[fieldName]);
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', errorElement.id);
    }
  });

  const paymentNote = el('p', {
    class: 'booking-contact-note',
    text: t('booking.directPayment')
  });
  form.append(
    accountContact,
    note,
    paymentNote
  );

  form.querySelectorAll('input, textarea').forEach(function (input) {
    input.addEventListener('input', function () {
      saveBookingFormValue(state, input);
      const fieldName = input.name;
      if (state.errors[fieldName]) {
        delete state.errors[fieldName];
        input.removeAttribute('aria-invalid');
        const errorElement = input.parentElement.querySelector('.form-error');
        if (errorElement) errorElement.textContent = '';
        if (Object.keys(state.errors).length === 0) {
          state.validationSummaryKey = null;
          const summaryElement = form.querySelector('#booking-validation-summary');
          if (summaryElement) summaryElement.remove();
        }
      }
    });
  });

  const actions = el('div', { class: 'booking-actions' });
  const back = el('button', {
    class: 'button button-secondary',
    text: t('booking.back'),
    attrs: { type: 'button' }
  });
  back.addEventListener('click', function () {
    state.step = 2;
    state.submitError = null;
    refreshDestinationBooking();
    focusBookingHeading();
  });
  const changeDates = el('button', {
    class: 'button button-ghost',
    text: t('booking.changeDates'),
    attrs: { type: 'button' }
  });
  changeDates.addEventListener('click', function () {
    state.step = 1;
    state.submitError = null;
    refreshDestinationBooking();
    focusBookingHeading();
  });
  const submit = el('button', {
    class: 'button button-coral',
    text: t(state.submitting ? 'booking.submitting' : 'booking.requestBooking'),
    attrs: { type: 'submit' }
  });
  submit.disabled = state.submitting;
  actions.append(changeDates, back, submit);
  form.append(actions);
  form.addEventListener('submit', function (event) {
    submitDestinationBooking(event, destination);
  });
  panel.append(renderBookingPriceSummary(state), form);
  return panel;
}

function saveBookingFormValue(state, input) {
  if (input.name === 'note') state.note = input.value;
}

function calculateBookingPreview(state) {
  const guide = state.guides.find(function (item) {
    return Number(item.id) === Number(state.selectedGuideId);
  });
  if (!guide) return null;
  const days = getBookingDays(
    state.startDate,
    state.multiDay ? state.endDate : state.startDate
  );
  let subtotal;
  let discount = 0;
  if (state.session === 'morning' || state.session === 'afternoon') {
    subtotal = Number(guide.price_half_day);
  } else {
    subtotal = Number(guide.price_full_day) * days;
    if (days >= 3) {
      discount = subtotal * Number(guide.multi_day_discount_percent) / 100;
    }
  }
  return {
    days: days,
    subtotal: subtotal,
    discount: discount,
    total: Math.round((subtotal - discount) * 100) / 100,
    discountPercent: Number(guide.multi_day_discount_percent)
  };
}

function renderBookingPriceSummary(state) {
  const summary = el('aside', {
    class: 'booking-price-summary',
    attrs: { 'aria-live': 'polite', 'aria-label': t('booking.priceSummary') }
  });
  summary.append(el('h4', { text: t('booking.priceSummary') }));
  const guide = state.guides.find(function (item) {
    return Number(item.id) === Number(state.selectedGuideId);
  });
  if (!guide) return summary;

  const preview = calculateBookingPreview(state);
  const dayRate = state.session === 'morning' || state.session === 'afternoon'
    ? Number(guide.price_half_day)
    : Number(guide.price_full_day);
  summary.append(
    el('p', {
      class: 'booking-price-line',
      text: t(preview.days === 1
        ? 'booking.daysPriceOne'
        : 'booking.daysPriceMany', {
        days: formatNumber(preview.days),
        price: formatMoney(dayRate)
      })
    }),
    el('p', {
      class: 'booking-price-line',
      text: t('booking.groupSizeSummary', {
        n: formatNumber(state.groupSize)
      })
    })
  );
  if (preview.discount > 0) {
    summary.append(el('p', {
      class: 'booking-discount-line',
      text: t('booking.discountSummary', {
        p: formatNumber(preview.discountPercent),
        amount: formatMoney(preview.discount)
      })
    }));
  }
  summary.append(
    el('p', {
      class: 'booking-total',
      text: t('booking.total', { amount: formatMoney(preview.total) })
    })
  );
  return summary;
}

function validateBookingCustomer(state) {
  state.errors = {};
  if (!Number.isInteger(state.groupSize) ||
      state.groupSize < 1 || state.groupSize > 15) {
    state.errors.group_size = 'error.GROUP_SIZE_INVALID';
  }
  if (state.note.trim().length > 500) {
    state.errors.note = 'error.NOTE_TOO_LONG';
  }
  return Object.keys(state.errors).length === 0;
}

async function submitDestinationBooking(event, destination) {
  event.preventDefault();
  const state = destinationBookingState;
  if (state.submitting || !state.selectedGuideId) return;
  const accountState = getAccountNavigationState();
  if (accountState.account && accountState.account.role === 'guide') {
    refreshDestinationBooking();
    return;
  }
  state.note = document.getElementById('booking-note').value;
  state.submitError = null;

  if (!validateBookingCustomer(state)) {
    state.validationSummaryKey = 'booking.validationSummary';
    refreshDestinationBooking();
    focusBookingError();
    return;
  }

  state.validationSummaryKey = null;
  state.submitting = true;
  refreshDestinationBooking();
  const body = {
    guide_id: Number(state.selectedGuideId),
    destination_id: Number(destination.id),
    group_size: state.groupSize,
    start_date: state.startDate,
    end_date: state.multiDay ? state.endDate : state.startDate,
    session: state.session,
    note: state.note.trim() || null
  };

  try {
    state.booking = await createBooking(body);
    state.step = 4;
    state.submitError = null;
  } catch (error) {
    state.submitting = false;
    if (error.code === 'GUIDE_NOT_AVAILABLE') {
      state.step = 2;
      state.selectedGuideId = null;
      state.noticeKey = 'booking.guideNoLongerAvailable';
      state.submitError = error;
      await loadDestinationGuides();
      return;
    }
    state.submitError = error;
    const field = bookingErrorField(error.code);
    if (field) state.errors[field] = 'error.' + error.code;
  } finally {
    if (state.step === 4) state.submitting = false;
    refreshDestinationBooking();
  }
  if (state.submitError) focusBookingError();
}

function bookingErrorField(code) {
  return code === 'NOTE_TOO_LONG' ? 'note' : null;
}

function renderBookingSuccessStep(destination, state) {
  const booking = state.booking;
  const panel = el('section', {
    class: 'booking-success-card',
    attrs: { 'aria-labelledby': 'booking-step-heading' }
  });
  panel.append(
    el('div', { class: 'booking-success-mark', text: '✓', attrs: { 'aria-hidden': 'true' } }),
    el('h3', {
      text: t('booking.requestSent'),
      attrs: { id: 'booking-step-heading', tabindex: '-1' }
    }),
    el('p', { class: 'booking-success-note', text: t('booking.pendingMessage') })
  );

  const codeRow = el('div', { class: 'booking-code-row' });
  const code = el('strong', {
    class: 'booking-code',
    text: booking.code,
    attrs: { id: 'booking-created-code' }
  });
  const copy = el('button', {
    class: 'button button-secondary',
    text: t('booking.copyCode'),
    attrs: { type: 'button' }
  });
  copy.addEventListener('click', function () {
    copyBookingCode(booking.code);
  });
  codeRow.append(code, copy);
  panel.append(codeRow);

  const guideName = getLang() === 'km' && booking.guide_name_km
    ? booking.guide_name_km
    : booking.guide_name;
  const placeName = getLang() === 'km' && booking.destination_name_km
    ? booking.destination_name_km
    : booking.destination_name;
  panel.append(
    el('dl', { class: 'booking-success-summary' },
      el('div', {},
        el('dt', { text: t('booking.guideLabel') }),
        el('dd', { text: guideName })),
      el('div', {},
        el('dt', { text: t('booking.placeLabel') }),
        el('dd', { text: placeName })),
      el('div', {},
        el('dt', { text: t('booking.dateLabel') }),
        el('dd', {
          text: formatBookingDateRange(booking.start_date, booking.end_date)
        })),
      el('div', {},
        el('dt', { text: t('booking.sessionLabel') }),
        el('dd', { text: t('session.' + booking.session) })),
      el('div', {},
        el('dt', { text: t('booking.totalLabel') }),
        el('dd', { text: formatMoney(booking.total_price) })),
      el('div', {},
        el('dt', { text: t('booking.statusLabel') }),
        el('dd', { text: t('booking.status.' + booking.status) }))
    ),
    el('p', { class: 'booking-contact-note', text: t('booking.directPayment') })
  );
  const actions = el('div', { class: 'booking-actions' });
  actions.append(
    el('a', {
      class: 'button button-coral',
      text: t('booking.viewBooking'),
      attrs: {
        href: 'booking.html?code=' + encodeURIComponent(booking.code)
      }
    }),
    el('a', {
      class: 'button button-secondary',
      text: t('booking.backToPlace'),
      attrs: { href: 'destination.html?id=' + encodeURIComponent(destination.id) }
    })
  );
  panel.append(actions);
  return panel;
}

async function copyBookingCode(code) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(code);
      showToast(t('booking.codeCopied'));
      return;
    }
  } catch (error) {
    selectBookingCode();
    showToast(t('booking.codeSelected'));
    return;
  }
  selectBookingCode();
  showToast(t('booking.codeSelected'));
}

function selectBookingCode() {
  const code = document.getElementById('booking-created-code');
  if (!code) return;
  const range = document.createRange();
  range.selectNodeContents(code);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

function focusBookingHeading() {
  const heading = document.getElementById('booking-step-heading');
  if (heading) heading.focus();
}

function focusBookingError() {
  const summary = document.getElementById('booking-submit-error') ||
    document.getElementById('booking-validation-summary');
  if (summary) summary.focus();
  else {
    const invalid = document.querySelector('#booking [aria-invalid="true"]');
    if (invalid) invalid.focus();
  }
}
