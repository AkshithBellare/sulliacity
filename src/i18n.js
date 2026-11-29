/**
 * Bilingual UI dictionary (English + regional Indian language).
 * Customize the `local` entries for your city's primary regional script.
 */
import siteConfig from '../site.config.json';

export const LOCAL_LANG = siteConfig.localLang || 'hi';
export const STORAGE_KEY = `${siteConfig.storagePrefix || 'city-portal'}:lang`;

const DICT = {
  en: {
    siteName: siteConfig.siteName || 'City Portal',
    todayIn: `Today in ${siteConfig.siteName || 'City'}`,
    interactiveMap: 'Interactive Map',
    emergency: 'Emergency',
    searchPlaceholder: 'Search weather, fuel, transit, news, phone numbers',
    searchEmpty: 'Type a keyword to search contacts, transit, news, events, facts, or people.',
    searchNoResults: 'No matching items found.',
    todayGroup: 'Today',
    helpGroup: 'Get help & get around',
    civicGroup: 'Your city',
    atlasGroup: siteConfig.atlasTitle || 'Civic Data Atlas',
    knowGroup: `Know ${siteConfig.siteName || 'Your City'}`,
    weatherTitle: 'Weather & Air Quality',
    ratesTitle: 'Fuel & Gold Rates',
    newsTitle: 'Local News',
    eventsTitle: 'Upcoming Events',
    contactsTitle: 'Emergency & Helplines',
    transitTitle: 'Transit & Connectivity',
    leadersTitle: 'Elected Representatives',
    civicTitle: 'Civic Services & Portals',
    atlasTitle: siteConfig.atlasTitle || 'Civic Data Atlas',
    triviaTitle: 'Did You Know?',
    peopleTitle: 'Notable People',
    exploreTitle: 'Explore Interactive Maps',
    openMap: 'Open Interactive Map',
    openAtlas: `Open ${siteConfig.atlasShortTitle || 'Data Atlas'}`,
    share: 'Share',
    callNow: 'Call',
    sosHeading: 'Quick Emergency Numbers',
    sosSub: 'Tap any number to dial immediately',
    nextFact: 'Another fact',
    viewSource: 'Source',
    aqiLabel: 'AQI',
    petrol: 'Petrol',
    diesel: 'Diesel',
    gold22k: '22K Gold',
    gold24k: '24K Gold',
    humidity: 'Humidity',
    wind: 'Wind',
    rain: 'Rain',
    feelsLike: 'Feels like',
  },
  local: {
    siteName: siteConfig.nativeName || siteConfig.siteName || 'City Portal',
    todayIn: `${siteConfig.nativeName || siteConfig.siteName || 'City'} — आज`,
    interactiveMap: 'इंटरैक्टिव मानचित्र',
    emergency: 'आपातकाल',
    searchPlaceholder: 'मौसम, ईंधन, परिवहन, समाचार, हेल्पलाइन खोजें',
    searchEmpty: 'संपर्क, परिवहन, समाचार, कार्यक्रम, तथ्य या व्यक्तित्व खोजने के लिए टाइप करें।',
    searchNoResults: 'कोई मिलान नहीं मिला।',
    todayGroup: 'आज',
    helpGroup: 'सहायता और परिवहन',
    civicGroup: 'आपका शहर',
    atlasGroup: 'नागरिक डेटा एटलस',
    knowGroup: `${siteConfig.nativeName || 'शहर'} को जानें`,
    weatherTitle: 'मौसम और वायु गुणवत्ता',
    ratesTitle: 'ईंधन और सोने की दरें',
    newsTitle: 'स्थानीय समाचार',
    eventsTitle: 'आगामी कार्यक्रम',
    contactsTitle: 'आपातकालीन हेल्पलाइन',
    transitTitle: 'परिवहन और संपर्क',
    leadersTitle: 'जन प्रतिनिधि',
    civicTitle: 'नागरिक सेवाएं और पोर्टल',
    atlasTitle: 'नागरिक डेटा एटलस',
    triviaTitle: 'क्या आप जानते हैं?',
    peopleTitle: 'प्रमुख व्यक्तित्व',
    exploreTitle: 'इंटरैक्टिव मानचित्र देखें',
    openMap: 'मानचित्र खोलें',
    openAtlas: 'डेटा एटलस खोलें',
    share: 'साझा करें',
    callNow: 'कॉल करें',
    sosHeading: 'त्वरित आपातकालीन नंबर',
    sosSub: 'तुरंत डायल करने के लिए किसी भी नंबर पर टैप करें',
    nextFact: 'अगला तथ्य',
    viewSource: 'स्रोत',
    aqiLabel: 'AQI',
    petrol: 'पेट्रोल',
    diesel: 'डीज़ल',
    gold22k: '22K सोना',
    gold24k: '24K सोना',
    humidity: 'आर्द्रता',
    wind: 'हवा',
    rain: 'बारिश',
    feelsLike: 'महसूस',
  },
};

let currentLang = 'en';

export function initLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === LOCAL_LANG) {
      currentLang = saved;
    }
  } catch {
    // Ignore storage errors
  }
  applyLangAttr();
  return currentLang;
}

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  currentLang = lang === LOCAL_LANG ? LOCAL_LANG : 'en';
  try {
    localStorage.setItem(STORAGE_KEY, currentLang);
  } catch {
    // Ignore storage errors
  }
  applyLangAttr();
  return currentLang;
}

function applyLangAttr() {
  document.documentElement.lang = currentLang;
}

export function t(key) {
  const bucket = currentLang === LOCAL_LANG ? DICT.local : DICT.en;
  return bucket[key] ?? DICT.en[key] ?? key;
}

export function pickText(enText, localText) {
  if (currentLang === LOCAL_LANG && localText) return localText;
  return enText || localText || '';
}
