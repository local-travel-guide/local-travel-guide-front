let currentLanguage = null;
let i18nInitialized = false;

function getLang() {
  if (currentLanguage) {
    return currentLanguage;
  }

  try {
    const savedLanguage = localStorage.getItem('ctg_lang');
    if (savedLanguage === 'en' || savedLanguage === 'km') {
      currentLanguage = savedLanguage;
      return currentLanguage;
    }
  } catch (error) {
    currentLanguage = null;
  }

  currentLanguage = navigator.language.toLowerCase().startsWith('km') ? 'km' : 'en';
  return currentLanguage;
}

function t(key, values) {
  const language = getLang();
  let text = TRANSLATIONS[language][key];

  if (text === undefined) {
    text = TRANSLATIONS.en[key];
    console.warn('Missing translation: ' + key);
  }
  if (text === undefined) {
    return key;
  }

  return String(text).replace(/\{(\w+)\}/g, function (match, name) {
    return values && values[name] !== undefined ? String(values[name]) : match;
  });
}

function getErrorTranslationKey(error) {
  const code = error && error.code;
  const key = code ? 'error.' + code : 'error.generic';
  return Object.prototype.hasOwnProperty.call(TRANSLATIONS[getLang()], key)
    ? key
    : 'error.generic';
}

function translateError(error) {
  return t(getErrorTranslationKey(error));
}

function pick(item, key) {
  if (!item) {
    return '';
  }
  if (getLang() === 'km') {
    const khmerKey = key + '_km';
    const khmerValue = item[khmerKey];
    if (typeof khmerValue === 'string' && khmerValue.trim()) {
      return khmerValue;
    }
  }
  return item[key] === null || item[key] === undefined ? '' : item[key];
}

function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach(function (element) {
    element.textContent = t(element.getAttribute('data-i18n'));
  });

  const translatedAttributes = [
    ['data-i18n-placeholder', 'placeholder'],
    ['data-i18n-aria-label', 'aria-label'],
    ['data-i18n-title', 'title'],
    ['data-i18n-alt', 'alt']
  ];

  translatedAttributes.forEach(function (pair) {
    document.querySelectorAll('[' + pair[0] + ']').forEach(function (element) {
      element.setAttribute(pair[1], t(element.getAttribute(pair[0])));
    });
  });

  document.documentElement.lang = getLang();
  document.querySelectorAll('[data-lang]').forEach(function (button) {
    button.setAttribute('aria-pressed', button.getAttribute('data-lang') === getLang()
      ? 'true'
      : 'false');
  });
  if (typeof updateFavoriteCount === 'function') {
    updateFavoriteCount();
  }
}

function setLang(code) {
  if (code !== 'en' && code !== 'km') {
    throw new TypeError('Language must be en or km');
  }
  if (code === getLang()) {
    return;
  }

  currentLanguage = code;
  try {
    localStorage.setItem('ctg_lang', code);
  } catch (error) {
    currentLanguage = code;
  }

  document.documentElement.lang = code;
  applyTranslations();
  const toast = document.querySelector('.toast');
  if (toast) {
    toast.className = 'toast';
    toast.textContent = '';
  }
  document.dispatchEvent(new Event('languagechange'));
}

function initI18n() {
  if (i18nInitialized) {
    return;
  }
  i18nInitialized = true;
  document.documentElement.lang = getLang();
  applyTranslations();

  document.querySelectorAll('[data-lang]').forEach(function (button) {
    button.addEventListener('click', function () {
      setLang(button.getAttribute('data-lang'));
    });
  });
}

document.addEventListener('DOMContentLoaded', initI18n);
