function ApiError(message, code, status) {
  this.name = 'ApiError';
  this.message = message;
  this.code = code || '';
  this.status = status;
}

ApiError.prototype = Object.create(Error.prototype);
ApiError.prototype.constructor = ApiError;

function getAuthToken() {
  try {
    return sessionStorage.getItem('ctg_auth_token') || '';
  } catch (error) {
    return '';
  }
}

function setAuthToken(token, account) {
  try {
    if (token) sessionStorage.setItem('ctg_auth_token', token);
    else sessionStorage.removeItem('ctg_auth_token');
  } catch (error) {
    throw new Error('This browser cannot keep a sign-in session for this tab.');
  }
  document.dispatchEvent(new CustomEvent('authstatechange', {
    detail: { account: account || null }
  }));
}

async function apiRequest(path, options) {
  try {
    const requestOptions = Object.assign({ headers: {} }, options || {});
    requestOptions.headers = Object.assign({}, requestOptions.headers);
    const token = getAuthToken();
    if (token) requestOptions.headers.Authorization = 'Bearer ' + token;
    const response = await fetch(API_URL + path, requestOptions);
    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new ApiError(t('error.generic'), 'INTERNAL_ERROR', response.status);
    }

    if (!response.ok) {
      const requestError = new ApiError(
        '',
        data && data.code,
        response.status
      );
      requestError.message = translateError(requestError);
      throw requestError;
    }
    return { data: data, response: response };
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error;
    }
    if (error instanceof TypeError) {
      const networkError = new ApiError(t('error.generic'), 'NETWORK_ERROR', 0);
      throw networkError;
    }
    throw error;
  }
}

async function getProvinces() {
  const result = await apiRequest('/provinces');
  return result.data;
}

async function getProvince(id) {
  const result = await apiRequest('/provinces/' + encodeURIComponent(id));
  return result.data;
}

async function getDestinations(params, signal) {
  const query = params.toString();
  const result = await apiRequest('/destinations' + (query ? '?' + query : ''),
    { signal: signal });
  return { data: result.data, total: result.response.headers.get('X-Total-Count') };
}

async function getDestinationsWithPhotos(params, signal) {
  function throwIfAborted() {
    if (signal && signal.aborted) {
      const error = new Error('The operation was aborted.');
      error.name = 'AbortError';
      throw error;
    }
  }

  const filters = new URLSearchParams(params.toString());
  const limit = Number(filters.get('limit')) || null;
  const requestedPage = Number(filters.get('page')) || 1;
  filters.delete('limit');
  filters.delete('page');

  const allDestinations = [];
  let page = 1;
  let expectedTotal = Infinity;
  while (allDestinations.length < expectedTotal) {
    const pageParams = new URLSearchParams(filters.toString());
    pageParams.set('limit', '100');
    pageParams.set('page', String(page));
    const result = await getDestinations(pageParams, signal);
    allDestinations.push(...result.data);
    expectedTotal = Number(result.total);
    if (!result.data.length || !Number.isFinite(expectedTotal)) break;
    page += 1;
  }

  throwIfAborted();
  const photoChecks = await Promise.all(allDestinations.map(function (destination) {
    return hasDestinationPhoto(destination);
  }));
  throwIfAborted();
  const destinationsWithPhotos = allDestinations.filter(function (destination, index) {
    return photoChecks[index];
  });
  const isUnfiltered = !filters.has('search') &&
    !filters.has('province') &&
    !filters.has('category');
  if (isUnfiltered && typeof updateFavoriteCount === 'function') {
    updateFavoriteCount(destinationsWithPhotos.map(function (destination) {
      return Number(destination.id);
    }));
  }
  const offset = limit ? (requestedPage - 1) * limit : 0;
  const data = limit
    ? destinationsWithPhotos.slice(offset, offset + limit)
    : destinationsWithPhotos;
  return { data: data, total: destinationsWithPhotos.length };
}

async function getDestination(id) {
  const result = await apiRequest('/destinations/' + encodeURIComponent(id));
  return result.data;
}

async function getReviews(id) {
  const result = await apiRequest('/destinations/' + encodeURIComponent(id) + '/reviews');
  return result.data;
}

async function postReview(id, body) {
  const result = await apiRequest('/destinations/' + encodeURIComponent(id) + '/reviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return result.data;
}

async function createDestination(body, adminKey) {
  const result = await apiRequest('/destinations', adminRequestOptions(adminKey, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }));
  return result.data;
}

async function updateDestination(id, body, adminKey) {
  const result = await apiRequest(
    '/destinations/' + encodeURIComponent(id),
    adminRequestOptions(adminKey, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
  );
  return result.data;
}

async function deleteDestination(id, adminKey) {
  const result = await apiRequest(
    '/destinations/' + encodeURIComponent(id),
    adminRequestOptions(adminKey, { method: 'DELETE' })
  );
  return result.data;
}

async function getGuides(params, signal) {
  const query = params ? params.toString() : '';
  const result = await apiRequest('/guides' + (query ? '?' + query : ''),
    { signal: signal });
  return result.data;
}

async function getAdminGuides(adminKey) {
  const result = await apiRequest('/guides/admin', adminRequestOptions(adminKey));
  return result.data;
}

async function getGuide(id) {
  const result = await apiRequest('/guides/' + encodeURIComponent(id));
  return result.data;
}

function adminRequestOptions(adminKey, options) {
  const requestOptions = Object.assign({ headers: {} }, options || {});
  if (adminKey) {
    requestOptions.headers['X-Admin-Key'] = adminKey;
  }
  return requestOptions;
}

async function createGuide(body, adminKey) {
  const result = await apiRequest('/guides', adminRequestOptions(adminKey, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }));
  return result.data;
}

async function uploadDestinationImage(file, adminKey) {
  const result = await apiRequest('/admin/uploads/destinations',
    adminRequestOptions(adminKey, {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file
    }));
  return result.data;
}

async function updateGuide(id, body, adminKey) {
  const result = await apiRequest('/guides/' + encodeURIComponent(id),
    adminRequestOptions(adminKey, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }));
  return result.data;
}

async function deleteGuide(id, adminKey) {
  const result = await apiRequest('/guides/' + encodeURIComponent(id),
    adminRequestOptions(adminKey, { method: 'DELETE' }));
  return result.data;
}

async function createBooking(body) {
  const result = await apiRequest('/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return result.data;
}

async function registerCustomer(body) {
  const result = await apiRequest('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  setAuthToken(result.data.token, result.data.account);
  return result.data;
}

async function loginAccount(body) {
  const result = await apiRequest('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  setAuthToken(result.data.token, result.data.account);
  return result.data;
}

async function getCurrentAccount() {
  const result = await apiRequest('/auth/me');
  return result.data;
}

async function logoutAccount() {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
  } finally {
    setAuthToken('');
  }
}

async function changeAccountPassword(body) {
  const result = await apiRequest('/auth/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return result.data;
}

async function getMyBookings() {
  const result = await apiRequest('/account/bookings');
  return result.data;
}

async function cancelMyBooking(code) {
  const result = await apiRequest('/account/bookings/' + encodeURIComponent(code) + '/cancel', {
    method: 'POST'
  });
  return result.data;
}

async function getAccountFavorites() {
  const result = await apiRequest('/account/favorites');
  return result.data;
}

async function saveAccountFavorite(destinationId) {
  const result = await apiRequest(
    '/account/favorites/' + encodeURIComponent(destinationId),
    { method: 'POST' }
  );
  return result.data;
}

async function removeAccountFavorite(destinationId) {
  const result = await apiRequest(
    '/account/favorites/' + encodeURIComponent(destinationId),
    { method: 'DELETE' }
  );
  return result.data;
}

async function getGuideBookings() {
  const result = await apiRequest('/guide/bookings');
  return result.data;
}

async function updateGuideBookingStatus(code, status) {
  const result = await apiRequest(
    '/guide/bookings/' + encodeURIComponent(code) + '/status',
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: status })
    }
  );
  return result.data;
}

async function createGuideAccount(id, email, adminKey) {
  const result = await apiRequest(
    '/admin/guides/' + encodeURIComponent(id) + '/account',
    adminRequestOptions(adminKey, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email })
    })
  );
  return result.data;
}

async function resetCustomerPassword(email, adminKey) {
  const result = await apiRequest(
    '/admin/accounts/customer-password',
    adminRequestOptions(adminKey, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email })
    })
  );
  return result.data;
}

async function getBooking(code) {
  const result = await apiRequest('/bookings/' + encodeURIComponent(code));
  return result.data;
}

async function cancelBooking(code) {
  const result = await apiRequest('/bookings/' + encodeURIComponent(code) + '/cancel', {
    method: 'POST'
  });
  return result.data;
}

async function getAdminBookings(params, adminKey) {
  const query = params ? params.toString() : '';
  const result = await apiRequest('/bookings' + (query ? '?' + query : ''),
    adminRequestOptions(adminKey));
  return result.data;
}

async function updateBookingStatus(code, status, adminKey) {
  const result = await apiRequest(
    '/bookings/' + encodeURIComponent(code) + '/status',
    adminRequestOptions(adminKey, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: status })
    })
  );
  return result.data;
}
