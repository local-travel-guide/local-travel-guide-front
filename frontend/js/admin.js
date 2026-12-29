const ADMIN_LANGUAGE_CODES = ['km', 'en', 'zh', 'fr', 'ja', 'ko', 'th', 'vi'];
const ADMIN_CATEGORIES = [
  'temple', 'beach', 'mountain', 'waterfall', 'culture', 'nature', 'other'
];

let adminKey = '';
let provinces = [];
let destinations = [];
let guides = [];
let bookings = [];
let activeAdminTab = 'destinations';
let modalKind = '';
let modalRecord = null;
let modalOpener = null;
let savingAdminRecord = false;
let uploadingDestinationImage = false;
let destinationImagePreviewUrl = '';
let pendingDelete = null;
let updatingBookingCode = '';
let bookingLoadCounter = 0;
let bookingsLoadError = false;
let adminStatusKey = '';
let adminStatusCode = '';
let adminLoginStatusKey = '';
let adminLoginStatusCode = '';
let adminLoginStatusIsError = false;
let modalErrorKey = '';
let modalErrorCode = '';
let guideAccountCredential = null;
let customerResetCredential = null;
let customerResetError = null;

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

function setAdminMessage(elementId, message, isError) {
  const element = document.getElementById(elementId);
  element.textContent = message || '';
  element.classList.toggle('is-error', Boolean(isError));
  if (elementId === 'admin-status') {
    adminStatusKey = '';
    adminStatusCode = '';
  } else if (elementId === 'admin-login-status') {
    adminLoginStatusKey = '';
    adminLoginStatusCode = '';
  }
}

function setAdminNotice(elementId, key) {
  setAdminMessage(elementId, t(key), false);
  if (elementId === 'admin-status') adminStatusKey = key;
  if (elementId === 'admin-login-status') {
    adminLoginStatusKey = key;
    adminLoginStatusIsError = false;
  }
}

function setAdminError(elementId, error) {
  setAdminMessage(elementId, translateError(error), true);
  const code = error && error.code ? error.code : 'INTERNAL_ERROR';
  if (elementId === 'admin-status') adminStatusCode = code;
  if (elementId === 'admin-login-status') {
    adminLoginStatusCode = code;
    adminLoginStatusIsError = true;
  }
}

function fillSelect(select, emptyKey, options, getValue, getLabel) {
  const previousValue = select.value;
  select.replaceChildren(el('option', {
    text: t(emptyKey),
    attrs: { value: '' }
  }));
  options.forEach(function (item) {
    select.append(el('option', {
      text: getLabel(item),
      attrs: { value: String(getValue(item)) }
    }));
  });
  select.value = previousValue;
}

function fillAdminSelects() {
  fillSelect(
    document.getElementById('destination-filter-province'),
    'admin.allProvinces',
    provinces,
    function (province) { return province.id; },
    function (province) { return pick(province, 'name'); }
  );
  fillSelect(
    document.getElementById('destination-filter-category'),
    'admin.allCategories',
    ADMIN_CATEGORIES,
    function (category) { return category; },
    function (category) { return t('category.' + category); }
  );
  fillSelect(
    document.getElementById('booking-filter-province'),
    'admin.allProvinces',
    provinces,
    function (province) { return province.id; },
    function (province) { return pick(province, 'name'); }
  );
  fillSelect(
    document.getElementById('booking-filter-guide'),
    'admin.allGuides',
    guides,
    function (guide) { return guide.id; },
    function (guide) { return pick(guide, 'full_name'); }
  );
  const accountSelect = document.getElementById('admin-guide-account-id');
  if (accountSelect) {
    const eligibleGuides = guides.filter(function (guide) {
      return !guide.is_demo && guide.is_active && !guide.has_login;
    });
    fillSelect(
      accountSelect,
      'admin.noApprovedGuides',
      eligibleGuides,
      function (guide) { return guide.id; },
      function (guide) { return pick(guide, 'full_name') + ' · ' + pick(guide, 'province_name'); }
    );
    accountSelect.disabled = eligibleGuides.length === 0;
    document.getElementById('admin-guide-account-submit').disabled =
      eligibleGuides.length === 0;
  }
}

function renderGuideAccountCredential() {
  const output = document.getElementById('admin-guide-account-result');
  if (!output) return;
  if (!guideAccountCredential) output.classList.remove('is-error');
  output.textContent = guideAccountCredential
    ? t('admin.guideCredentialReady', guideAccountCredential)
    : '';
}

async function issueGuideAccount(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const guideId = document.getElementById('admin-guide-account-id').value;
  const email = document.getElementById('admin-guide-account-email').value.trim();
  const button = document.getElementById('admin-guide-account-submit');
  button.disabled = true;
  guideAccountCredential = null;
  renderGuideAccountCredential();
  try {
    const credentials = await createGuideAccount(guideId, email, adminKey);
    guideAccountCredential = {
      name: credentials.guide_name,
      email: credentials.email,
      password: credentials.temporary_password
    };
    document.getElementById('admin-guide-account-result').classList.remove('is-error');
    document.getElementById('admin-guide-account-email').value = '';
    renderGuideAccountCredential();
    await fetchAdminResources(bookings);
  } catch (error) {
    const output = document.getElementById('admin-guide-account-result');
    output.textContent = translateError(error);
    output.classList.add('is-error');
  } finally {
    button.disabled = false;
    fillAdminSelects();
  }
}

function renderCustomerResetResult() {
  const output = document.getElementById('admin-customer-reset-result');
  if (!output) return;
  output.classList.toggle('is-error', Boolean(customerResetError));
  if (customerResetError) {
    output.textContent = translateError(customerResetError);
  } else if (customerResetCredential) {
    output.textContent = t('admin.customerResetCredentialReady', customerResetCredential);
  } else {
    output.textContent = '';
  }
}

async function resetCustomerAccountPassword(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const emailInput = document.getElementById('admin-customer-reset-email');
  const button = document.getElementById('admin-customer-reset-submit');
  button.disabled = true;
  customerResetCredential = null;
  customerResetError = null;
  renderCustomerResetResult();
  try {
    const credentials = await resetCustomerPassword(emailInput.value.trim(), adminKey);
    customerResetCredential = {
      email: credentials.email,
      password: credentials.temporary_password
    };
    form.reset();
  } catch (error) {
    customerResetError = error;
  } finally {
    renderCustomerResetResult();
    button.disabled = false;
  }
}

function renderAdminOverview() {
  const counts = {
    destinations: destinations.length,
    guides: guides.filter(function (guide) {
      return guide.is_active;
    }).length,
    pending: bookings.filter(function (booking) {
      return booking.status === 'pending';
    }).length,
    bookings: bookings.length
  };
  document.getElementById('admin-stat-destinations').textContent = formatNumber(counts.destinations);
  document.getElementById('admin-stat-guides').textContent = formatNumber(counts.guides);
  document.getElementById('admin-stat-pending').textContent = formatNumber(counts.pending);
  document.getElementById('admin-stat-bookings').textContent = formatNumber(counts.bookings);
}

function setupAdminStatIcons() {
  document.querySelectorAll('[data-stat-icon]').forEach(function (container) {
    container.append(createIcon(container.getAttribute('data-stat-icon')));
  });
}

async function fetchAdminResources(authorizedBookings) {
  const requests = [
    getProvinces(),
    getDestinations(new URLSearchParams(), null),
    getAdminGuides(adminKey)
  ];
  if (!authorizedBookings) {
    requests.push(getAdminBookings(bookingFilterParams(), adminKey));
  }
  const results = await Promise.all(requests);
  provinces = results[0];
  destinations = results[1].data;
  guides = results[2];
  bookings = authorizedBookings || results[3];
  bookingsLoadError = false;
  fillAdminSelects();
  renderDestinations();
  renderGuides();
  renderBookings();
  renderAdminOverview();
}

async function unlockAdmin(event) {
  event.preventDefault();
  const input = document.getElementById('admin-key');
  const key = input.value.trim();
  input.value = '';
  if (!key) {
    setAdminMessage('admin-login-status', t('admin.keyRequired'), true);
    adminLoginStatusKey = 'admin.keyRequired';
    adminLoginStatusIsError = true;
    input.focus();
    return;
  }

  const button = document.getElementById('admin-unlock');
  button.disabled = true;
  button.textContent = t('admin.connecting');
  adminKey = key;
  setAdminNotice('admin-login-status', 'admin.loading');
  try {
    const authorizedBookings = await getAdminBookings(new URLSearchParams(), adminKey);
    await fetchAdminResources(authorizedBookings);
    document.getElementById('admin-login').hidden = true;
    document.getElementById('admin-console').hidden = false;
    setAdminNotice('admin-status', 'admin.ready');
    setActiveAdminTab(activeAdminTab);
    document.getElementById('admin-console-heading').focus();
  } catch (error) {
    adminKey = '';
    setAdminError('admin-login-status', error);
    input.focus();
  } finally {
    button.disabled = false;
    button.textContent = t('admin.unlock');
  }
}

function lockAdmin() {
  adminKey = '';
  guideAccountCredential = null;
  customerResetCredential = null;
  customerResetError = null;
  renderGuideAccountCredential();
  renderCustomerResetResult();
  provinces = [];
  destinations = [];
  guides = [];
  bookings = [];
  fillAdminSelects();
  renderDestinations();
  renderGuides();
  renderBookings();
  renderAdminOverview();
  document.getElementById('admin-console').hidden = true;
  document.getElementById('admin-login').hidden = false;
  document.getElementById('admin-key').value = '';
  setAdminMessage('admin-login-status', '', false);
  setAdminMessage('admin-status', '', false);
  adminStatusKey = '';
  adminStatusCode = '';
  adminLoginStatusKey = '';
  adminLoginStatusCode = '';
  adminLoginStatusIsError = false;
  closeAdminModal(false);
  document.getElementById('admin-key').focus();
}

function setActiveAdminTab(name) {
  activeAdminTab = name;
  document.querySelectorAll('[data-admin-tab]').forEach(function (button) {
    const selected = button.getAttribute('data-admin-tab') === name;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-selected', selected ? 'true' : 'false');
    button.tabIndex = selected ? 0 : -1;
  });
  document.querySelectorAll('[data-admin-panel]').forEach(function (panel) {
    panel.hidden = panel.getAttribute('data-admin-panel') !== name;
  });
  hideDeleteConfirmation();
}

function setupAdminTabs() {
  const tabs = Array.from(document.querySelectorAll('[data-admin-tab]'));
  const tabList = document.querySelector('[role="tablist"]');
  const mobileLayout = window.matchMedia('(max-width: 767px)');
  const updateTabOrientation = function () {
    tabList.setAttribute('aria-orientation', mobileLayout.matches ? 'horizontal' : 'vertical');
  };
  updateTabOrientation();
  if (typeof mobileLayout.addEventListener === 'function') {
    mobileLayout.addEventListener('change', updateTabOrientation);
  } else {
    mobileLayout.addListener(updateTabOrientation);
  }

  tabs.forEach(function (button, index) {
    button.addEventListener('click', function () {
      setActiveAdminTab(button.getAttribute('data-admin-tab'));
    });
    button.addEventListener('keydown', function (event) {
      let nextIndex = index;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        nextIndex = (index + 1) % tabs.length;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        nextIndex = (index - 1 + tabs.length) % tabs.length;
      }
      if (nextIndex !== index) {
        event.preventDefault();
        tabs[nextIndex].focus();
        tabs[nextIndex].click();
      }
    });
  });
}

function imageFallback(image) {
  const fallback = resolveImage(null);
  image.addEventListener('error', function () {
    if (image.getAttribute('src') !== fallback) image.src = fallback;
  });
}

function makeActionButton(labelKey, callback, className) {
  const button = el('button', {
    class: 'small-button' + (className ? ' ' + className : ''),
    text: t(labelKey),
    attrs: { type: 'button' }
  });
  button.addEventListener('click', callback);
  return button;
}

function hasDestinationImage(destination) {
  return typeof destination.image_url === 'string' &&
    destination.image_url.trim().length > 0;
}

function renderDestinations() {
  const body = document.getElementById('admin-destinations-body');
  if (!body) return;
  body.replaceChildren();

  const term = document.getElementById('admin-search').value.trim().toLowerCase();
  const provinceId = document.getElementById('destination-filter-province').value;
  const category = document.getElementById('destination-filter-category').value;
  const rows = destinations.filter(function (destination) {
    const matchesSearch = destination.name.toLowerCase().includes(term) ||
      destination.province_name.toLowerCase().includes(term) ||
      String(destination.name_km || '').toLowerCase().includes(term) ||
      String(destination.province_name_km || '').toLowerCase().includes(term);
    return matchesSearch &&
      (!provinceId || String(destination.province_id) === provinceId) &&
      (!category || destination.category === category);
  }).sort(function (first, second) {
    const imagePriority = Number(hasDestinationImage(second)) -
      Number(hasDestinationImage(first));
    return imagePriority || Number(second.id) - Number(first.id);
  });

  if (rows.length === 0) {
    body.append(emptyTableRow(t('admin.noDestinations'), 6));
    return;
  }

  rows.forEach(function (destination) {
    const image = el('img', {
      class: 'admin-row-image',
      attrs: {
        src: resolveImage(destination.image_url),
        alt: pick(destination, 'name'),
        loading: 'lazy',
        decoding: 'async'
      }
    });
    imageFallback(image);
    const actions = el('div', { class: 'row-actions' },
      makeActionButton('admin.edit', function (event) {
        openAdminModal('destination', destination, event.currentTarget);
      }),
      makeActionButton('admin.delete', function () {
        askDelete('destination', destination);
      }, 'danger')
    );
    const row = el('tr');
    row.append(
      el('td', {}, image),
      el('td', { text: pick(destination, 'name') }),
      el('td', { text: pick(destination, 'province_name') }),
      el('td', { text: t('category.' + destination.category) }),
      el('td', {
        text: destination.average_rating === null
          ? t('admin.noReviews')
          : formatNumber(destination.average_rating, {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1
          }) + ' (' + formatNumber(destination.review_count) + ')'
      }),
      el('td', {}, actions)
    );
    body.append(row);
  });
}

function renderGuides() {
  const body = document.getElementById('admin-guides-body');
  if (!body) return;
  body.replaceChildren();

  const term = document.getElementById('admin-guide-search').value.trim().toLowerCase();
  const rows = guides.filter(function (guide) {
    return guide.full_name.toLowerCase().includes(term) ||
      guide.province_name.toLowerCase().includes(term) ||
      String(guide.full_name_km || '').toLowerCase().includes(term) ||
      String(guide.province_name_km || '').toLowerCase().includes(term);
  });

  if (rows.length === 0) {
    body.append(emptyTableRow(t('admin.noGuides'), 6));
    return;
  }

  rows.forEach(function (guide) {
    const languageNames = guide.languages.map(function (code) {
      return t('guide.language.' + code);
    }).join(', ');
    const status = el('span', {
      class: 'admin-status-badge ' + (guide.is_active ? 'is-active' : 'is-inactive'),
      text: t(guide.is_active ? 'admin.active' : 'admin.inactive')
    });
    const accountStatus = el('span', {
      class: 'admin-status-badge ' + (guide.has_login ? 'is-active' : 'is-inactive'),
      text: guide.is_demo
        ? t('admin.demoGuide')
        : t(guide.has_login ? 'admin.guideLoginIssued' : 'admin.guideLoginNotIssued')
    });
    const statusDetails = el('div', { class: 'admin-cell-stack' }, status, accountStatus);
    const actions = el('div', { class: 'row-actions' },
      makeActionButton('admin.edit', function (event) {
        openAdminModal('guide', guide, event.currentTarget);
      }),
      makeActionButton('admin.delete', function () {
        askDelete('guide', guide);
      }, 'danger')
    );
    const row = el('tr');
    row.append(
      el('td', { text: pick(guide, 'full_name') }),
      el('td', { text: pick(guide, 'province_name') }),
      el('td', { text: languageNames }),
      el('td', {
        text: t('admin.halfDay') + ' ' + formatMoney(guide.price_half_day) +
          ' · ' + t('admin.fullDay') + ' ' + formatMoney(guide.price_full_day)
      }),
      el('td', {}, statusDetails),
      el('td', {}, actions)
    );
    body.append(row);
  });
}

function renderBookings() {
  const body = document.getElementById('admin-bookings-body');
  if (!body) return;
  body.replaceChildren();
  const rows = bookings;
  if (rows.length === 0) {
    body.append(emptyTableRow(
      t(bookingsLoadError ? 'admin.bookingsLoadError' : 'admin.noBookings'),
      7
    ));
    renderAdminOverview();
    return;
  }

  rows.forEach(function (booking) {
    const customerDetails = el('div', { class: 'admin-cell-stack' });
    customerDetails.append(
      el('strong', { text: booking.customer_name }),
      el('span', { text: booking.customer_phone || t('admin.notProvided') })
    );
    if (booking.customer_email) {
      customerDetails.append(el('span', { text: booking.customer_email }));
    }

    const placeDetails = el('div', { class: 'admin-cell-stack' });
    placeDetails.append(
      el('strong', { text: pick(booking, 'destination_name') }),
      el('span', { text: pick(booking, 'province_name') }),
      el('span', { text: pick(booking, 'guide_name') })
    );

    const schedule = el('div', { class: 'admin-cell-stack' });
    schedule.append(
      el('span', { text: formatBookingDateRange(booking.start_date, booking.end_date) }),
      el('span', { text: t('session.' + booking.session) })
    );

    const groupAndTotal = el('div', { class: 'admin-cell-stack' });
    groupAndTotal.append(
      el('span', {
        text: t('admin.groupSize', { n: formatNumber(booking.group_size) })
      }),
      el('strong', { text: formatMoney(booking.total_price) })
    );

    const statusBadge = el('span', {
      class: 'admin-status-badge admin-status-badge--' + booking.status,
      text: t('admin.' + booking.status)
    });
    const actions = el('div', { class: 'row-actions' });
    if (booking.status === 'pending') {
      actions.append(
        makeBookingStatusButton(booking, 'confirmed', 'admin.confirmBooking'),
        makeBookingStatusButton(booking, 'cancelled', 'admin.cancelBooking')
      );
    } else if (booking.status === 'confirmed') {
      actions.append(makeBookingStatusButton(booking, 'cancelled', 'admin.cancelBooking'));
    }

    const row = el('tr');
    row.append(
      el('td', { text: booking.code }),
      el('td', {}, customerDetails),
      el('td', {}, placeDetails),
      el('td', {}, schedule),
      el('td', {}, groupAndTotal),
      el('td', {}, statusBadge),
      el('td', {}, actions)
    );
    body.append(row);
  });
  renderAdminOverview();
}

function makeBookingStatusButton(booking, status, labelKey) {
  const button = makeActionButton(labelKey, function () {
    changeBookingStatus(booking, status, button);
  }, status === 'cancelled' ? 'danger' : '');
  button.disabled = updatingBookingCode === booking.code;
  return button;
}

function emptyTableRow(message, columnCount) {
  const row = el('tr');
  row.append(el('td', {
    class: 'admin-empty-cell',
    text: message,
    attrs: { colspan: String(columnCount) }
  }));
  return row;
}

function addFormField(container, name, labelKey, value, options) {
  const settings = options || {};
  const id = 'admin-field-' + name;
  const wrapper = el('div', { class: 'form-field' });
  const label = el('label', {
    text: t(labelKey),
    attrs: { for: id }
  });
  let input;
  if (settings.multiline) {
    input = el('textarea', {
      attrs: { id: id, name: name }
    });
  } else {
    input = el('input', {
      attrs: {
        id: id,
        name: name,
        type: settings.type || 'text'
      }
    });
  }
  if (settings.required) input.required = true;
  if (settings.maxLength) input.maxLength = settings.maxLength;
  if (settings.type === 'number') {
    input.min = String(settings.min);
    input.max = String(settings.max);
    input.step = String(settings.step || 1);
  }
  if (settings.placeholder) input.placeholder = t(settings.placeholder);
  input.value = value === undefined || value === null ? '' : String(value);
  wrapper.append(label, input);
  container.append(wrapper);
  return input;
}

function addSelectField(container, name, labelKey, currentValue, options) {
  const id = 'admin-field-' + name;
  const wrapper = el('div', { class: 'form-field' });
  const label = el('label', {
    text: t(labelKey),
    attrs: { for: id }
  });
  const select = el('select', {
    attrs: { id: id, name: name }
  });
  options.forEach(function (option) {
    select.append(el('option', {
      text: t(option.label),
      attrs: { value: String(option.value) }
    }));
  });
  select.value = String(currentValue);
  select.required = true;
  wrapper.append(label, select);
  container.append(wrapper);
}

function addProvinceField(container, currentProvinceId) {
  const id = 'admin-field-province_id';
  const wrapper = el('div', { class: 'form-field' });
  const label = el('label', {
    text: t('admin.province'),
    attrs: { for: id }
  });
  const select = el('select', {
    attrs: { id: id, name: 'province_id' }
  });
  select.append(el('option', {
    text: t('admin.selectProvince'),
    attrs: { value: '' }
  }));
  provinces.forEach(function (province) {
    select.append(el('option', {
      text: pick(province, 'name'),
      attrs: { value: String(province.id) }
    }));
  });
  select.value = currentProvinceId ? String(currentProvinceId) : '';
  select.required = true;
  wrapper.append(label, select);
  container.append(wrapper);
}

function addLanguageFields(container, selectedLanguages) {
  const fieldset = el('fieldset', { class: 'form-field admin-language-field' });
  fieldset.append(el('legend', { text: t('admin.languages') }));
  const list = el('div', { class: 'admin-language-options' });
  ADMIN_LANGUAGE_CODES.forEach(function (code) {
    const id = 'admin-language-' + code;
    const checkbox = el('input', {
      attrs: {
        id: id,
        name: 'languages',
        type: 'checkbox',
        value: code
      }
    });
    checkbox.checked = selectedLanguages.includes(code);
    list.append(el('label', { class: 'admin-language-option', attrs: { for: id } },
      checkbox,
      el('span', { text: t('guide.language.' + code) })
    ));
  });
  fieldset.append(list);
  container.append(fieldset);
}

function addGuideSection(container, name, titleKey) {
  const section = el('section', {
    class: 'admin-guide-section admin-guide-section--' + name
  });
  section.append(el('h3', {
    class: 'admin-guide-section-title',
    text: t(titleKey)
  }));
  container.append(section);
  return section;
}

function buildDestinationFields(record, values) {
  const item = record || {};
  const data = values || {};
  const fields = document.getElementById('admin-modal-fields');
  fields.replaceChildren();
  fields.classList.remove('admin-guide-fields');
  fields.classList.add('form-grid');
  addFormField(fields, 'name', 'admin.name', data.name ?? item.name, {
    required: true,
    maxLength: 150
  });
  addFormField(fields, 'name_km', 'admin.nameKhmer', data.name_km ?? item.name_km, {
    maxLength: 150
  });
  addProvinceField(fields, data.province_id ?? item.province_id);
  addSelectField(fields, 'category', 'admin.category', data.category ?? item.category ?? '', [
    { value: '', label: 'admin.selectCategory' }
  ].concat(ADMIN_CATEGORIES.map(function (category) {
    return { value: category, label: 'category.' + category };
  })));
  const uploadField = el('div', { class: 'form-field admin-image-upload' });
  const imageUrlInput = el('input', {
    attrs: {
      id: 'admin-field-image_url',
      name: 'image_url',
      type: 'hidden'
    }
  });
  imageUrlInput.value = data.image_url ?? item.image_url ?? '';
  const uploadId = 'admin-destination-image-file';
  const uploadLabel = el('label', {
    text: t('admin.uploadImage'),
    attrs: { for: uploadId }
  });
  const uploadInput = el('input', {
    attrs: {
      id: uploadId,
      type: 'file',
      accept: 'image/jpeg,image/png,image/webp'
    }
  });
  const uploadPreview = el('img', {
    class: 'admin-image-preview',
    attrs: {
      alt: t('admin.uploadPreviewAlt'),
      decoding: 'async',
      hidden: true
    }
  });
  const previewSource = destinationImagePreviewUrl || imageUrlInput.value;
  if (previewSource) {
    uploadPreview.src = previewSource;
    uploadPreview.hidden = false;
  }
  uploadPreview.addEventListener('error', function () {
    uploadPreview.hidden = true;
  });
  const uploadHelp = el('span', {
    class: 'form-help',
    text: t('admin.uploadImageHelp')
  });
  const uploadStatus = el('p', {
    class: 'admin-image-upload-status',
    attrs: { role: 'status', 'aria-live': 'polite' }
  });
  uploadField.append(
    uploadLabel,
    imageUrlInput,
    uploadInput,
    uploadPreview,
    uploadHelp,
    uploadStatus
  );
  fields.append(uploadField);
  uploadInput.addEventListener('change', function () {
    uploadSelectedDestinationImage(uploadInput, imageUrlInput, uploadStatus, uploadPreview);
  });
  addFormField(fields, 'map_url', 'admin.mapUrl', data.map_url ?? item.map_url, {
    placeholder: 'admin.mapExample'
  });
  addFormField(fields, 'description', 'admin.description', data.description ?? item.description, {
    required: true,
    multiline: true
  });
  addFormField(fields, 'description_km', 'admin.descriptionKhmer',
    data.description_km ?? item.description_km, { multiline: true });
}

async function uploadSelectedDestinationImage(fileInput, imageUrlInput, status, preview) {
  const file = fileInput.files && fileInput.files[0];
  if (!file || savingAdminRecord) return;

  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    status.textContent = t('error.IMAGE_UPLOAD_TYPE_INVALID');
    status.classList.add('is-error');
    fileInput.value = '';
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    status.textContent = t('error.IMAGE_UPLOAD_TOO_LARGE');
    status.classList.add('is-error');
    fileInput.value = '';
    return;
  }

  if (destinationImagePreviewUrl) {
    URL.revokeObjectURL(destinationImagePreviewUrl);
  }
  destinationImagePreviewUrl = URL.createObjectURL(file);
  preview.src = destinationImagePreviewUrl;
  preview.hidden = false;

  const saveButton = document.getElementById('admin-modal-save');
  uploadingDestinationImage = true;
  fileInput.disabled = true;
  saveButton.disabled = true;
  status.classList.remove('is-error');
  status.textContent = t('admin.imageUploading');
  try {
    const result = await uploadDestinationImage(file, adminKey);
    const imageUrl = new URL(result.image_url, API_URL).href;
    imageUrlInput.value = imageUrl;
    preview.src = imageUrl;
    URL.revokeObjectURL(destinationImagePreviewUrl);
    destinationImagePreviewUrl = '';
    status.textContent = t('admin.imageUploaded');
  } catch (error) {
    status.textContent = error.code === 'ROUTE_NOT_FOUND'
      ? t('admin.imageUploadUnavailable')
      : translateError(error);
    status.classList.add('is-error');
  } finally {
    uploadingDestinationImage = false;
    fileInput.disabled = false;
    saveButton.disabled = false;
  }
}

function buildGuideFields(record, values) {
  const item = record || {};
  const data = values || {};
  const fields = document.getElementById('admin-modal-fields');
  fields.replaceChildren();
  fields.classList.remove('form-grid');
  fields.classList.add('admin-guide-fields');

  const profile = addGuideSection(fields, 'profile', 'admin.guideSectionProfile');
  addFormField(profile, 'full_name', 'admin.fullName', data.full_name ?? item.full_name, {
    required: true,
    maxLength: 150
  });
  addFormField(profile, 'full_name_km', 'admin.fullNameKhmer',
    data.full_name_km ?? item.full_name_km, { maxLength: 150 });
  addProvinceField(profile, data.province_id ?? item.province_id);
  addFormField(profile, 'years_experience', 'admin.experience',
    data.years_experience ?? item.years_experience ?? 1, {
      required: true, type: 'number', min: 0, max: 60
    });
  const selectedLanguages = data.languages || item.languages || ['km', 'en'];
  addLanguageFields(profile, selectedLanguages);

  const rates = addGuideSection(fields, 'rates', 'admin.guideSectionRates');
  addFormField(rates, 'price_half_day', 'admin.halfDayPrice',
    data.price_half_day ?? item.price_half_day ?? 20, {
      required: true, type: 'number', min: 1, max: 1000, step: 0.01
    });
  addFormField(rates, 'price_full_day', 'admin.fullDayPrice',
    data.price_full_day ?? item.price_full_day ?? 35, {
      required: true, type: 'number', min: 1, max: 1000, step: 0.01
    });
  addFormField(rates, 'multi_day_discount_percent', 'admin.discount',
    data.multi_day_discount_percent ?? item.multi_day_discount_percent ?? 10, {
      required: true, type: 'number', min: 0, max: 50
    });
  addSelectField(rates, 'is_active', 'admin.active', String(
    data.is_active ?? item.is_active ?? true
  ), [
    { value: 'true', label: 'admin.active' },
    { value: 'false', label: 'admin.inactive' }
  ]);

  const biography = addGuideSection(fields, 'biography', 'admin.guideSectionBio');
  addFormField(biography, 'bio_en', 'admin.bioEnglish', data.bio_en ?? item.bio_en, {
    required: true, multiline: true
  });
  addFormField(biography, 'bio_km', 'admin.bioKhmer', data.bio_km ?? item.bio_km, {
    multiline: true
  });
}

function captureModalValues() {
  const values = {};
  const form = document.getElementById('admin-modal-form');
  Array.from(form.elements).forEach(function (field) {
    if (!field.name) return;
    if (field.name === 'languages') {
      if (!values.languages) values.languages = [];
      if (field.checked) values.languages.push(field.value);
    } else if (field.type === 'checkbox') {
      values[field.name] = field.checked;
    } else {
      values[field.name] = field.value;
    }
  });
  return values;
}

function openAdminModal(kind, record, opener, values, preserveError) {
  modalKind = kind;
  modalRecord = record || null;
  if (opener) modalOpener = opener;
  const titleKey = kind === 'destination'
    ? (record ? 'admin.editDestination' : 'admin.addDestination')
    : (record ? 'admin.editGuide' : 'admin.addGuide');
  document.getElementById('admin-modal-title').textContent = t(titleKey);
  if (!preserveError) {
    modalErrorKey = '';
    modalErrorCode = '';
  }
  const errorElement = document.getElementById('admin-modal-error');
  errorElement.textContent = modalErrorKey
    ? t(modalErrorKey)
    : modalErrorCode
      ? translateError({ code: modalErrorCode })
      : '';
  if (kind === 'destination') {
    buildDestinationFields(record, values);
  } else {
    buildGuideFields(record, values);
  }
  const modal = document.getElementById('admin-modal');
  modal.hidden = false;
  modal.classList.add('is-open');
  const firstInput = modal.querySelector('input, select, textarea');
  if (firstInput) firstInput.focus();
}

function closeAdminModal(restoreFocus) {
  const modal = document.getElementById('admin-modal');
  if (!modal) return;
  if (destinationImagePreviewUrl) {
    URL.revokeObjectURL(destinationImagePreviewUrl);
    destinationImagePreviewUrl = '';
  }
  modal.classList.remove('is-open');
  modal.hidden = true;
  modalKind = '';
  modalRecord = null;
  modalErrorKey = '';
  modalErrorCode = '';
  if (restoreFocus !== false && modalOpener && modalOpener.isConnected) {
    modalOpener.focus();
  }
}

function readFormText(form, name) {
  const field = form.elements.namedItem(name);
  return field ? field.value.trim() : '';
}

function makeDestinationPayload(form) {
  return {
    name: readFormText(form, 'name'),
    name_km: readFormText(form, 'name_km') || null,
    province_id: Number(readFormText(form, 'province_id')),
    category: readFormText(form, 'category'),
    description: readFormText(form, 'description'),
    description_km: readFormText(form, 'description_km') || null,
    image_url: readFormText(form, 'image_url') || null,
    map_url: readFormText(form, 'map_url') || null
  };
}

function makeGuidePayload(form) {
  const languages = Array.from(form.querySelectorAll('input[name="languages"]:checked'))
    .map(function (input) { return input.value; });
  return {
    full_name: readFormText(form, 'full_name'),
    full_name_km: readFormText(form, 'full_name_km') || null,
    province_id: Number(readFormText(form, 'province_id')),
    languages: languages,
    years_experience: Number(readFormText(form, 'years_experience')),
    bio_en: readFormText(form, 'bio_en'),
    bio_km: readFormText(form, 'bio_km') || null,
    price_half_day: Number(readFormText(form, 'price_half_day')),
    price_full_day: Number(readFormText(form, 'price_full_day')),
    multi_day_discount_percent: Number(readFormText(form, 'multi_day_discount_percent')),
    is_active: readFormText(form, 'is_active') === 'true'
  };
}

async function saveAdminRecord(event) {
  event.preventDefault();
  if (savingAdminRecord || uploadingDestinationImage) return;
  const form = event.currentTarget;
  const error = document.getElementById('admin-modal-error');
  if (!form.checkValidity()) {
    modalErrorKey = 'admin.requiredFields';
    modalErrorCode = '';
    error.textContent = t(modalErrorKey);
    form.querySelector(':invalid').focus();
    return;
  }

  savingAdminRecord = true;
  const saveButton = document.getElementById('admin-modal-save');
  saveButton.disabled = true;
  saveButton.textContent = t('admin.saving');
  try {
    const isEdit = Boolean(modalRecord);
    if (modalKind === 'destination') {
      const body = makeDestinationPayload(form);
      if (isEdit) {
        await updateDestination(modalRecord.id, body, adminKey);
      } else {
        await createDestination(body, adminKey);
      }
    } else {
      const body = makeGuidePayload(form);
      if (isEdit) {
        await updateGuide(modalRecord.id, body, adminKey);
      } else {
        await createGuide(body, adminKey);
      }
    }

    const successKey = modalKind === 'destination'
      ? (isEdit ? 'admin.destinationUpdated' : 'admin.destinationCreated')
      : (isEdit ? 'admin.guideUpdated' : 'admin.guideCreated');
    closeAdminModal();
    showToast(t(successKey));
    try {
      await fetchAdminResources();
    } catch (refreshError) {
      setAdminError('admin-status', refreshError);
    }
  } catch (requestError) {
    modalErrorKey = '';
    modalErrorCode = requestError.code || 'INTERNAL_ERROR';
    error.textContent = translateError(requestError);
  } finally {
    savingAdminRecord = false;
    saveButton.disabled = false;
    saveButton.textContent = t('admin.save');
  }
}

function askDelete(kind, record) {
  pendingDelete = { kind: kind, record: record };
  const name = kind === 'destination'
    ? pick(record, 'name')
    : pick(record, 'full_name');
  const key = kind === 'destination'
    ? 'admin.confirmDelete'
    : 'admin.confirmDeleteGuide';
  document.getElementById('admin-confirmation-text').textContent =
    t(key, { name: name });
  document.getElementById('admin-confirmation').hidden = false;
  document.getElementById('admin-confirm-action').focus();
}

function hideDeleteConfirmation() {
  pendingDelete = null;
  const panel = document.getElementById('admin-confirmation');
  if (panel) panel.hidden = true;
}

async function confirmDeleteRecord() {
  if (!pendingDelete) return;
  const target = pendingDelete;
  const button = document.getElementById('admin-confirm-action');
  button.disabled = true;
  try {
    if (target.kind === 'destination') {
      await deleteDestination(target.record.id, adminKey);
    } else {
      await deleteGuide(target.record.id, adminKey);
    }
    hideDeleteConfirmation();
    showToast(t(target.kind === 'destination'
      ? 'admin.destinationDeleted'
      : 'admin.guideDeleted'));
    await fetchAdminResources();
  } catch (error) {
    setAdminError('admin-status', error);
  } finally {
    button.disabled = false;
  }
}

async function changeBookingStatus(booking, status, button) {
  if (updatingBookingCode) return;
  updatingBookingCode = booking.code;
  button.disabled = true;
  setAdminNotice('admin-status', 'admin.updatingBooking');
  renderBookings();
  try {
    await updateBookingStatus(booking.code, status, adminKey);
    if (await loadBookingsForFilters()) {
      setAdminNotice('admin-status', 'admin.bookingUpdated');
    }
  } catch (error) {
    setAdminError('admin-status', error);
  } finally {
    updatingBookingCode = '';
    renderBookings();
  }
}

function setupAdminSearch() {
  document.getElementById('admin-search').addEventListener('input', debounce(renderDestinations, 200));
  document.getElementById('destination-filter-province').addEventListener('change', renderDestinations);
  document.getElementById('destination-filter-category').addEventListener('change', renderDestinations);
  document.getElementById('admin-guide-search').addEventListener('input', debounce(renderGuides, 200));
}

function setupBookingFilters() {
  [
    'booking-filter-status',
    'booking-filter-province',
    'booking-filter-guide'
  ].forEach(function (id) {
    document.getElementById(id).addEventListener('change', loadBookingsForFilters);
  });
}

function bookingFilterParams() {
  const params = new URLSearchParams();
  const status = document.getElementById('booking-filter-status').value;
  const province = document.getElementById('booking-filter-province').value;
  const guide = document.getElementById('booking-filter-guide').value;
  if (status) params.set('status', status);
  if (province) params.set('province', province);
  if (guide) params.set('guide', guide);
  return params;
}

async function loadBookingsForFilters() {
  const requestNumber = ++bookingLoadCounter;
  bookingsLoadError = false;
  setAdminNotice('admin-status', 'admin.loadingBookings');
  try {
    const results = await getAdminBookings(bookingFilterParams(), adminKey);
    if (requestNumber !== bookingLoadCounter) return false;
    bookings = results;
    renderBookings();
    setAdminNotice('admin-status', 'admin.ready');
    return true;
  } catch (error) {
    if (requestNumber !== bookingLoadCounter) return false;
    bookings = [];
    bookingsLoadError = true;
    renderBookings();
    setAdminError('admin-status', error);
    return false;
  }
}

function handleAdminModalKeydown(event) {
  const modal = document.getElementById('admin-modal');
  if (modal.hidden) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeAdminModal();
    return;
  }
  if (event.key !== 'Tab') return;

  const focusable = Array.from(modal.querySelectorAll(
    'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)'
  ));
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function refreshVisibleAdminContent() {
  if (adminKey) {
    fillAdminSelects();
    renderDestinations();
    renderGuides();
    renderBookings();
    renderAdminOverview();
    if (modalKind) {
      const values = captureModalValues();
      const activeName = document.activeElement && document.activeElement.name;
      openAdminModal(modalKind, modalRecord, null, values, true);
      if (activeName) {
        const nextField = document.querySelector(
          '#admin-modal [name="' + activeName + '"]'
        );
        if (nextField) nextField.focus();
      }
    }
  }
  if (adminLoginStatusCode) {
    const code = adminLoginStatusCode;
    setAdminMessage('admin-login-status', translateError({
      code: code
    }), adminLoginStatusIsError);
    adminLoginStatusCode = code;
  } else if (adminLoginStatusKey) {
    const key = adminLoginStatusKey;
    setAdminMessage('admin-login-status', t(key), adminLoginStatusIsError);
    adminLoginStatusKey = key;
  } else {
    setAdminMessage('admin-login-status', '', false);
  }
  renderGuideAccountCredential();
  renderCustomerResetResult();
  if (adminStatusCode) {
    const code = adminStatusCode;
    setAdminMessage('admin-status', translateError({ code: code }), true);
    adminStatusCode = code;
  } else if (adminStatusKey) {
    const key = adminStatusKey;
    setAdminMessage('admin-status', t(key), false);
    adminStatusKey = key;
  } else {
    setAdminMessage('admin-status', '', false);
  }
  const menuButton = document.querySelector('.menu-button');
  if (menuButton) {
    menuButton.setAttribute(
      'aria-label',
      menuButton.getAttribute('aria-expanded') === 'true' ? t('nav.close') : t('nav.open')
    );
  }
}

document.addEventListener('DOMContentLoaded', function () {
  adminKey = '';
  document.getElementById('admin-login').hidden = false;
  document.getElementById('admin-console').hidden = true;
  setupMobileMenu();
  setupAdminTabs();
  setupAdminSearch();
  setupBookingFilters();
  setupAdminStatIcons();
  initAnimations();

  document.getElementById('admin-key-form').addEventListener('submit', unlockAdmin);
  document.getElementById('admin-logout').addEventListener('click', lockAdmin);
  document.getElementById('add-destination').addEventListener('click', function (event) {
    openAdminModal('destination', null, event.currentTarget);
  });
  document.getElementById('add-guide').addEventListener('click', function (event) {
    openAdminModal('guide', null, event.currentTarget);
  });
  document.getElementById('admin-modal-form').addEventListener('submit', saveAdminRecord);
  document.getElementById('admin-guide-account-form').addEventListener('submit', issueGuideAccount);
  document.getElementById('admin-customer-reset-form').addEventListener('submit', resetCustomerAccountPassword);
  document.getElementById('admin-modal-close').addEventListener('click', function () {
    closeAdminModal();
  });
  document.getElementById('admin-modal-cancel').addEventListener('click', function () {
    closeAdminModal();
  });
  document.getElementById('admin-modal').addEventListener('click', function (event) {
    if (event.target === event.currentTarget) closeAdminModal();
  });
  document.getElementById('admin-confirm-action').addEventListener('click', confirmDeleteRecord);
  document.getElementById('admin-cancel-action').addEventListener('click', hideDeleteConfirmation);
  document.addEventListener('keydown', handleAdminModalKeydown);
  document.addEventListener('languagechange', refreshVisibleAdminContent);
});
