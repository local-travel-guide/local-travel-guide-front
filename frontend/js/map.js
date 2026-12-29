const MAP_SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const MAP_SMALL_AREAS = ['KH-8', 'KH-12', 'KH-23', 'KH-24'];
const MAP_LABEL_OFFSETS = {
  'KH-3': { x: 8, y: -18 },
  'KH-4': { x: -10, y: 12 },
  'KH-5': { x: -22, y: -12 },
  'KH-7': { x: -8, y: 25 },
  'KH-8': { x: 5, y: 24 },
  'KH-9': { x: -5, y: 8 },
  'KH-12': { x: 29, y: -25 },
  'KH-14': { x: 32, y: 14 },
  'KH-18': { x: -22, y: -8 },
  'KH-20': { x: 18, y: 22 },
  'KH-21': { x: 35, y: 23 },
  'KH-23': { x: 18, y: 25 },
  'KH-24': { x: -20, y: -8 },
  'KH-25': { x: 24, y: 12 }
};

let mapProvinces = [];
let selectedMapProvince = null;
let mapFeatureCache = Object.create(null);
let mapGroups = Object.create(null);
let mapLayer = null;
let mapLabelGroups = Object.create(null);
let mapLabelLayer = null;
let mapContent = null;
let mapHoveredProvince = null;
let lastMapTrigger = null;
let mapInitialized = false;
let mapEventsInitialized = false;

function createMapSvgElement(name, attributes) {
  const element = document.createElementNS(MAP_SVG_NAMESPACE, name);
  Object.keys(attributes || {}).forEach(function (key) {
    element.setAttribute(key, attributes[key]);
  });
  return element;
}

function getMapProvinceByCode(code) {
  return mapProvinces.find(function (province) {
    return province.code === code;
  }) || null;
}

function getMapProvinceLabel(province) {
  return pick(province, 'name');
}

function getMapLabel(province) {
  return t('map.label.' + province.code);
}

function getMapProvinceAriaLabel(province) {
  return t('map.provinceAriaLabel', {
    province: getMapProvinceLabel(province),
    places: formatNumber(Number(province.destination_count || 0)),
    guides: formatNumber(Number(province.guide_count || 0))
  });
}

function updateMapHash(code) {
  const hash = code ? '#' + encodeURIComponent(code) : '';
  history.replaceState(null, '', window.location.pathname + window.location.search + hash);
}

function createMapProvinceGroup(shape, province, index) {
  const labelOffset = MAP_LABEL_OFFSETS[province.code] || { x: 0, y: 0 };
  const labelX = shape.labelX + labelOffset.x;
  const labelY = shape.labelY + labelOffset.y;
  const group = createMapSvgElement('g', {
    class: 'map-province',
    tabindex: '0',
    role: 'button',
    'aria-pressed': 'false',
    'aria-describedby': 'province-map-tooltip',
    'aria-label': getMapProvinceAriaLabel(province),
    'data-code': province.code,
    'data-center-x': shape.labelX,
    'data-center-y': shape.labelY
  });
  const region = createMapSvgElement('path', {
    class: 'province-shape' + (province.is_capital ? ' province-shape--capital' : ''),
    d: shape.d
  });
  const labelGroup = createMapSvgElement('g', {
    class: 'province-label-group',
    'data-code': province.code,
    'aria-hidden': 'true'
  });
  const label = createMapSvgElement('text', {
    class: 'province-label',
    x: labelX,
    y: labelY,
    'text-anchor': 'middle',
    'dominant-baseline': 'middle'
  });
  label.textContent = getMapLabel(province);
  mapLabelGroups[province.code] = labelGroup;
  let activePointerId = null;
  let pointerSelectionHandled = false;
  group.append(region);
  if (Math.hypot(labelOffset.x, labelOffset.y) >= 18) {
    labelGroup.append(createMapSvgElement('line', {
      class: 'province-label-leader',
      x1: shape.labelX,
      y1: shape.labelY,
      x2: labelX,
      y2: labelY
    }));
  }
  labelGroup.append(label);
  mapLabelLayer.append(labelGroup);
  group.append(createMapSvgElement('circle', {
    class: 'province-selection-ring',
    cx: shape.labelX,
    cy: shape.labelY,
    r: '37',
    'aria-hidden': 'true'
  }));

  if (MAP_SMALL_AREAS.indexOf(province.code) !== -1) {
    group.append(createMapSvgElement('circle', {
      class: 'province-marker-hit-area',
      cx: shape.labelX,
      cy: shape.labelY,
      r: '24'
    }));
    group.append(createMapSvgElement('circle', {
      class: province.is_capital ? 'province-marker province-marker--capital' : 'province-marker',
      cx: shape.labelX,
      cy: shape.labelY,
      r: province.is_capital ? '9' : '7'
    }));
  }

  group.style.animationDelay = prefersReducedMotion() ? '0ms' : Math.min(index * 20, 480) + 'ms';
  group.addEventListener('pointerenter', function (event) {
    mapHoveredProvince = province;
    group.classList.add('province--hover');
    mapLayer.append(group);
    showMapTooltip(province, event, group);
  });
  group.addEventListener('pointermove', function (event) {
    if (mapHoveredProvince === province) {
      showMapTooltip(province, event, group);
    }
  });
  group.addEventListener('pointerleave', function () {
    if (document.activeElement !== group) {
      group.classList.remove('province--hover');
      if (mapHoveredProvince === province) {
        mapHoveredProvince = null;
        hideMapTooltip();
      }
    }
  });
  group.addEventListener('focusin', function () {
    mapHoveredProvince = province;
    group.classList.add('province--hover');
    mapLayer.append(group);
    showMapTooltip(province, null, group);
  });
  group.addEventListener('focusout', function () {
    group.classList.remove('province--hover');
    if (mapHoveredProvince === province) {
      mapHoveredProvince = null;
      hideMapTooltip();
    }
  });
  group.addEventListener('pointerdown', function (event) {
    if (event.button === 0 && event.isPrimary) {
      activePointerId = event.pointerId;
      pointerSelectionHandled = false;
    }
  });
  group.addEventListener('pointerup', function (event) {
    if (event.pointerId !== activePointerId) return;
    activePointerId = null;
    pointerSelectionHandled = true;
    selectMapProvince(province.code, group, true);
  });
  group.addEventListener('pointercancel', function () {
    activePointerId = null;
    pointerSelectionHandled = false;
  });
  group.addEventListener('click', function (event) {
    if (pointerSelectionHandled && event.detail > 0) {
      pointerSelectionHandled = false;
      return;
    }
    selectMapProvince(province.code, group, true);
  });
  group.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectMapProvince(province.code, group, true);
    }
  });
  mapGroups[province.code] = group;
  return group;
}

function renderProvinceMap() {
  const svg = document.getElementById('cambodia-map');
  if (!svg) return;

  svg.hidden = false;
  svg.replaceChildren();
  svg.setAttribute('viewBox', getCurrentMapViewbox());
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', t('map.ariaLabel'));
  const title = createMapSvgElement('title', { id: 'cambodia-map-title' });
  title.textContent = t('map.ariaLabel');
  svg.setAttribute('aria-labelledby', 'cambodia-map-title');
  svg.append(title);

  mapContent = createMapSvgElement('g', { class: 'province-map-content' });
  mapLayer = createMapSvgElement('g', { class: 'province-map-layer' });
  mapLabelLayer = createMapSvgElement('g', {
    class: 'province-label-layer',
    'aria-hidden': 'true'
  });
  mapGroups = Object.create(null);
  mapLabelGroups = Object.create(null);

  PROVINCE_SHAPES.forEach(function (shape, index) {
    const province = mapProvinces.find(function (item) {
      return item.code === shape.code;
    });
    if (!province) return;
    mapLayer.append(createMapProvinceGroup(shape, province, index));
  });

  mapContent.append(mapLayer);
  mapContent.append(mapLabelLayer);
  svg.append(mapContent);
  updateMapProvinceStates();
  if (selectedMapProvince) {
    zoomToMapProvince(selectedMapProvince.code);
  }
}

function renderMapAlternatives() {
  const select = document.getElementById('province-map-select');
  const chips = document.getElementById('province-chip-grid');
  if (!select || !chips) return;

  const selectedCode = selectedMapProvince ? selectedMapProvince.code : '';
  const placeholder = el('option', {
    text: t('map.selectPlaceholder'),
    attrs: { value: '', 'data-i18n': 'map.selectPlaceholder' }
  });
  select.replaceChildren(placeholder);
  chips.replaceChildren();

  mapProvinces.forEach(function (province) {
    const selected = province.code === selectedCode;
    select.append(el('option', {
      text: pick(province, 'name'),
      attrs: { value: province.code }
    }));

    const chip = el('button', {
      class: 'province-map-chip' + (selected ? ' is-active' : ''),
      text: pick(province, 'name'),
      attrs: {
        type: 'button',
        'aria-pressed': selected ? 'true' : 'false',
        'aria-label': t('map.selectProvince', { province: pick(province, 'name') })
      }
    });
    chip.addEventListener('click', function () {
      selectMapProvince(province.code, chip, true);
    });
    chips.append(chip);
  });

  select.value = selectedCode;
}

function updateMapProvinceStates() {
  Object.keys(mapGroups).forEach(function (code) {
    const group = mapGroups[code];
    const isSelected = selectedMapProvince && selectedMapProvince.code === code;
    const labelGroup = mapLabelGroups[code];
    group.classList.toggle('province--active', Boolean(isSelected));
    group.classList.toggle('province--dim', Boolean(selectedMapProvince && !isSelected));
    if (labelGroup) {
      labelGroup.classList.toggle('province--active', Boolean(isSelected));
      labelGroup.classList.toggle(
        'province--dim',
        Boolean(selectedMapProvince && !isSelected)
      );
    }
    group.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    const province = getMapProvinceByCode(code);
    if (province) group.setAttribute('aria-label', getMapProvinceAriaLabel(province));
  });
}

function showMapTooltip(province, event, group) {
  const tooltip = document.getElementById('province-map-tooltip');
  const canvas = document.querySelector('.map-canvas');
  if (!tooltip || !canvas) return;

  tooltip.replaceChildren(
    el('strong', { text: getMapProvinceLabel(province) }),
    el('span', {
      text: t('map.countLine', {
        places: formatNumber(Number(province.destination_count || 0)),
        guides: formatNumber(Number(province.guide_count || 0))
      })
    })
  );
  tooltip.setAttribute('aria-hidden', 'false');
  tooltip.classList.add('is-visible');

  const canvasRect = canvas.getBoundingClientRect();
  const targetRect = group.getBoundingClientRect();
  const pointerX = event ? event.clientX - canvasRect.left : targetRect.left + targetRect.width / 2 - canvasRect.left;
  const pointerY = event ? event.clientY - canvasRect.top : targetRect.top - canvasRect.top;
  const left = Math.max(12, Math.min(pointerX + 12, canvasRect.width - tooltip.offsetWidth - 12));
  const top = Math.max(12, Math.min(pointerY + 12, canvasRect.height - tooltip.offsetHeight - 12));
  tooltip.style.left = left + 'px';
  tooltip.style.top = top + 'px';
}

function hideMapTooltip() {
  const tooltip = document.getElementById('province-map-tooltip');
  if (!tooltip) return;
  tooltip.classList.remove('is-visible');
  tooltip.setAttribute('aria-hidden', 'true');
}

function zoomToMapProvince(code) {
  if (!mapContent || prefersReducedMotion()) return;
  const group = mapGroups[code];
  if (!group) return;

  const scale = 1.28;
  const viewbox = document.getElementById('cambodia-map').getAttribute('viewBox')
    .split(' ')
    .map(Number);
  const centerX = Number(group.getAttribute('data-center-x'));
  const centerY = Number(group.getAttribute('data-center-y'));
  const translateX = viewbox[0] + viewbox[2] / 2 - centerX * scale;
  const translateY = viewbox[1] + viewbox[3] / 2 - centerY * scale;
  mapContent.setAttribute(
    'transform',
    'translate(' + translateX + ' ' + translateY + ') scale(' + scale + ')'
  );
}

function resetMapZoom() {
  if (mapContent) mapContent.removeAttribute('transform');
}

function updateMobileMapPanel() {
  const panel = document.getElementById('province-map-panel');
  const backdrop = document.getElementById('province-map-backdrop');
  if (!panel || !backdrop) return;

  const mobile = window.matchMedia('(max-width: 767px)').matches;
  const isOpen = Boolean(selectedMapProvince);
  panel.classList.toggle('is-open', mobile && isOpen);
  panel.classList.toggle('is-hidden-mobile', mobile && !isOpen);
  backdrop.hidden = !(mobile && isOpen);

  if (mobile && isOpen) {
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
  } else {
    panel.setAttribute('role', 'complementary');
    panel.removeAttribute('aria-modal');
  }
}

function getCurrentMapViewbox() {
  return MAP_VIEWBOX;
}

function updateMapViewport() {
  const svg = document.getElementById('cambodia-map');
  if (!svg || !mapInitialized) return;
  svg.setAttribute('viewBox', getCurrentMapViewbox());
  if (selectedMapProvince) {
    zoomToMapProvince(selectedMapProvince.code);
  }
}

function selectMapProvince(code, trigger, updateHash) {
  const province = getMapProvinceByCode(code);
  if (!province) return;

  selectedMapProvince = province;
  lastMapTrigger = trigger || null;
  hideMapTooltip();
  renderMapAlternatives();
  updateMapProvinceStates();
  zoomToMapProvince(code);
  renderMapPanel();
  updateMobileMapPanel();
  if (updateHash) updateMapHash(code);

  if (trigger && window.matchMedia('(max-width: 767px)').matches) {
    document.getElementById('province-map-close').focus();
  }

  if (!mapFeatureCache[code]) {
    loadFeaturedPlaces(province);
  }
}

function closeMapPanel() {
  selectedMapProvince = null;
  mapHoveredProvince = null;
  resetMapZoom();
  hideMapTooltip();
  renderMapAlternatives();
  updateMapProvinceStates();
  renderMapPanel();
  updateMobileMapPanel();
  updateMapHash('');

  if (lastMapTrigger && document.contains(lastMapTrigger)) {
    lastMapTrigger.focus();
  }
  lastMapTrigger = null;
}

function renderFeaturedLoading(container) {
  container.replaceChildren();
  container.setAttribute('aria-busy', 'true');
  for (let index = 0; index < 3; index += 1) {
    const skeleton = el('div', {
      class: 'map-feature-skeleton',
      attrs: { 'aria-hidden': 'true' }
    });
    skeleton.append(
      el('span', { class: 'skeleton-block' }),
      el('span', { class: 'skeleton-line' })
    );
    container.append(skeleton);
  }
  container.append(el('span', {
    class: 'visually-hidden',
    text: t('map.loading')
  }));
}

function createFeaturedPlaceCard(destination) {
  const card = el('a', {
    class: 'map-feature-card',
    attrs: {
      href: 'destination.html?id=' + encodeURIComponent(destination.id)
    }
  });
  const image = el('img', {
    attrs: {
      src: resolveImage(destination.image_url),
      alt: pick(destination, 'name'),
      loading: 'lazy',
      decoding: 'async'
    }
  });
  setupDestinationPhotoGuard(image);

  const copy = el('span', { class: 'map-feature-copy' });
  copy.append(
    el('span', { class: 'map-feature-category', text: t('category.' + destination.category) }),
    el('strong', { text: pick(destination, 'name') })
  );
  if (destination.average_rating !== null && destination.average_rating !== undefined) {
    copy.append(el('span', {
      class: 'map-feature-rating',
      text: '★ ' + formatNumber(Number(destination.average_rating), {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
      })
    }));
  }
  card.append(image, copy);
  return card;
}

function renderMapPanel() {
  const title = document.getElementById('province-map-panel-title');
  const counts = document.getElementById('province-map-counts');
  const featured = document.getElementById('province-map-featured');
  const explore = document.getElementById('province-map-explore');
  const guides = document.getElementById('province-map-guides');
  if (!title || !counts || !featured || !explore || !guides) return;

  featured.setAttribute('aria-busy', 'false');
  if (!selectedMapProvince) {
    title.textContent = t('map.panel.emptyTitle');
    counts.textContent = t('map.panel.emptyText');
    featured.replaceChildren();
    explore.href = 'province.html';
    guides.href = 'province.html#guides';
    explore.setAttribute('aria-disabled', 'true');
    guides.setAttribute('aria-disabled', 'true');
    explore.setAttribute('tabindex', '-1');
    guides.setAttribute('tabindex', '-1');
    return;
  }

  const province = selectedMapProvince;
  title.textContent = getMapProvinceLabel(province);
  counts.textContent = t('map.countLine', {
    places: formatNumber(Number(province.destination_count || 0)),
    guides: formatNumber(Number(province.guide_count || 0))
  });
  explore.href = 'province.html?id=' + encodeURIComponent(province.id);
  guides.href = 'province.html?id=' + encodeURIComponent(province.id) + '#guides';
  explore.removeAttribute('aria-disabled');
  guides.removeAttribute('aria-disabled');
  explore.removeAttribute('tabindex');
  guides.removeAttribute('tabindex');

  const result = mapFeatureCache[province.code];
  if (!result || result.loading) {
    renderFeaturedLoading(featured);
    return;
  }
  if (result.error) {
    featured.replaceChildren(
      el('p', { class: 'map-panel-message', text: t('map.panel.loadError') })
    );
    const retry = el('button', {
      class: 'button button-secondary',
      text: t('common.retry'),
      attrs: { type: 'button' }
    });
    retry.addEventListener('click', function () {
      loadFeaturedPlaces(province);
    });
    featured.append(retry);
    return;
  }
  if (result.places.length === 0) {
    featured.replaceChildren(el('p', {
      class: 'map-panel-message',
      text: t('map.panel.noPlaces')
    }));
    return;
  }

  featured.replaceChildren();
  featured.append(el('h4', {
    class: 'map-featured-title',
    text: t('map.panel.featured')
  }));
  result.places.forEach(function (destination) {
    featured.append(createFeaturedPlaceCard(destination));
  });
}

async function loadFeaturedPlaces(province) {
  mapFeatureCache[province.code] = { loading: true };
  if (selectedMapProvince && selectedMapProvince.code === province.code) {
    renderMapPanel();
  }

  const params = new URLSearchParams();
  params.set('province', String(province.id));
  params.set('sort', 'rating');
  params.set('limit', '3');
  try {
    const result = await getDestinationsWithPhotos(params, null);
    mapFeatureCache[province.code] = { places: result.data };
  } catch (error) {
    mapFeatureCache[province.code] = { error: error };
  }
  if (selectedMapProvince && selectedMapProvince.code === province.code) {
    renderMapPanel();
  }
}

function setMapStatus(message, isError) {
  const status = document.getElementById('province-map-status');
  if (!status) return;
  status.replaceChildren();
  status.classList.toggle('is-error', Boolean(isError));
  if (message) status.append(el('span', { text: message }));
  if (isError) {
    const retry = el('button', {
      class: 'button button-secondary',
      text: t('common.retry'),
      attrs: { type: 'button' }
    });
    retry.addEventListener('click', initializeProvinceMap);
    status.append(retry);
  }
}

function syncMapSelectionFromHash() {
  const code = window.location.hash.slice(1);
  if (/^KH-(?:[1-9]|1[0-9]|2[0-5])$/.test(code) && getMapProvinceByCode(code)) {
    if (!selectedMapProvince || selectedMapProvince.code !== code) {
      selectMapProvince(code, null, false);
    }
  } else if (selectedMapProvince) {
    closeMapPanel();
  }
}

function handleMapPanelKeydown(event) {
  if (!selectedMapProvince) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    closeMapPanel();
    return;
  }
  if (event.key !== 'Tab' || !window.matchMedia('(max-width: 767px)').matches) return;

  const panel = document.getElementById('province-map-panel');
  const focusable = Array.from(panel.querySelectorAll(
    'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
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

async function initializeProvinceMap() {
  const status = document.getElementById('province-map-status');
  if (!status) return;
  setMapStatus(t('map.loading'), false);

  try {
    mapProvinces = await fetchAllProvinces();
    renderMapAlternatives();
    if (!mapEventsInitialized) {
      const select = document.getElementById('province-map-select');
      select.addEventListener('change', function () {
        if (select.value) {
          selectMapProvince(select.value, select, true);
        } else {
          closeMapPanel();
        }
      });

      document.getElementById('province-map-close').addEventListener('click', closeMapPanel);
      document.getElementById('province-map-reset').addEventListener('click', closeMapPanel);
      document.getElementById('province-map-backdrop').addEventListener('click', closeMapPanel);
      document.addEventListener('keydown', handleMapPanelKeydown);
      window.addEventListener('resize', function () {
        updateMobileMapPanel();
        updateMapViewport();
      });
      window.addEventListener('hashchange', syncMapSelectionFromHash);
      mapEventsInitialized = true;
    }

    try {
      renderProvinceMap();
      setMapStatus('', false);
    } catch (error) {
      document.getElementById('cambodia-map').hidden = true;
      setMapStatus(t('map.loadError'), true);
    }
    mapInitialized = true;
    updateMobileMapPanel();
    updateMapViewport();
    syncMapSelectionFromHash();
  } catch (error) {
    setMapStatus(t('map.loadError'), true);
  }
}

document.addEventListener('languagechange', function () {
  if (!mapInitialized) return;
  mapHoveredProvince = null;
  hideMapTooltip();
  renderMapAlternatives();
  renderProvinceMap();
  renderMapPanel();
  updateMobileMapPanel();
});
