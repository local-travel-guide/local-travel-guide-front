let directoryGuides = [];
let directoryGuidesError = null;
let directoryGuidesLoading = true;
let directoryGuidesController = null;
let directoryGuidesRequestId = 0;
let directoryGuideProvinces = [];

function setupGuidesDirectoryMenu() {
  const button = document.querySelector('.menu-button');
  const menu = document.querySelector('.nav-menu');
  if (!button || !menu) return;
  button.addEventListener('click', function () {
    const open = menu.classList.toggle('is-open');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    button.setAttribute('aria-label', t(open ? 'nav.close' : 'nav.open'));
  });
}

function renderGuidesDirectory() {
  const grid = document.getElementById('guides-grid');
  const count = document.getElementById('guides-results-count');
  grid.replaceChildren();
  grid.setAttribute('aria-busy', directoryGuidesLoading ? 'true' : 'false');
  if (directoryGuidesLoading) {
    count.textContent = t('province.guidesLoading');
    for (let index = 0; index < 6; index += 1) {
      grid.append(el('div', {
        class: 'skeleton-card guide-skeleton',
        attrs: { 'aria-hidden': 'true' }
      }, el('div', { class: 'skeleton-line' }), el('div', { class: 'skeleton-line' })));
    }
    return;
  }
  if (directoryGuidesError) {
    count.textContent = '';
    const panel = el('div', { class: 'state-panel' },
      el('h3', { text: t('province.guidesLoadError') }),
      el('p', { text: translateError(directoryGuidesError) })
    );
    const retry = el('button', {
      class: 'button',
      text: t('common.retry'),
      attrs: { type: 'button' }
    });
    retry.addEventListener('click', loadDirectoryGuides);
    panel.append(retry);
    grid.append(panel);
    return;
  }
  const date = document.getElementById('guides-date').value;
  if (date) {
    const availableCount = directoryGuides.filter(function (guide) {
      return guide.available === true;
    }).length;
    count.textContent = t('province.guideAvailabilityCount', {
      available: formatNumber(availableCount),
      total: formatNumber(directoryGuides.length)
    });
  } else {
    count.textContent = t('guides.count', { n: formatNumber(directoryGuides.length) });
  }
  if (directoryGuides.length === 0) {
    grid.append(el('div', { class: 'state-panel' },
      el('h3', { text: t('province.noGuides') }),
      el('p', { text: t('province.noGuidesText') })
    ));
    return;
  }
  directoryGuides.forEach(function (guide) {
    const card = createGuideCard(guide);
    const provinceLink = el('a', {
      class: 'guide-province-link',
      attrs: { href: 'province.html?id=' + encodeURIComponent(guide.province_id) + '#guides' }
    });
    provinceLink.append(
      createIcon('pin'),
      el('span', { text: pick(guide, 'province_name') })
    );
    card.querySelector('.guide-card-actions').append(provinceLink);
    grid.append(card);
  });
}

async function loadDirectoryGuides() {
  const requestId = ++directoryGuidesRequestId;
  if (directoryGuidesController) directoryGuidesController.abort();
  directoryGuidesController = new AbortController();
  directoryGuidesLoading = true;
  directoryGuidesError = null;
  renderGuidesDirectory();
  const params = new URLSearchParams();
  const province = document.getElementById('guides-province').value;
  const language = document.getElementById('guides-language').value;
  const sort = document.getElementById('guides-sort').value;
  const date = document.getElementById('guides-date').value;
  const session = document.getElementById('guides-session').value;
  if (province) params.set('province', province);
  if (language) params.set('language', language);
  params.set('sort', sort);
  if (date) {
    params.set('date', date);
    params.set('session', session);
  }
  try {
    directoryGuides = await getGuides(params, directoryGuidesController.signal);
    if (requestId !== directoryGuidesRequestId) return;
    directoryGuidesLoading = false;
    renderGuidesDirectory();
  } catch (error) {
    if (error.name === 'AbortError' || requestId !== directoryGuidesRequestId) return;
    directoryGuidesError = error;
    directoryGuidesLoading = false;
    renderGuidesDirectory();
  }
}

async function loadGuideDirectoryProvinces() {
  const select = document.getElementById('guides-province');
  const query = new URLSearchParams(location.search);
  const selected = query.get('province') || '';
  const dateInput = document.getElementById('guides-date');
  const sessionSelect = document.getElementById('guides-session');
  dateInput.min = todayInCambodia();
  const date = query.get('date');
  if (date) dateInput.value = date;
  const session = query.get('session');
  if (session && SESSION_CODES.includes(session)) sessionSelect.value = session;
  try {
    directoryGuideProvinces = await getProvinces();
    directoryGuideProvinces.forEach(function (province) {
      select.append(el('option', {
        text: pick(province, 'name'),
        attrs: { value: String(province.id) }
      }));
    });
    select.value = selected;
  } catch (error) {
    showToast(translateError(error), 'error');
  }
}

function updateGuideDirectoryLanguage() {
  document.title = t('guides.title');
  const select = document.getElementById('guides-province');
  const selected = select.value;
  if (select.options.length > 1) {
    select.options[0].textContent = t('guides.allProvinces');
    Array.from(select.options).slice(1).forEach(function (option) {
      const province = directoryGuideProvinces.find(function (item) {
        return String(item.id) === option.value;
      });
      if (province) option.textContent = pick(province, 'name');
    });
    select.value = selected;
  }
  renderGuidesDirectory();
}

document.addEventListener('DOMContentLoaded', function () {
  setupGuidesDirectoryMenu();
  initAnimations();
  ['guides-province', 'guides-date', 'guides-session', 'guides-language', 'guides-sort'].forEach(function (id) {
    document.getElementById(id).addEventListener('change', loadDirectoryGuides);
  });
  loadGuideDirectoryProvinces().then(loadDirectoryGuides);
  document.addEventListener('languagechange', updateGuideDirectoryLanguage);
});
