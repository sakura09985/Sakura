/* Sakura Dry Cleaners — Core Engine */
'use strict';

function purgeHostingBadges() {
  try {
    var bad = document.querySelectorAll('iframe[src*="netlify"], a[href*="netlify.com"], [id*="netlify"], [class*="netlify"]');
    for (var i = 0; i < bad.length; i++) {
      if (bad[i] && bad[i].parentNode) bad[i].parentNode.removeChild(bad[i]);
    }
  } catch (e) {}
}
purgeHostingBadges();
try {
  var obs = new MutationObserver(function () { purgeHostingBadges(); });
  obs.observe(document.documentElement, { childList: true, subtree: true });
} catch (e) {}

var KEYS = {
  TERMS: 'sakura_terms_accepted',
  CUSTOMERS: 'sakura_customers_v1',
  ACTIVE_PHONE: 'sakura_active_phone_v1',
  CART: 'sakura_cart_v1',
  ORDERS: 'sakura_orders_v1',
  CATALOG: 'sakura_catalog_v1',
  CATALOG_VER: 'sakura_catalog_ver_v1',
  SETTINGS: 'sakura_settings_v1',
  PINS: 'sakura_pins_v1',
  STAFF_ROLE: 'sakura_staff_role_v1',
  LOGO: 'sakura_custom_logo',
  PENDING_REF: 'sakura_pending_ref_v1',
  FIREBASE_URL: 'sakura_firebase_db_url_v1',
  FIREBASE_AUTH: 'sakura_firebase_auth_v1',
  DELETED_ORDERS: 'sakura_deleted_orders_v1',
  SEASONAL_PRESET: 'sakura_seasonal_preset_v1',
  REFERRALS: 'sakura_referrals_v1',
  THEME: 'sakura_theme_mode_v1'
};

// Exact Sakura Dry Cleaners coordinates: 29.3854421, 76.9487159
var DEFAULT_SETTINGS = {
  businessName: 'Sakura Dry Cleaners',
  address: 'Virat Nagar Phase 2, Panipat, Haryana, India',
  whatsappNumber: '919350726785',
  displayPhone: '9350726785',
  whatsappHandle: '@sakuradrycleaners',
  instagram: '@sakuradrycleaner',
  gmail: 'sakuradrycleaner@gmail.com',
  expressSurchargePct: 30,
  shopLat: 29.3854421,
  shopLng: 76.9487159,
  freeDeliveryKm: 1.0,
  perKmRate: 15,
  maxDeliveryKm: 10,
  apkDownloadUrl: '',
  riderLang: 'hi',
  employeeLang: 'hi',
  bookingOpen: true,
  bookingClosedMsg: 'Sakura Dry Cleaners is currently closed for pickups. You can browse rates and book once we reopen!',
  promoBannerActive: false,
  promoBannerText: ''
};

var DEFAULT_PINS = {
  admin: '123456',
  employee: '111111',
  rider: '222222'
};

var CATEGORY_ICONS = {
  cat_1: '👔', cat_2: '👗', cat_3: '🧸', cat_4: '🧥', cat_5: '❄️',
  cat_6: '💨', cat_7: '🧺', cat_8: '✨', cat_9: '🛋️', cat_10: '🏡',
  cat_11: '🧳', cat_12: '👟', cat_13: '🪟', cat_14: '🛏️'
};

function getCategoryIcon(catId) {
  if (CATEGORY_ICONS[catId]) return CATEGORY_ICONS[catId];
  var name = '';
  if (typeof state !== 'undefined' && Array.isArray(state.catalog)) {
    for (var i = 0; i < state.catalog.length; i++) {
      if (state.catalog[i] && state.catalog[i].id === catId) {
        name = String(state.catalog[i].name || '').toLowerCase();
        break;
      }
    }
  }
  if (!name) name = String(catId || '').toLowerCase();
  if (name.indexOf('ladies') !== -1 || name.indexOf('women') !== -1) return '👗';
  if (name.indexOf('men') !== -1) return '👔';
  if (name.indexOf('kid') !== -1) return '🧸';
  if (name.indexOf('unisex') !== -1) return '🧥';
  if (name.indexOf('winter') !== -1) return '❄️';
  if (name.indexOf('steam') !== -1) return '💨';
  if (name.indexOf('iron') !== -1) return '🔥';
  if (name.indexOf('laundry') !== -1) return '🧺';
  if (name.indexOf('charak') !== -1) return '✨';
  if (name.indexOf('upholstery') !== -1 || name.indexOf('sofa') !== -1 || name.indexOf('mattress') !== -1) return '🛋️';
  if (name.indexOf('house') !== -1 || name.indexOf('home') !== -1) return '🏡';
  if (name.indexOf('bag') !== -1 || name.indexOf('trolley') !== -1) return '🧳';
  if (name.indexOf('foot') !== -1 || name.indexOf('shoe') !== -1) return '👟';
  if (name.indexOf('curtain') !== -1) return '🪟';
  if (name.indexOf('blanket') !== -1 || name.indexOf('quilt') !== -1) return '🛏️';
  return '🌸';
}

function buildDefaultCatalog() {
  return [
    {
      id: 'cat_1',
      name: "MEN'S WEAR (Dry Clean)",
      visible: true,
      items: [
        { id: 'itm_1', name: 'Shirt / T-Shirt / Pant', minPrice: 100, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_2', name: 'Kurta', minPrice: 110, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_3', name: 'Wasket', minPrice: 120, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_4', name: 'Sweatshirt', minPrice: 120, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_5', name: 'Blazer', minPrice: 190, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_6', name: 'Kurta Pyjama', minPrice: 190, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_7', name: 'Coat Pant', minPrice: 260, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_8', name: 'Kurta Pyjama & Wasket', minPrice: 260, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_9', name: 'Leather Jacket', minPrice: 300, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_10', name: 'Sherwani Set', minPrice: 340, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_11', name: 'Coat Pant 3 Piece', minPrice: 340, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_12', name: 'Indo-Western', minPrice: 250, maxPrice: 370, service: 'Dry Clean', visible: true },
        { id: 'itm_13', name: 'Coat Pant 5 Piece', minPrice: 450, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_14', name: 'Shirt – Steam Iron', minPrice: 25, maxPrice: null, service: 'Steam Iron', visible: true }
      ]
    },
    {
      id: 'cat_2',
      name: 'LADIES WEAR (Dry Clean)',
      visible: true,
      items: [
        { id: 'itm_15', name: 'Blouse', minPrice: 100, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_16', name: 'Palazzo Pants', minPrice: 100, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_17', name: 'Kurti', minPrice: 110, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_18', name: 'Trench Kurta', minPrice: 120, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_19', name: 'Long/Heavy Shrug / Woolen Shrug', minPrice: 140, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_20', name: 'Anarkali Kurta', minPrice: 150, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_21', name: 'Ladies Dress / Ladies Long Pullover / One Piece', minPrice: 180, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_22', name: 'Skirt', minPrice: 180, maxPrice: 300, service: 'Dry Clean', visible: true },
        { id: 'itm_23', name: 'Suit', minPrice: 180, maxPrice: 300, service: 'Dry Clean', visible: true },
        { id: 'itm_24', name: 'Anarkali Suit', minPrice: 200, maxPrice: 320, service: 'Dry Clean', visible: true },
        { id: 'itm_25', name: 'Palazzo Suit', minPrice: 200, maxPrice: 320, service: 'Dry Clean', visible: true },
        { id: 'itm_26', name: 'Gown', minPrice: 200, maxPrice: 450, service: 'Dry Clean', visible: true },
        { id: 'itm_27', name: 'Saree', minPrice: 200, maxPrice: 360, service: 'Dry Clean', visible: true },
        { id: 'itm_28', name: 'Skirt Suit', minPrice: 220, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_29', name: 'Sharara', minPrice: 240, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_30', name: 'Dupatta', minPrice: 60, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_31', name: 'Top', minPrice: 80, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_32', name: 'Stole', minPrice: 100, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_33', name: 'Lehenga', minPrice: 350, maxPrice: 999, service: 'Dry Clean', visible: true }
      ]
    },
    {
      id: 'cat_3',
      name: 'KIDS WEAR (Dry Clean)',
      visible: true,
      items: [
        { id: 'itm_34', name: 'Kids Shirt / Kids T-Shirt / Kids Pant', minPrice: 85, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_35', name: 'Kids Sweatshirt / Sweater', minPrice: 100, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_36', name: 'Kids Blazzer', minPrice: 160, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_37', name: 'Kids Kurta Pyjama', minPrice: 160, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_38', name: 'Kids Jackets / Dresses', minPrice: 160, maxPrice: 220, service: 'Dry Clean', visible: true },
        { id: 'itm_39', name: 'Kids Coat Pant (2–3 PCS)', minPrice: 220, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_40', name: 'Kids Lehanga / Gown', minPrice: 250, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_41', name: 'Kids Kurta Pyjama – Steam Iron', minPrice: 40, maxPrice: null, service: 'Steam Iron', visible: true }
      ]
    },
    {
      id: 'cat_4',
      name: 'UNISEX (Dry Clean)',
      visible: true,
      items: [
        { id: 'itm_42', name: 'Hankie / Socks', minPrice: 40, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_43', name: 'Cap', minPrice: 80, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_44', name: 'Shorts', minPrice: 90, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_45', name: 'Pyjama / Pyjami', minPrice: 100, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_46', name: 'Jump-Suit', minPrice: 180, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_47', name: 'Woolen Overcoat', minPrice: 280, maxPrice: null, service: 'Dry Clean', visible: true }
      ]
    },
    {
      id: 'cat_5',
      name: 'WINTER WEAR (Dry Clean)',
      visible: true,
      items: [
        { id: 'itm_48', name: 'Woolen Top / Woolen Upper / Woolen Bottom', minPrice: 120, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_49', name: 'Sweater', minPrice: 150, maxPrice: null, service: 'Dry Clean', visible: true },
        { id: 'itm_50', name: 'Hoodie / Jacket', minPrice: 200, maxPrice: null, service: 'Dry Clean', visible: true }
      ]
    },
    {
      id: 'cat_6',
      name: 'STEAM IRON',
      visible: true,
      items: [
        { id: 'itm_51', name: 'Blouse / Kids Kurta / Kurti', minPrice: 20, maxPrice: null, service: 'Steam Iron', visible: true },
        { id: 'itm_52', name: 'Dupatta / Shrug / Stole / Pant', minPrice: 25, maxPrice: null, service: 'Steam Iron', visible: true },
        { id: 'itm_53', name: 'Sweat-Shirt / Hoodies / Kurta', minPrice: 30, maxPrice: null, service: 'Steam Iron', visible: true },
        { id: 'itm_54', name: 'Wasket / Kids Frock', minPrice: 40, maxPrice: null, service: 'Steam Iron', visible: true },
        { id: 'itm_55', name: 'Blazzer', minPrice: 50, maxPrice: null, service: 'Steam Iron', visible: true },
        { id: 'itm_56', name: 'Suit 2 PCS', minPrice: 50, maxPrice: null, service: 'Steam Iron', visible: true },
        { id: 'itm_57', name: 'Anarkali Suit / Kids Lehenga / Gown / Kurta Pyjama / One Piece / Suit 3 PCS / Curtain', minPrice: 60, maxPrice: null, service: 'Steam Iron', visible: true },
        { id: 'itm_58', name: 'Coat Pant', minPrice: 70, maxPrice: null, service: 'Steam Iron', visible: true },
        { id: 'itm_59', name: 'Woolen Overcoat / Palazzo Set / Saree', minPrice: 80, maxPrice: null, service: 'Steam Iron', visible: true },
        { id: 'itm_60', name: 'Sherwani', minPrice: 120, maxPrice: 180, service: 'Steam Iron', visible: true },
        { id: 'itm_61', name: 'Coat Pant 3 PCS', minPrice: 120, maxPrice: null, service: 'Steam Iron', visible: true },
        { id: 'itm_62', name: 'Lehenga / Gown', minPrice: 80, maxPrice: 220, service: 'Steam Iron', visible: true }
      ]
    },
    {
      id: 'cat_7',
      name: 'LAUNDRY',
      visible: true,
      items: [
        { id: 'itm_63', name: 'Innerwear', minPrice: 10, maxPrice: null, service: 'Laundry', visible: true },
        { id: 'itm_64', name: 'Hankie / Socks', minPrice: 15, maxPrice: null, service: 'Laundry', visible: true },
        { id: 'itm_65', name: 'Towel', minPrice: 30, maxPrice: null, service: 'Laundry', visible: true },
        { id: 'itm_66', name: 'Shirt / T-Shirt / Pant', minPrice: 40, maxPrice: null, service: 'Laundry', visible: true },
        { id: 'itm_67', name: 'Woolen Upper / Bottom', minPrice: 50, maxPrice: null, service: 'Laundry', visible: true },
        { id: 'itm_68', name: 'Sweater / Hoodie / Bed-Sheet', minPrice: 60, maxPrice: null, service: 'Laundry', visible: true }
      ]
    },
    {
      id: 'cat_8',
      name: 'CHARAK SERVICE',
      visible: true,
      items: [
        { id: 'itm_69', name: 'Shirt', minPrice: 100, maxPrice: null, service: 'Charak', visible: true },
        { id: 'itm_70', name: 'Kurta / Saree', minPrice: 120, maxPrice: null, service: 'Charak', visible: true },
        { id: 'itm_71', name: 'Coat Pant', minPrice: 150, maxPrice: null, service: 'Charak', visible: true },
        { id: 'itm_72', name: 'Kurta Pyjama', minPrice: 200, maxPrice: null, service: 'Charak', visible: true }
      ]
    },
    {
      id: 'cat_9',
      name: 'UPHOLSTERY SERVICES (Dry Clean)',
      visible: true,
      items: [
        { id: 'itm_73', name: 'Carpet', minPrice: 35, maxPrice: null, unitLabel: '/ sq. ft.', service: 'Upholstery', visible: true },
        { id: 'itm_74', name: 'Sofa', minPrice: 350, maxPrice: null, service: 'Upholstery', visible: true },
        { id: 'itm_75', name: 'Single Mattress (S/S)', minPrice: 399, maxPrice: null, service: 'Upholstery', visible: true },
        { id: 'itm_76', name: 'Single Mattress (D/S)', minPrice: 599, maxPrice: null, service: 'Upholstery', visible: true },
        { id: 'itm_77', name: 'Bed Headboard', minPrice: 699, maxPrice: null, service: 'Upholstery', visible: true },
        { id: 'itm_78', name: 'Double Mattress (S/S)', minPrice: 799, maxPrice: null, service: 'Upholstery', visible: true },
        { id: 'itm_79', name: 'Double Mattress (D/S)', minPrice: 1199, maxPrice: null, service: 'Upholstery', visible: true }
      ]
    },
    {
      id: 'cat_10',
      name: 'HOUSE CARE',
      visible: true,
      items: [
        { id: 'itm_80', name: 'Bed Sheet', minPrice: 150, maxPrice: null, service: 'Other', visible: true }
      ]
    },
    {
      id: 'cat_11',
      name: 'BAG CLEANING',
      visible: true,
      items: [
        { id: 'itm_81', name: 'Backpack', minPrice: 280, maxPrice: null, service: 'Other', visible: true },
        { id: 'itm_82', name: 'Trekking Bag', minPrice: 390, maxPrice: null, service: 'Other', visible: true },
        { id: 'itm_83', name: 'Trolley Small / Mid / Big', minPrice: 420, maxPrice: 620, service: 'Other', visible: true }
      ]
    },
    {
      id: 'cat_12',
      name: 'FOOTWEAR CLEANING',
      visible: true,
      items: [
        { id: 'itm_84', name: 'Standard Shoe Cleaning', minPrice: 220, maxPrice: null, service: 'Footwear', visible: true },
        { id: 'itm_85', name: 'Premium Shoe Cleaning', minPrice: 330, maxPrice: null, service: 'Footwear', visible: true }
      ]
    },
    {
      id: 'cat_13',
      name: 'CURTAINS',
      visible: true,
      items: [
        { id: 'itm_86', name: 'Curtain Light to Heavy', minPrice: 140, maxPrice: 200, service: 'Other', visible: true },
        { id: 'itm_87', name: 'Curtain Iron', minPrice: 60, maxPrice: null, service: 'Steam Iron', visible: true },
        { id: 'itm_88', name: 'Curtain Steam Iron', minPrice: 60, maxPrice: null, service: 'Steam Iron', visible: true }
      ]
    },
    {
      id: 'cat_14',
      name: 'BLANKET & QUILTS',
      visible: true,
      items: [
        { id: 'itm_89', name: 'Fiber Quilt Single Bed', minPrice: 300, maxPrice: null, service: 'Other', visible: true },
        { id: 'itm_90', name: 'Fiber Quilt Double Bed', minPrice: 500, maxPrice: null, service: 'Other', visible: true },
        { id: 'itm_91', name: 'Blanket (SB/SP)', minPrice: 200, maxPrice: null, service: 'Other', visible: true },
        { id: 'itm_92', name: 'Blanket (SB/DP)', minPrice: 250, maxPrice: null, service: 'Other', visible: true },
        { id: 'itm_93', name: 'Blanket (DB/SP)', minPrice: 300, maxPrice: null, service: 'Other', visible: true },
        { id: 'itm_94', name: 'Blanket (DB/DP)', minPrice: 360, maxPrice: null, service: 'Other', visible: true }
      ]
    }
  ];
}

function readJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

function writeJSON(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {
    showToast('Storage limit reached on device.');
  }
}

function normalizeCatalog(catList) {
  if (!Array.isArray(catList)) return buildDefaultCatalog();
  for (var c = 0; c < catList.length; c++) {
    var items = catList[c].items || [];
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === 'itm_73' && !items[i].unitLabel) {
        items[i].unitLabel = '/ sq. ft.';
      }
      if (items[i].id === 'itm_78' && items[i].service === true) {
        items[i].service = 'Upholstery';
      }
    }
  }
  return catList;
}

var state = {
  theme: window.SAKURA_INITIAL_THEME || 'light',
  settings: Object.assign({}, DEFAULT_SETTINGS, readJSON(KEYS.SETTINGS, {})),
  pins: Object.assign({}, DEFAULT_PINS, readJSON(KEYS.PINS, {})),
  catalog: normalizeCatalog(readJSON(KEYS.CATALOG, null) || buildDefaultCatalog()),
  customers: readJSON(KEYS.CUSTOMERS, {}),
  referrals: readJSON(KEYS.REFERRALS, {}),
  activePhone: localStorage.getItem(KEYS.ACTIVE_PHONE) || '',
  cart: readJSON(KEYS.CART, {}),
  orders: readJSON(KEYS.ORDERS, []),
  staffRole: localStorage.getItem(KEYS.STAFF_ROLE) || '',
  deliveryType: 'Standard',
  selectedCategoryId: 'ALL',
  selectedService: 'All',
  searchQuery: '',
  loginPinCoords: null,
  modalPinCoords: null,
  adminPinCoords: null,
  pinRole: 'admin',
  pinBuffer: '',
  adminTab: 'orders',
  adminUnlockedOrders: {},
  seasonalPreset: (function () { try { return localStorage.getItem(KEYS.SEASONAL_PRESET) || 'none'; } catch (e) { return 'none'; } })(),
  cloudConnected: false
};

if (!readJSON(KEYS.CATALOG, null)) {
  writeJSON(KEYS.CATALOG, state.catalog);
}
// Cart normalized in app.js

function applyThemeMode(mode) {
  var resolved = mode === 'dark' ? 'dark' : 'light';
  state.theme = resolved;
  try {
    document.documentElement.setAttribute('data-theme', resolved);
    localStorage.setItem(KEYS.THEME, resolved);
  } catch (e) {}
  if (window.sakuraApplyHeadIcons) {
    window.sakuraApplyHeadIcons(window.SAKURA_ACTIVE_LOGO);
  }
  var btns = document.querySelectorAll('[data-set-theme]');
  for (var i = 0; i < btns.length; i++) {
    btns[i].classList.toggle('active', btns[i].getAttribute('data-set-theme') === resolved);
  }
}

/* =========================================================
   DISTANCE & DELIVERY CHARGE CALCULATOR
   First 1.0 km = Free (₹0), >1 km starts at ₹15, 2 km = ₹30, +₹15 per km
   ========================================================= */
function computeDistanceKm(lat1, lng1, lat2, lng2) {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return null;
  var R = 6371;
  var dLat = ((Number(lat2) - Number(lat1)) * Math.PI) / 180;
  var dLng = ((Number(lng2) - Number(lng1)) * Math.PI) / 180;
  var a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((Number(lat1) * Math.PI) / 180) *
    Math.cos((Number(lat2) * Math.PI) / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // 1.18x road-winding factor over straight-line Haversine
  var roadKm = R * c * 1.18;
  return Math.round(roadKm * 100) / 100;
}

function calculateDeliveryCharge(distanceKm) {
  var freeKm = Number(state.settings.freeDeliveryKm != null ? state.settings.freeDeliveryKm : 1.0);
  var perKm = Number(state.settings.perKmRate != null ? state.settings.perKmRate : 15);
  var maxKm = Number(state.settings.maxDeliveryKm != null ? state.settings.maxDeliveryKm : 10);
  if (distanceKm == null || isNaN(distanceKm)) {
    return { distanceKm: null, fee: 0, outOfRange: false, maxKm: maxKm, label: 'Pin location to calculate delivery fee' };
  }
  if (distanceKm > maxKm) {
    return {
      distanceKm: distanceKm,
      fee: 0,
      outOfRange: true,
      maxKm: maxKm,
      label: distanceKm.toFixed(2) + ' km from Sakura — Outside ' + maxKm + ' km Pickup Range (Browse Only)'
    };
  }
  if (distanceKm <= freeKm) {
    return {
      distanceKm: distanceKm,
      fee: 0,
      outOfRange: false,
      maxKm: maxKm,
      label: distanceKm.toFixed(2) + ' km from Sakura — Free Delivery (First ' + freeKm + ' km Free)'
    };
  }
  // >1.00 km to 1.99 km = 1 slab (₹15); 2.00 to 2.99 km = 2 slabs (₹30); +₹15 per km
  var slabs = Math.floor(distanceKm);
  if (slabs < 1) slabs = 1;
  var fee = slabs * perKm;
  return {
    distanceKm: distanceKm,
    fee: fee,
    outOfRange: false,
    maxKm: maxKm,
    label: distanceKm.toFixed(2) + ' km from Sakura — ₹' + fee + ' Delivery (₹' + perKm + '/km after 1 km)'
  };
}

function getAddressDeliveryInfo(addr) {
  var maxKm = Number(state.settings.maxDeliveryKm != null ? state.settings.maxDeliveryKm : 10);
  if (!addr || addr.lat == null || addr.lng == null) {
    return { distanceKm: null, fee: 0, outOfRange: false, maxKm: maxKm, label: 'Location pin not set (₹0 est.)' };
  }
  var d = computeDistanceKm(state.settings.shopLat, state.settings.shopLng, addr.lat, addr.lng);
  return calculateDeliveryCharge(d);
}

/* =========================================================
   INTERACTIVE LEAFLET MAP PICKER (100% FREE OPENSTREETMAP)
   ========================================================= */
var mapInstances = {};

function destroyMapInstance(containerId) {
  if (mapInstances[containerId]) {
    try { mapInstances[containerId].map.remove(); } catch (e) {}
    delete mapInstances[containerId];
  }
}

function createCustomPinIcon() {
  return L.divIcon({
    className: '',
    html: '<div class="sakura-custom-pin"></div>',
    iconSize: [28, 28],
    iconAnchor: [14, 28]
  });
}

function createRiderDivIcon() {
  return L.divIcon({
    className: '',
    html: '<div style="width:30px;height:30px;border-radius:50%;background:#16A34A;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-size:15px;">🛵</div>',
    iconSize: [30, 30],
    iconAnchor: [15, 15]
  });
}

// 100% Free, Zero-API-Key 3-Tier Map Tile Loader (OSM -> Carto Voyager -> Esri Street)
function attachResilientMapTiles(map) {
  if (!map || typeof L === 'undefined') return null;
  var providers = [
    {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      opts: { maxZoom: 19, crossOrigin: true, referrerPolicy: 'origin' }
    },
    {
      url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
      opts: { maxZoom: 19, subdomains: 'abcd', crossOrigin: true }
    },
    {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      opts: { maxZoom: 19, crossOrigin: true }
    }
  ];

  var activeIdx = 0;
  var activeLayer = null;

  function useProvider(idx) {
    if (idx >= providers.length) return;
    activeIdx = idx;
    if (activeLayer) {
      try { map.removeLayer(activeLayer); } catch (e) {}
    }
    var errCount = 0;
    var switched = false;
    var p = providers[idx];
    activeLayer = L.tileLayer(p.url, p.opts).addTo(map);
    activeLayer.on('tileerror', function () {
      errCount++;
      if (!switched && errCount >= 2 && activeIdx + 1 < providers.length) {
        switched = true;
        useProvider(activeIdx + 1);
      }
    });
  }

  useProvider(0);
  return activeLayer;
}

function initInteractiveMap(containerId, initialLat, initialLng, hasInitialPin, onPinChanged, opts) {
  opts = opts || {};
  var el = document.getElementById(containerId);
  if (!el) return null;

  destroyMapInstance(containerId);

  // If Leaflet is still loading via fallback CDN, wait cleanly instead of failing
  if (typeof L === 'undefined') {
    el.innerHTML = '<div style="padding:18px;font-size:12.5px;color:var(--muted);text-align:center;">Loading interactive map...</div>';
    if (typeof window.__sakuraOnLeafletReady === 'function' && !opts._retried) {
      window.__sakuraOnLeafletReady(function () {
        initInteractiveMap(containerId, initialLat, initialLng, hasInitialPin, onPinChanged, Object.assign({}, opts, { _retried: true }));
      });
    }
    setTimeout(function () {
      var curEl = document.getElementById(containerId);
      if (curEl && typeof L === 'undefined') {
        curEl.innerHTML = '<div style="padding:16px;font-size:12.5px;color:var(--muted);text-align:center;">Map tiles offline. Tap "Locate Me (GPS)" above to pin coordinates.</div>';
      }
    }, 4500);
    return null;
  }

  // IMPORTANT: Prepare external scroll-shield wrapper BEFORE L.map() initializes!
  // Never reparent a live Leaflet container after L.map() is created.
  var startLocked = !!opts.scrollShield;
  var parentWrap = el.parentElement && el.parentElement.classList.contains('map-picker-wrap') ? el.parentElement : null;
  if (parentWrap) {
    var oldOverlays = parentWrap.querySelectorAll('.map-scroll-shield, .map-done-pill');
    for (var oi = 0; oi < oldOverlays.length; oi++) oldOverlays[oi].remove();
  }
  if (startLocked && !parentWrap && el.parentElement) {
    parentWrap = document.createElement('div');
    parentWrap.className = 'map-picker-wrap';
    el.parentElement.insertBefore(parentWrap, el);
    parentWrap.appendChild(el);
  }

  el.innerHTML = '';
  el.style.touchAction = startLocked ? 'pan-y' : 'none';

  var shopLatNum = Number(state.settings.shopLat || 29.3854421);
  var shopLngNum = Number(state.settings.shopLng || 76.9487159);
  var centerLat = (hasInitialPin && initialLat != null && !isNaN(Number(initialLat))) ? Number(initialLat) : shopLatNum;
  var centerLng = (hasInitialPin && initialLng != null && !isNaN(Number(initialLng))) ? Number(initialLng) : shopLngNum;

  var map = L.map(containerId, {
    zoomControl: true,
    attributionControl: false,
    scrollWheelZoom: false,
    dragging: !startLocked,
    touchZoom: !startLocked,
    doubleClickZoom: !startLocked
  }).setView([centerLat, centerLng], hasInitialPin ? 17 : 15);

  attachResilientMapTiles(map);

  // Shop marker for reference
  L.marker([shopLatNum, shopLngNum], {
    icon: L.divIcon({ className: '', html: '<div class="sakura-shop-pin"></div>', iconSize: [24, 24], iconAnchor: [12, 12] })
  }).addTo(map).bindTooltip('Sakura Dry Cleaners');

  var marker = null;
  function setPin(lat, lng, recenter) {
    var cleanLat = Number(Number(lat).toFixed(7));
    var cleanLng = Number(Number(lng).toFixed(7));
    if (!marker) {
      marker = L.marker([cleanLat, cleanLng], { draggable: true, icon: createCustomPinIcon() }).addTo(map);
      marker.on('dragend', function () {
        var pos = marker.getLatLng();
        onPinChanged(Number(pos.lat.toFixed(7)), Number(pos.lng.toFixed(7)));
      });
    } else {
      marker.setLatLng([cleanLat, cleanLng]);
    }
    if (recenter) map.setView([cleanLat, cleanLng], 17);
    onPinChanged(cleanLat, cleanLng);
  }

  map.on('click', function (ev) {
    setPin(ev.latlng.lat, ev.latlng.lng, false);
  });

  if (hasInitialPin) {
    setPin(centerLat, centerLng, true);
  }

  // External Scroll Shield (outside .leaflet-container so Android Chrome vertical scroll NEVER freezes)
  if (startLocked && parentWrap) {
    var shield = document.createElement('div');
    shield.className = 'map-scroll-shield';
    shield.innerHTML = '<span class="map-scroll-shield-pill">🗺️ Tap Map to Move Pin</span>';
    var doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'map-done-pill';
    doneBtn.style.display = 'none';
    doneBtn.textContent = '✓ Done Map';

    shield.addEventListener('click', function (ev) {
      ev.stopPropagation();
      shield.style.display = 'none';
      doneBtn.style.display = 'block';
      el.style.touchAction = 'none';
      try {
        map.dragging.enable();
        map.touchZoom.enable();
        map.doubleClickZoom.enable();
        map.invalidateSize(true);
      } catch (er) {}
    });

    doneBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      doneBtn.style.display = 'none';
      shield.style.display = 'flex';
      el.style.touchAction = 'pan-y';
      try {
        map.dragging.disable();
        map.touchZoom.disable();
        map.doubleClickZoom.disable();
      } catch (er) {}
    });

    parentWrap.appendChild(shield);
    parentWrap.appendChild(doneBtn);
  }

  var inst = { map: map, setPin: setPin };
  mapInstances[containerId] = inst;
  setTimeout(function () { try { map.invalidateSize(true); } catch (e) {} }, 160);
  setTimeout(function () { try { map.invalidateSize(true); } catch (e) {} }, 520);
  setTimeout(function () { try { map.invalidateSize(true); } catch (e) {} }, 1000);
  return inst;
}

/* =========================================================
   DIVIDED FIREBASE CLOUD SYNC + LIVE STREAMING (SSE)
   ========================================================= */
function normalizeFirebaseUrl(raw) {
  var u = String(raw || '').trim().replace(/\/+$/, '');
  if (!u) return '';
  if (u.indexOf('http://') !== 0 && u.indexOf('https://') !== 0) u = 'https://' + u;
  return u;
}

var DEFAULT_FIREBASE_URL = 'https://sakura-25c41-default-rtdb.asia-southeast1.firebasedatabase.app';

function getFirebaseBaseUrl() {
  try {
    var saved = localStorage.getItem(KEYS.FIREBASE_URL);
    if (saved && saved.trim()) return normalizeFirebaseUrl(saved);
  } catch (e) {}
  return DEFAULT_FIREBASE_URL;
}

function getFirebaseAuthToken() {
  try {
    return String(localStorage.getItem(KEYS.FIREBASE_AUTH) || '').trim();
  } catch (e) {
    return '';
  }
}

function setFirebaseAuthToken(raw) {
  var clean = String(raw || '').trim();
  try {
    if (clean) localStorage.setItem(KEYS.FIREBASE_AUTH, clean);
    else localStorage.removeItem(KEYS.FIREBASE_AUTH);
  } catch (e) {}
  startFirebaseLiveStream();
  return clean;
}

function buildFirebaseJsonUrl(subPath) {
  var base = getFirebaseBaseUrl();
  if (!base) return '';
  var url = base + '/sakura/' + subPath + '.json';
  var tok = getFirebaseAuthToken();
  if (tok) url += '?auth=' + encodeURIComponent(tok);
  return url;
}

function setFirebaseBaseUrl(raw) {
  var clean = normalizeFirebaseUrl(raw);
  try {
    if (clean) localStorage.setItem(KEYS.FIREBASE_URL, clean);
    else localStorage.removeItem(KEYS.FIREBASE_URL);
  } catch (e) {}
  updateCloudBadgeUI();
  startFirebaseLiveStream();
  return clean;
}

function isAppOffline() {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  } catch (e) {}
  return false;
}

function updateCloudBadgeUI() {
  var el = document.getElementById('cloud-live-indicator');
  if (!el) return;
  var offline = isAppOffline();
  if (offline) {
    el.innerHTML = '<span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:50%;background:#EF4444;display:inline-block;flex-shrink:0;"></span><span>Offline</span></span>';
    el.style.color = '#FCA5A5';
  } else {
    el.innerHTML = '<span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:50%;background:#22C55E;display:inline-block;flex-shrink:0;"></span><span>Online</span></span>';
    el.style.color = '#86EFAC';
  }
}

var PENDING_QUEUE_KEY = 'sakura_sync_queue_v1';
var syncQueue = readJSON(PENDING_QUEUE_KEY, []);
var deletedOrdersMap = readJSON(KEYS.DELETED_ORDERS, {});
var localOrderWriteTimestamps = {}; // orderId -> timestamp ms (12s merge protection)
var lastLocalConfigWriteAt = 0;
var lastCloudFingerprint = '';
var isPullingCloud = false;

function markOrderUpdatedLocally(orderId) {
  if (orderId) localOrderWriteTimestamps[orderId] = Date.now();
}

function markOrderDeletedLocally(orderId) {
  if (!orderId) return;
  deletedOrdersMap[orderId] = Date.now();
  var ks = Object.keys(deletedOrdersMap);
  if (ks.length > 300) {
    ks.sort(function (a, b) { return (deletedOrdersMap[a] || 0) - (deletedOrdersMap[b] || 0); });
    for (var i = 0; i < ks.length - 300; i++) delete deletedOrdersMap[ks[i]];
  }
  writeJSON(KEYS.DELETED_ORDERS, deletedOrdersMap);
}

function saveSyncQueue() {
  try {
    // Keep queue lean (max 30 entries) to prevent localStorage slowdowns
    localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(syncQueue.slice(-30)));
  } catch (e) {
    syncQueue = syncQueue.slice(-10);
    try { localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(syncQueue)); } catch (er) {}
  }
}

function enqueueCloudWrite(method, subPath, bodyObj) {
  if (!subPath) return;
  // Deduplicate by method + subPath so latest version always wins
  syncQueue = syncQueue.filter(function (entry) {
    return !(entry.method === method && entry.subPath === subPath);
  });
  syncQueue.push({
    method: method,
    subPath: subPath,
    bodyObj: bodyObj,
    retries: 0,
    queuedAt: Date.now()
  });
  saveSyncQueue();
  flushSyncQueue();
}

var isFlushingQueue = false;
function flushSyncQueue(onDone) {
  if (isFlushingQueue) {
    if (onDone) onDone(true);
    return;
  }
  if (!syncQueue.length) {
    if (onDone) onDone(true);
    return;
  }
  if (!getFirebaseBaseUrl() || isAppOffline()) {
    if (onDone) onDone(false);
    return;
  }

  isFlushingQueue = true;
  var item = syncQueue[0];
  sendDirectFirebase(item.method, item.subPath, item.bodyObj, function (_, ok, errMsg) {
    isFlushingQueue = false;
    if (ok) {
      syncQueue.shift();
      saveSyncQueue();
      if (syncQueue.length > 0) {
        setTimeout(function () { flushSyncQueue(onDone); }, 80);
      } else if (onDone) {
        onDone(true);
      }
    } else {
      // Prevent permanent head-of-line blocking: drop 4xx rejected items or after 3 failed attempts
      item.retries = Number(item.retries || 0) + 1;
      var isClientErr = String(errMsg || '').indexOf('HTTP 4') !== -1;
      if (isClientErr || item.retries >= 3) {
        syncQueue.shift();
        saveSyncQueue();
        if (syncQueue.length > 0) {
          setTimeout(function () { flushSyncQueue(onDone); }, 120);
          return;
        }
      } else {
        saveSyncQueue();
      }
      if (onDone) onDone(false);
    }
  });
}

function sendDirectFirebase(method, subPath, bodyObj, onResult) {
  var url = buildFirebaseJsonUrl(subPath);
  if (!url) {
    if (onResult) onResult(null, false, 'No Firebase URL');
    return;
  }
  var opts = { method: method, cache: 'no-store' };
  if (bodyObj !== undefined && bodyObj !== null) {
    opts.headers = { 'Content-Type': 'application/json' };
    opts.body = JSON.stringify(bodyObj);
  }
  try {
    fetch(url, opts)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        state.cloudConnected = true;
        updateCloudBadgeUI();
        if (onResult) onResult(data, true, '');
      })
      .catch(function (err) {
        if (onResult) onResult(null, false, String(err && err.message ? err.message : 'Network/Rules error'));
      });
  } catch (e) {
    if (onResult) onResult(null, false, 'Fetch failed');
  }
}

function fbRequest(method, subPath, bodyObj, onResult) {
  if (method === 'GET') {
    sendDirectFirebase('GET', subPath, null, onResult);
    return;
  }
  enqueueCloudWrite(method, subPath, bodyObj);
  if (onResult) onResult(null, true, '');
}

var lastLocalCatalogWriteAt = 0;

function getLocalCatalogVer() {
  try { return String(localStorage.getItem(KEYS.CATALOG_VER) || ''); } catch (e) { return ''; }
}

function setLocalCatalogVer(ver) {
  try { if (ver) localStorage.setItem(KEYS.CATALOG_VER, String(ver)); } catch (e) {}
}

// Lightweight /sakura/config (does NOT resend heavy catalog on every settings change!)
function pushConfigToCloud(onDone) {
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  lastLocalConfigWriteAt = Date.now();
  var payload = {
    catalogUpdatedAt: getLocalCatalogVer() || new Date().toISOString(),
    settings: state.settings,
    pins: state.pins,
    deletedOrderIds: Object.keys(deletedOrdersMap || {}).slice(-150),
    updatedAt: new Date().toISOString()
  };
  sendDirectFirebase('PUT', 'config', payload, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', 'config', payload);
    if (onDone) onDone(ok);
  });
}

// Heavy Rate List / Hitech BillSoft Excel Data goes to its own dedicated /sakura/catalog node!
function pushCatalogToCloud(onDone) {
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  lastLocalCatalogWriteAt = Date.now();
  var ver = new Date().toISOString();
  setLocalCatalogVer(ver);
  var catPayload = {
    catalog: state.catalog,
    updatedAt: ver
  };
  sendDirectFirebase('PUT', 'catalog', catPayload, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', 'catalog', catPayload);
    // Notify all phones via tiny catalogUpdatedAt timestamp inside /sakura/config
    pushConfigToCloud(function (okCfg) {
      if (onDone) onDone(ok && okCfg);
    });
  });
}

function pushLogoToCloud(logoSrc, onDone) {
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  var payload = {
    src: logoSrc || '',
    updatedAt: new Date().toISOString()
  };
  sendDirectFirebase('PUT', 'logo', payload, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', 'logo', payload);
    if (onDone) onDone(ok);
  });
}

var orderPhotosFetchedMap = {};
function stripHeavyPhotosForOrderNode(orderObj) {
  var copy = Object.assign({}, orderObj);
  var ap = Array.isArray(orderObj.photos) ? orderObj.photos : [];
  var pp = Array.isArray(orderObj.pendingPhotos) ? orderObj.pendingPhotos : [];
  copy.photoCount = ap.length || Number(orderObj.photoCount || 0);
  copy.pendingPhotoCount = pp.length || Number(orderObj.pendingPhotoCount || 0);
  delete copy.photos;
  delete copy.pendingPhotos;
  return copy;
}
function pushOrderPhotosToCloud(orderObj, onDone) {
  if (!orderObj || !orderObj.orderId || !getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  var payload = {
    photos: Array.isArray(orderObj.photos) ? orderObj.photos : [],
    pendingPhotos: Array.isArray(orderObj.pendingPhotos) ? orderObj.pendingPhotos : [],
    resolvedPhotoIds: Array.isArray(orderObj.resolvedPhotoIds) ? orderObj.resolvedPhotoIds : [],
    updatedAt: new Date().toISOString()
  };
  var path = 'orderPhotos/' + encodeURIComponent(orderObj.orderId);
  sendDirectFirebase('PUT', path, payload, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', path, payload);
    if (onDone) onDone(ok);
  });
}
function fetchOrderPhotosFromCloud(orderId, onDone) {
  if (!orderId || !getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  var nowMs = Date.now();
  if (orderPhotosFetchedMap[orderId] && (nowMs - orderPhotosFetchedMap[orderId]) < 15000) {
    if (onDone) onDone(true);
    return;
  }
  orderPhotosFetchedMap[orderId] = nowMs;
  sendDirectFirebase('GET', 'orderPhotos/' + encodeURIComponent(orderId), null, function (doc, ok) {
    if (ok && doc && typeof doc === 'object') {
      var ord = (state.orders || []).find(function (o) { return o && o.orderId === orderId; });
      if (ord) {
        if (Array.isArray(doc.resolvedPhotoIds)) {
          ord.resolvedPhotoIds = doc.resolvedPhotoIds;
          for (var r = 0; r < doc.resolvedPhotoIds.length; r++) markPhotoIdResolved(doc.resolvedPhotoIds[r]);
        }
        ord.photos = Array.isArray(doc.photos) ? doc.photos : [];
        ord.pendingPhotos = Array.isArray(doc.pendingPhotos) ? doc.pendingPhotos : [];
        sanitizeOrderPendingPhotos(ord);
        ord.photoCount = ord.photos.length;
        ord.pendingPhotoCount = ord.pendingPhotos.length;
        writeJSON(KEYS.ORDERS, state.orders);
      }
    }
    if (onDone) onDone(ok);
  });
}
function pushOrderToCloud(orderObj, onDone) {
  if (!orderObj || !orderObj.orderId || !getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  markOrderUpdatedLocally(orderObj.orderId);
  orderObj.updatedAt = new Date().toISOString();
  var lightObj = stripHeavyPhotosForOrderNode(orderObj);
  var path = 'orders/' + encodeURIComponent(orderObj.orderId);
  sendDirectFirebase('PUT', path, lightObj, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', path, lightObj);
    if (onDone) onDone(ok);
  });
}

function pushCustomerToCloud(custObj) {
  if (!custObj || !custObj.phone || !getFirebaseBaseUrl()) return;
  var path = 'customers/' + encodeURIComponent(custObj.phone);
  sendDirectFirebase('PUT', path, custObj, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', path, custObj);
  });
}

function pushReferralToCloud(code, refEntry) {
  if (!code || !getFirebaseBaseUrl()) return;
  var path = 'referrals/' + encodeURIComponent(code);
  sendDirectFirebase('PUT', path, refEntry, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', path, refEntry);
  });
}

function pushAllToCloud(onDone) {
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false, 'No URL'); return; }
  var isCustom = window.SAKURA_ACTIVE_LOGO && window.SAKURA_ACTIVE_LOGO !== window.SAKURA_DEFAULT_LOGO;
  pushCatalogToCloud(function (okCfg) {
    pushLogoToCloud(isCustom ? window.SAKURA_ACTIVE_LOGO : '', function (okLogo) {
      var recent = (state.orders || []).slice(0, 80);
      var ordersMap = {};
      for (var i = 0; i < recent.length; i++) {
        if (recent[i] && recent[i].orderId) ordersMap[recent[i].orderId] = stripHeavyPhotosForOrderNode(recent[i]);
      }
      if (Object.keys(ordersMap).length) sendDirectFirebase('PATCH', 'orders', ordersMap);
      if (state.customers && Object.keys(state.customers).length) {
        sendDirectFirebase('PATCH', 'customers', state.customers);
      }
      if (onDone) onDone(okCfg && okLogo);
    });
  });
}

function computeStateFingerprint() {
  try {
    return JSON.stringify({
      s: state.settings,
      cLen: (state.catalog || []).length, cVer: getLocalCatalogVer(),
      o: (state.orders || []).map(function (x) {
        return [x.orderId, x.status, x.hiddenForCustomer, x.riderAppointed, x.riderArrivedAtLocation, x.riderDamageChecked, x.handoverConfirmed, (x.items || []).length, Number(x.photoCount || (x.photos || []).length), Number(x.pendingPhotoCount || (x.pendingPhotos || []).length)];
      }),
      rl: state.riderLive ? [state.riderLive.active, state.riderLive.lat, state.riderLive.lng, state.riderLive.updatedAt] : null,
      rCnt: Object.keys(state.referrals || {}).length,
      uCnt: Object.keys(state.customers || {}).length
    });
  } catch (e) {
    return String(Date.now());
  }
}

function pullAllFromCloud(showFeedback, onComplete) {
  if (!getFirebaseBaseUrl() || isAppOffline()) {
    if (showFeedback) showToast(isAppOffline() ? 'Device is offline.' : 'Enter Firebase Database URL first.');
    if (onComplete) onComplete(false);
    return;
  }
  if (isPullingCloud && !showFeedback) return;
  isPullingCloud = true;

  var beforeFp = lastCloudFingerprint || computeStateFingerprint();
  var configProtected = (Date.now() - lastLocalConfigWriteAt) < 10000;

  var catalogProtected = (Date.now() - lastLocalCatalogWriteAt) < 10000;

  sendDirectFirebase('GET', 'config', null, function (cfg, ok) {
    var shouldFetchCatalogNode = false;
    var remoteCatVer = '';
    if (ok && cfg && typeof cfg === 'object' && !configProtected) {
      remoteCatVer = String(cfg.catalogUpdatedAt || '');
      if (remoteCatVer && !catalogProtected) {
        if (remoteCatVer !== getLocalCatalogVer() || showFeedback) {
          shouldFetchCatalogNode = true;
        }
      } else if (Array.isArray(cfg.catalog) && cfg.catalog.length > 0 && !catalogProtected) {
        // Backwards compatibility with older single-node config
        state.catalog = normalizeCatalog(cfg.catalog);
        writeJSON(KEYS.CATALOG, state.catalog);
      }
      if (cfg.settings && typeof cfg.settings === 'object') {
        state.settings = Object.assign({}, DEFAULT_SETTINGS, cfg.settings);
        writeJSON(KEYS.SETTINGS, state.settings);
      }
      if (cfg.pins && typeof cfg.pins === 'object') {
        state.pins = Object.assign({}, DEFAULT_PINS, cfg.pins);
        writeJSON(KEYS.PINS, state.pins);
      }
      if (Array.isArray(cfg.deletedOrderIds)) {
        for (var dI = 0; dI < cfg.deletedOrderIds.length; dI++) {
          if (cfg.deletedOrderIds[dI]) deletedOrdersMap[cfg.deletedOrderIds[dI]] = Date.now();
        }
        writeJSON(KEYS.DELETED_ORDERS, deletedOrdersMap);
      }
    }

    if (shouldFetchCatalogNode) {
      sendDirectFirebase('GET', 'catalog', null, function (catDoc, okCat) {
        if (okCat && catDoc && Array.isArray(catDoc.catalog) && catDoc.catalog.length > 0) {
          state.catalog = normalizeCatalog(catDoc.catalog);
          writeJSON(KEYS.CATALOG, state.catalog);
          setLocalCatalogVer(catDoc.updatedAt || remoteCatVer);
          rerenderActiveViews();
        }
      });
    }

    sendDirectFirebase('GET', 'logo', null, function (logoDoc, okLogo) {
      if (okLogo && logoDoc && typeof logoDoc.src === 'string') {
        var targetLogo = logoDoc.src.trim() ? logoDoc.src : window.SAKURA_DEFAULT_LOGO;
        if (targetLogo !== window.SAKURA_ACTIVE_LOGO) {
          syncAllLogos(logoDoc.src, true);
        }
      }
    });

    sendDirectFirebase('GET', 'riderLive', null, function (rlDoc, okRl) {
      if (okRl && rlDoc && typeof rlDoc === 'object' && state.staffRole !== 'rider') {
        state.riderLive = Object.assign({}, state.riderLive || {}, rlDoc);
        writeJSON(RIDER_LIVE_KEY, state.riderLive);
      }
    });

    sendDirectFirebase('GET', 'orders', null, function (ordersMap, okOrd) {
      if (okOrd) {
        var localById = {};
        for (var li = 0; li < state.orders.length; li++) {
          if (state.orders[li] && state.orders[li].orderId) {
            localById[state.orders[li].orderId] = state.orders[li];
          }
        }

        var mergedById = {};
        var nowMs = Date.now();
        if (ordersMap && typeof ordersMap === 'object') {
          var keys = Object.keys(ordersMap);
          for (var i = 0; i < keys.length; i++) {
            var o = ordersMap[keys[i]];
            if (!o || !o.orderId || deletedOrdersMap[o.orderId]) continue;
            // Keep local version if this device modified this order within the last 12 seconds
            var locTs = localOrderWriteTimestamps[o.orderId] || 0;
            if (localById[o.orderId] && (nowMs - locTs) < 12000) {
            mergedById[o.orderId] = localById[o.orderId];
          } else {
            if (localById[o.orderId]) {
              if (!Array.isArray(o.photos) && Array.isArray(localById[o.orderId].photos)) o.photos = localById[o.orderId].photos;
              if (!Array.isArray(o.pendingPhotos) && Array.isArray(localById[o.orderId].pendingPhotos)) o.pendingPhotos = localById[o.orderId].pendingPhotos;
            }
            mergedById[o.orderId] = o;
          }
          }
        }

        // Keep recently modified or unsynced offline local orders
        for (var j = 0; j < state.orders.length; j++) {
          var loc = state.orders[j];
          if (!loc || !loc.orderId || deletedOrdersMap[loc.orderId]) continue;
          var recentlyTouched = (nowMs - (localOrderWriteTimestamps[loc.orderId] || 0)) < 12000;
          if ((loc.pendingOnlineAlert || recentlyTouched) && !mergedById[loc.orderId]) {
            mergedById[loc.orderId] = loc;
          }
        }

        state.orders = Object.keys(mergedById).map(function (k) {
          var ordItem = mergedById[k];
          if (ordItem && Array.isArray(ordItem.resolvedPhotoIds)) {
            for (var rIdx = 0; rIdx < ordItem.resolvedPhotoIds.length; rIdx++) {
              markPhotoIdResolved(ordItem.resolvedPhotoIds[rIdx]);
            }
          }
          sanitizeOrderPendingPhotos(ordItem);
          return ordItem;
        }).sort(function (a, b) {
          return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        });
        writeJSON(KEYS.ORDERS, state.orders);
      }

      sendDirectFirebase('GET', 'customers', null, function (custMap, okCust) {
        if (okCust && custMap && typeof custMap === 'object') {
          state.customers = Object.assign({}, custMap, state.customers);
          writeJSON(KEYS.CUSTOMERS, state.customers);
        }

        sendDirectFirebase('GET', 'referrals', null, function (refMap) {
          isPullingCloud = false;
          if (refMap && typeof refMap === 'object') {
            state.referrals = Object.assign({}, refMap, state.referrals);
            writeJSON(KEYS.REFERRALS, state.referrals);
          }
          var afterFp = computeStateFingerprint();
          var actuallyChanged = (afterFp !== beforeFp);
          lastCloudFingerprint = afterFp;
          if (actuallyChanged || showFeedback) {
            rerenderActiveViews();
          } else {
            updateFloatingRiderTrackerBar();
          }
          if (showFeedback) showToast(ok ? 'Synced latest data from Firebase!' : 'Could not reach Firebase—check URL/Auth/Rules.');
          if (onComplete) onComplete(ok);
        });
      });
    });
  });
}

// Lightweight SSE stream ONLY on /sakura/config/updatedAt (tiny string, NEVER downloads full DB/photos!)
var liveEventSource = null;
function startFirebaseLiveStream() {
  if (liveEventSource) {
    try { liveEventSource.close(); } catch (e) {}
    liveEventSource = null;
  }
  // Smart polling every 12s handles orders/rider smoothly without WebView EventSource freeze!
}

function flushOfflineOrderAlertsOnOnline() {
  var reachedIso = new Date().toISOString();
  var changed = false;
  var pendingOrders = [];
  for (var i = 0; i < state.orders.length; i++) {
    var o = state.orders[i];
    if (o && o.pendingOnlineAlert) {
      o.pendingOnlineAlert = false;
      if (!o.receivedAt) o.receivedAt = reachedIso;
      changed = true;
      pendingOrders.push(o);
      pushOrderToCloud(o);
    }
  }
  if (changed) {
    writeJSON(KEYS.ORDERS, state.orders);
    rerenderActiveViews();
    var firstOrd = pendingOrders[0];
    var placedTxt = firstOrd.createdAt
      ? new Date(firstOrd.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
      : '';
    var reachedTxt = new Date(firstOrd.receivedAt || reachedIso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    var sumEl = document.getElementById('order-sent-summary');
    var linkEl = document.getElementById('order-sent-wa-link');
    if (sumEl) {
      sumEl.innerHTML =
        'Order <strong>' + esc(firstOrd.orderId) + '</strong> was placed <strong>Offline</strong> at <strong>' + esc(placedTxt) +
        '</strong> and synced to app database at <strong>' + esc(reachedTxt) + '</strong>.';
    }
    if (linkEl) linkEl.style.display = 'none';
    showOrderConfirmedOverlay(firstOrd.orderId, firstOrd.deliveryType, firstOrd.deliveryFee);
    showToast('Online now! Offline order ' + firstOrd.orderId + ' synced & message ready.');
  }
}

window.addEventListener('online', function () {
  state.cloudConnected = true;
  updateCloudBadgeUI();
  flushSyncQueue(function () {
    flushOfflineOrderAlertsOnOnline();
  });
  flushOfflineOrderAlertsOnOnline();
  pullAllFromCloud(false);
  startFirebaseLiveStream();
});

window.addEventListener('offline', function () {
  state.cloudConnected = false;
  updateCloudBadgeUI();
});

document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'visible') {
    flushSyncQueue();
    pullAllFromCloud(false);
    if (!liveEventSource) startFirebaseLiveStream();
  }
});

function isUserEditingStaffForm() {
  var staffScreen = document.getElementById('screen-staff');
  if (!staffScreen || !staffScreen.classList.contains('active')) return false;
  var activeEl = document.activeElement;
  if (activeEl && staffScreen.contains(activeEl)) {
    var tag = activeEl.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return true;
  }
  var draftNames = ['admin-new-cat-name', 'admin-new-item-name', 'admin-new-item-min', 'admin-new-item-max'];
  for (var i = 0; i < draftNames.length; i++) {
    var el = document.getElementById(draftNames[i]);
    if (el && String(el.value || '').trim() !== '') return true;
  }
  return false;
}

function rerenderActiveViews() {
  if (document.getElementById('screen-customer') && document.getElementById('screen-customer').classList.contains('active')) {
    refreshCustomerUI();
    if (document.getElementById('tab-cart').classList.contains('active')) renderCart();
    if (document.getElementById('tab-orders').classList.contains('active')) renderCustomerOrders();
    if (document.getElementById('tab-account').classList.contains('active')) renderAccountTab();
  }
  if (document.getElementById('screen-staff') && document.getElementById('screen-staff').classList.contains('active')) {
    if (window.staffAccountOpen || isUserEditingStaffForm()) return;
    // Do not destroy active map/forms on Admin Controls branding/cloud/security tabs during background sync
    if (state.staffRole === 'admin' && state.adminPage === 'controls' && state.adminTab !== 'orders') return;
    if (state.staffRole === 'admin' && typeof renderAdminPortal === 'function') renderAdminPortal();
    if (state.staffRole === 'employee' && typeof renderEmployeePortal === 'function') renderEmployeePortal();
    if (state.staffRole === 'rider' && typeof renderRiderPortal === 'function') renderRiderPortal();
  }
}

function generatePresetSeasonLogo(preset) {
  var baseSrc = window.SAKURA_DEFAULT_LOGO;
  var canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  var ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0A0E1A';
  ctx.fillRect(0, 0, 256, 256);

  var img = new Image();
  img.onload = function () {
    ctx.drawImage(img, 36, 44, 184, 176);
    if (preset === 'christmas') {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(138, 44);
      ctx.lineTo(206, 20);
      ctx.lineTo(188, 72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(208, 20, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(132, 42, 62, 11);
    } else if (preset === 'diwali') {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(198, 42, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(198, 36, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (preset === 'monsoon') {
      ctx.fillStyle = '#3B82F6';
      ctx.beginPath();
      ctx.arc(198, 42, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    var dataUrl = canvas.toDataURL('image/png');
    syncAllLogos(dataUrl, false);
    pushLogoToCloud(dataUrl);
    pushConfigToCloud();
    if (state.staffRole === 'admin' && typeof renderAdminPortal === 'function') renderAdminPortal();
    showToast('Seasonal logo updated & synced!');
  };
  img.src = baseSrc;
}

function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatINR(num) {
  return '₹' + Number(num || 0).toLocaleString('en-IN');
}

function formatPriceDisplay(minPrice, maxPrice, unitLabel) {
  var suffix = unitLabel ? (' ' + unitLabel) : '';
  if (maxPrice != null && Number(maxPrice) > Number(minPrice)) {
    return formatINR(minPrice) + '–' + Number(maxPrice).toLocaleString('en-IN') + suffix;
  }
  return formatINR(minPrice) + suffix;
}

function showToast(msg) {
  var el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(function () {
    el.classList.remove('show');
  }, 2600);
}

function syncAllLogos(newLogoSrc, fromCloud) {
  var resolved = newLogoSrc && newLogoSrc.trim() ? newLogoSrc : window.SAKURA_DEFAULT_LOGO;
  window.SAKURA_ACTIVE_LOGO = resolved;
  if (!fromCloud) {
    try {
      if (newLogoSrc && newLogoSrc.trim()) localStorage.setItem(KEYS.LOGO, newLogoSrc);
      else localStorage.removeItem(KEYS.LOGO);
    } catch (e) {
      showToast('Logo too large for browser storage. Try a smaller image.');
      return;
    }
  }
  var imgs = document.querySelectorAll('[data-sakura-logo]');
  for (var i = 0; i < imgs.length; i++) imgs[i].src = resolved;
  if (window.sakuraApplyHeadIcons) window.sakuraApplyHeadIcons(resolved);
}

function getCurrentCustomer() {
  if (!state.activePhone || !state.customers[state.activePhone]) return null;
  return state.customers[state.activePhone];
}

function getActiveAddress(customer) {
  if (!customer || !customer.addresses || !customer.addresses.length) return null;
  for (var i = 0; i < customer.addresses.length; i++) {
    if (customer.addresses[i].id === customer.activeAddressId) return customer.addresses[i];
  }
  return customer.addresses[0];
}

function generateReferralCode(phone) {
  var clean = String(phone || '').replace(/\D/g, '');
  var suffix = clean.slice(-4);
  if (suffix.length < 4) suffix = String(Math.floor(1000 + Math.random() * 9000));
  return 'SAKURA-' + suffix;
}

function findCatalogItem(itemId) {
  for (var c = 0; c < state.catalog.length; c++) {
    var cat = state.catalog[c];
    for (var i = 0; i < cat.items.length; i++) {
      if (cat.items[i].id === itemId) return { category: cat, item: cat.items[i] };
    }
  }
  return null;
}

/* =========================================================
   PURE-JS QR CODE GENERATOR
   ========================================================= */
var QRGenerator = (function () {
  var EXP = new Array(256);
  var LOG = new Array(256);
  (function initGalois() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    EXP[255] = EXP[0];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[(LOG[a] + LOG[b]) % 255];
  }

  function rsGeneratorPoly(ecLen) {
    var poly = [1];
    for (var i = 0; i < ecLen; i++) {
      var next = new Array(poly.length + 1).fill(0);
      var factor = EXP[i];
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(dataBytes, ecLen) {
    var gen = rsGeneratorPoly(ecLen);
    var msg = dataBytes.slice();
    for (var k = 0; k < ecLen; k++) msg.push(0);
    for (var i = 0; i < dataBytes.length; i++) {
      var coef = msg[i];
      if (coef !== 0) {
        for (var j = 0; j < gen.length; j++) msg[i + j] ^= gfMul(gen[j], coef);
      }
    }
    return msg.slice(dataBytes.length);
  }

  var VERSIONS = [
    null,
    { size: 21, totalData: 19, ecPerBlock: 7, blocks: 1, align: [] },
    { size: 25, totalData: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
    { size: 29, totalData: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
    { size: 33, totalData: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
    { size: 37, totalData: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
    { size: 41, totalData: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] },
    { size: 45, totalData: 156, ecPerBlock: 20, blocks: 2, align: [6, 22, 38] }
  ];

  function encodeTextBytes(text) {
    var utf8 = unescape(encodeURIComponent(text));
    var bytes = [];
    for (var i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i));
    var verIdx = 1;
    while (verIdx < VERSIONS.length && VERSIONS[verIdx].totalData < bytes.length + 2) verIdx++;
    if (verIdx >= VERSIONS.length) {
      verIdx = VERSIONS.length - 1;
      bytes = bytes.slice(0, VERSIONS[verIdx].totalData - 2);
    }
    var spec = VERSIONS[verIdx];
    var bits = [];
    function pushBits(val, len) {
      for (var b = len - 1; b >= 0; b--) bits.push((val >> b) & 1);
    }
    pushBits(4, 4);
    pushBits(bytes.length, 8);
    for (var i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
    var maxBits = spec.totalData * 8;
    pushBits(0, Math.min(4, maxBits - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    var codewords = [];
    for (var p = 0; p < bits.length; p += 8) {
      var cw = 0;
      for (var q = 0; q < 8; q++) cw = (cw << 1) | bits[p + q];
      codewords.push(cw);
    }
    var padBytes = [0xec, 0x11], padIdx = 0;
    while (codewords.length < spec.totalData) codewords.push(padBytes[padIdx++ % 2]);
    var blocksData = [], blocksEc = [], perBlock = Math.floor(spec.totalData / spec.blocks), offset = 0;
    for (var b = 0; b < spec.blocks; b++) {
      var slice = codewords.slice(offset, offset + perBlock);
      offset += perBlock;
      blocksData.push(slice);
      blocksEc.push(rsRemainder(slice, spec.ecPerBlock));
    }
    var finalStream = [];
    for (var i = 0; i < perBlock; i++) for (var b = 0; b < spec.blocks; b++) finalStream.push(blocksData[b][i]);
    for (var i = 0; i < spec.ecPerBlock; i++) for (var b = 0; b < spec.blocks; b++) finalStream.push(blocksEc[b][i]);
    return { spec: spec, version: verIdx, stream: finalStream };
  }

  function buildMatrix(text) {
    var enc = encodeTextBytes(text);
    var N = enc.spec.size;
    var grid = Array.from({ length: N }, function () { return new Array(N).fill(null); });
    var fixed = Array.from({ length: N }, function () { return new Array(N).fill(false); });
    function setMod(r, c, val, isFixed) {
      if (r < 0 || c < 0 || r >= N || c >= N) return;
      grid[r][c] = val ? 1 : 0;
      if (isFixed) fixed[r][c] = true;
    }
    function placeFinder(r0, c0) {
      for (var r = -1; r <= 7; r++) {
        for (var c = -1; c <= 7; c++) {
          var inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          var inBorder = r === 0 || r === 6 || c === 0 || c === 6;
          var inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setMod(r0 + r, c0 + c, inOuter && (inBorder || inCore), true);
        }
      }
    }
    placeFinder(0, 0); placeFinder(0, N - 7); placeFinder(N - 7, 0);
    var al = enc.spec.align;
    for (var i = 0; i < al.length; i++) {
      for (var j = 0; j < al.length; j++) {
        var ar = al[i], ac = al[j];
        if (fixed[ar][ac]) continue;
        for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++) setMod(ar + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1, true);
      }
    }
    for (var i = 8; i < N - 8; i++) {
      if (!fixed[6][i]) setMod(6, i, i % 2 === 0, true);
      if (!fixed[i][6]) setMod(i, 6, i % 2 === 0, true);
    }
    setMod(N - 8, 8, 1, true);
    for (var i = 0; i < 9; i++) { if (!fixed[8][i]) setMod(8, i, 0, true); if (!fixed[i][8]) setMod(i, 8, 0, true); }
    for (var i = 0; i < 8; i++) { if (!fixed[8][N - 1 - i]) setMod(8, N - 1 - i, 0, true); if (!fixed[N - 1 - i][8]) setMod(N - 1 - i, 8, 0, true); }
    if (enc.version >= 7) {
      for (var r = 0; r < 6; r++) for (var c = 0; c < 3; c++) { setMod(r, N - 11 + c, 0, true); setMod(N - 11 + c, r, 0, true); }
    }
    var bitList = [];
    for (var s = 0; s < enc.stream.length; s++) for (var b = 7; b >= 0; b--) bitList.push((enc.stream[s] >> b) & 1);
    var bitIdx = 0, upward = true;
    for (var col = N - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (var step = 0; step < N; step++) {
        var row = upward ? N - 1 - step : step;
        for (var dx = 0; dx < 2; dx++) {
          var c = col - dx;
          if (!fixed[row][c]) {
            var rawBit = bitIdx < bitList.length ? bitList[bitIdx++] : 0;
            grid[row][c] = ((row + c) % 2 === 0) ? (rawBit ^ 1) : rawBit;
          }
        }
      }
      upward = !upward;
    }
    var fmt = 0x77c4;
    var f1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
    var f2 = [[N-1,8],[N-2,8],[N-3,8],[N-4,8],[N-5,8],[N-6,8],[N-7,8],[8,N-8],[8,N-7],[8,N-6],[8,N-5],[8,N-4],[8,N-3],[8,N-2],[8,N-1]];
    for (var i = 0; i < 15; i++) {
      var bit = (fmt >> (14 - i)) & 1;
      grid[f1[i][0]][f1[i][1]] = bit;
      grid[f2[i][0]][f2[i][1]] = bit;
    }
    if (enc.version >= 7) {
      var vBits = 0x07c94;
      for (var i = 0; i < 18; i++) {
        var vb = (vBits >> i) & 1, vr = Math.floor(i / 3), vc = N - 11 + (i % 3);
        grid[vr][vc] = vb; grid[vc][vr] = vb;
      }
    }
    return grid;
  }

  function renderToCanvas(canvas, text) {
    if (!canvas) return;
    var matrix = buildMatrix(text), n = matrix.length, quiet = 3, total = n + quiet * 2;
    var pxSize = canvas.width || 180, scale = Math.max(2, Math.floor(pxSize / total)), actual = total * scale;
    canvas.width = actual; canvas.height = actual;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, actual, actual);
    ctx.fillStyle = '#0A0A0A';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (matrix[r][c] === 1) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
  }
  return { renderToCanvas: renderToCanvas };
})();

function initSilentPWA() {
  try {
    if ('serviceWorker' in navigator && window.location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
    }
  } catch (e) {}
}

function showScreen(screenId) {
  var screens = document.querySelectorAll('.screen');
  for (var i = 0; i < screens.length; i++) screens[i].classList.remove('active');
  var target = document.getElementById(screenId);
  if (target) target.classList.add('active');
}

function scrollAppToTop() {
  try { window.scrollTo(0, 0); } catch (e) {}
  try { document.documentElement.scrollTop = 0; } catch (e) {}
  try { document.body.scrollTop = 0; } catch (e) {}
  try {
    var shell = document.getElementById('app-shell');
    if (shell) shell.scrollTop = 0;
  } catch (e) {}
}


var pendingOrderPhotoDrafts = {}; // key: orderId -> { dataUrl, caption, fileName }

function compressOrderPhotoFile(file, onReady) {
  if (!file) { if (onReady) onReady(null); return; }
  var reader = new FileReader();
  reader.onload = function (ev) {
    var img = new Image();
    img.onload = function () {
      var maxDim = 640;
      var w = img.width || 600;
      var h = img.height || 600;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.max(1, Math.round((h * maxDim) / w));
          w = maxDim;
        } else {
          w = Math.max(1, Math.round((w * maxDim) / h));
          h = maxDim;
        }
      }
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      try {
        var outUrl = canvas.toDataURL('image/jpeg', 0.65);
        if (onReady) onReady(outUrl);
      } catch (err) {
        if (onReady) onReady(ev.target.result);
      }
    };
    img.onerror = function () {
      if (onReady) onReady(null);
    };
    img.src = ev.target.result;
  };
  reader.onerror = function () {
    if (onReady) onReady(null);
  };
  reader.readAsDataURL(file);
}

var RESOLVED_PHOTOS_KEY = 'sakura_resolved_photo_ids_v1';
var resolvedPhotoIdsMap = readJSON(RESOLVED_PHOTOS_KEY, {});

function markPhotoIdResolved(photoId) {
  if (!photoId) return;
  resolvedPhotoIdsMap[photoId] = Date.now();
  var keys = Object.keys(resolvedPhotoIdsMap);
  if (keys.length > 500) {
    keys.sort(function (a, b) { return (resolvedPhotoIdsMap[a] || 0) - (resolvedPhotoIdsMap[b] || 0); });
    for (var i = 0; i < keys.length - 500; i++) delete resolvedPhotoIdsMap[keys[i]];
  }
  writeJSON(RESOLVED_PHOTOS_KEY, resolvedPhotoIdsMap);
}

function isPhotoIdResolved(ord, photoId) {
  if (!photoId) return false;
  if (resolvedPhotoIdsMap[photoId]) return true;
  if (ord && Array.isArray(ord.resolvedPhotoIds) && ord.resolvedPhotoIds.indexOf(photoId) !== -1) return true;
  if (ord && Array.isArray(ord.photos) && ord.photos.some(function (ap) { return ap && ap.id === photoId; })) return true;
  return false;
}

function sanitizeOrderPendingPhotos(ord) {
  if (!ord) return;
  if (!Array.isArray(ord.pendingPhotos)) {
    ord.pendingPhotos = [];
    return;
  }
  ord.pendingPhotos = ord.pendingPhotos.filter(function (p) {
    return p && p.id && !isPhotoIdResolved(ord, p.id);
  });
}


function buildCustomerApprovedPhotosHtml(ord) {
  var approvedList = Array.isArray(ord.photos) ? ord.photos : [];
  if (!approvedList.length && Number(ord.photoCount || 0) > 0) {
    fetchOrderPhotosFromCloud(ord.orderId, function (ok) {
      if (ok && document.getElementById('tab-orders') && document.getElementById('tab-orders').classList.contains('active')) {
        if (typeof renderCustomerOrders === 'function') renderCustomerOrders();
      }
    });
    return '<div style="margin-top:8px;font-size:11.5px;color:var(--royal-deep);font-weight:700;">📷 Loading ' + Number(ord.photoCount) + ' verified garment photo(s)...</div>';
  }
  if (!approvedList.length) return '';
  return (
    '<div style="margin-top:8px;padding:8px 10px;background:var(--pearl);border:1px solid var(--border);border-radius:10px;">' +
      '<div style="font-size:11.5px;font-weight:800;color:var(--black);margin-bottom:6px;">📷 Verified Garment Photos (' + approvedList.length + ')</div>' +
      '<div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:8px;">' +
      approvedList.map(function (p) {
        return (
          '<div style="background:var(--white);border:1px solid var(--border);border-radius:8px;padding:5px;">' +
            '<img src="' + esc(p.dataUrl) + '" alt="Garment Photo" style="width:100%;height:105px;object-fit:cover;border-radius:6px;" />' +
            (p.caption ? '<div style="font-size:11px;color:var(--text-secondary);font-weight:700;margin-top:4px;">' + esc(p.caption) + '</div>' : '') +
          '</div>'
        );
      }).join('') +
      '</div>' +
    '</div>'
  );
}


/* =========================================================
   UNIFIED ROLE NOTIFICATIONS, LIVE RIDER GPS & PIECE HANDOVER
   ========================================================= */
var NOTIF_LOG_KEY = 'sakura_notifications_v1';
var RIDER_LIVE_KEY = 'sakura_rider_live_v1';
var liveRiderWatchId = null;
var activeTrackerOrderId = null;

state.notifications = readJSON(NOTIF_LOG_KEY, []);
state.riderLive = readJSON(RIDER_LIVE_KEY, {
  active: false,
  lat: null,
  lng: null,
  speed: null,
  heading: null,
  accuracy: null,
  riderId: 'RDR-01',
  orderId: '',
  arrivedOrderId: '',
  updatedAt: ''
});

function requestNotificationPermissionSilent() {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(function () {});
    }
  } catch (e) {}
}

function showRoleNotification(targetRole, title, body, opts) {
  opts = opts || {};
  var nObj = {
    id: 'ntf_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
    targetRole: String(targetRole || 'customer').toLowerCase(),
    title: String(title || 'Sakura Update'),
    body: String(body || ''),
    orderId: opts.orderId || '',
    employeeId: opts.employeeId || '',
    createdAt: new Date().toISOString(),
    acked: false
  };
  state.notifications.unshift(nObj);
  state.notifications = state.notifications.slice(0, 120);
  writeJSON(NOTIF_LOG_KEY, state.notifications);
  fbRequest('PUT', 'notifications/' + encodeURIComponent(nObj.id), nObj);

  // System/OS notification only — no in-app notification box

  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(function (reg) {
          if (reg && reg.showNotification) {
            reg.showNotification(nObj.title, {
              body: nObj.body,
              icon: window.SAKURA_ACTIVE_LOGO || './icon-192.png?v=16',
              tag: nObj.orderId || nObj.id,
              renotify: true
            });
          }
        }).catch(function () {});
      } else {
        new Notification(nObj.title, { body: nObj.body });
      }
    }
  } catch (e) {}
}

function getCurrentActiveRoleForNotif() {
  var staffScr = document.getElementById('screen-staff');
  if (staffScr && staffScr.classList.contains('active')) {
    return String(state.staffRole || 'admin').toLowerCase();
  }
  return 'customer';
}

function ackNotificationById(notifId) {
  for (var i = 0; i < state.notifications.length; i++) {
    if (state.notifications[i].id === notifId) {
      state.notifications[i].acked = true;
      state.notifications[i].ackedAt = new Date().toISOString();
    }
  }
  writeJSON(NOTIF_LOG_KEY, state.notifications);
  var box = document.getElementById('sakura-notif-toast');
  if (box) box.classList.remove('show');
}

function buildRoleNotificationsPanelHtml(roleName) {
  var rLower = String(roleName || 'customer').toLowerCase();
  var list = (state.notifications || []).filter(function (n) {
    return n.targetRole === rLower || n.targetRole === 'all';
  }).slice(0, 8);
  if (!list.length) return '';
  return (
    '<div class="card card-royal" style="margin-bottom:12px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
        '<div style="font-size:14px;font-weight:800;">🔔 Notifications (' + esc(roleName.toUpperCase()) + ')</div>' +
        '<span class="royal-badge">' + list.length + ' updates</span>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px;">' +
      list.map(function (n) {
        var tm = '';
        try { tm = new Date(n.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); } catch (e) {}
        return (
          '<div style="padding:9px 11px;border-radius:10px;border:1px solid ' + (n.acked ? 'var(--border)' : 'var(--royal-border)') + ';background:' + (n.acked ? 'var(--pearl)' : 'var(--royal-soft)') + ';display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font-size:12.5px;font-weight:800;">' + esc(n.title) + (tm ? ' <span style="font-size:10.5px;color:var(--muted);font-weight:600;">• ' + esc(tm) + '</span>' : '') + '</div>' +
              '<div style="font-size:12px;color:var(--text-secondary);">' + esc(n.body) + '</div>' +
            '</div>' +
            (!n.acked
              ? '<button type="button" class="btn btn-royal btn-sm" style="padding:5px 10px;font-size:11.5px;white-space:nowrap;" data-ack-notif-id="' + esc(n.id) + '">OK</button>'
              : '<span style="font-size:11px;color:var(--muted);font-weight:700;">✓ OK</span>') +
          '</div>'
        );
      }).join('') +
      '</div>' +
    '</div>'
  );
}


function isInstalledApkOrStandaloneApp() {
  try {
    var bridge = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (bridge) return true;
    var ua = String(navigator.userAgent || '');
    if (/SakuraAndroidApp|\bwv\b/i.test(ua) && /Android/i.test(ua)) return true;
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    if (navigator.standalone === true) return true;
  } catch (e) {}
  return false;
}

var LOC_PERM_GRANTED_KEY = 'sakura_loc_perm_granted_v1';

function tryNetworkApproxLocation(onNetOk, onNetFail) {
  try {
    fetch('https://ipwho.is/', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.success !== false && d.latitude != null && d.longitude != null) {
          onNetOk({
            lat: Number(Number(d.latitude).toFixed(7)),
            lng: Number(Number(d.longitude).toFixed(7)),
            accuracy: 1500,
            source: 'network'
          });
        } else if (onNetFail) {
          onNetFail();
        }
      })
      .catch(function () { if (onNetFail) onNetFail(); });
  } catch (e) {
    if (onNetFail) onNetFail();
  }
}

/* Smart GPS helper for Web, PWA, and Android APK WebView */
function acquireDeviceGpsOnce(onSuccess, onFail, opts) {
  opts = opts || {};
  var settled = false;
  function finishOk(fix) {
    if (settled) return;
    settled = true;
    try { localStorage.setItem(LOC_PERM_GRANTED_KEY, 'true'); } catch (e) {}
    onSuccess(fix);
  }
  function finishErr(err) {
    if (settled) return;
    settled = true;
    if (onFail) onFail(err);
  }

  // 1. Optional native Android WebView bridge check if injected by APK wrapper
  try {
    var bridge = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (bridge && typeof bridge.getLastKnownLocation === 'function') {
      var raw = bridge.getLastKnownLocation();
      var parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (parsed && parsed.lat != null && parsed.lng != null) {
        finishOk({
          lat: Number(Number(parsed.lat).toFixed(7)),
          lng: Number(Number(parsed.lng).toFixed(7)),
          accuracy: parsed.accuracy || 20,
          source: 'android_bridge'
        });
        return;
      }
    }
  } catch (e) {}

  if (!navigator.geolocation) {
    if (!opts.strictGpsOnly) {
      tryNetworkApproxLocation(finishOk, function () {
        finishErr({ code: 2, message: 'Geolocation not supported on this device.' });
      });
    } else {
      finishErr({ code: 2, message: 'Geolocation not supported on this device.' });
    }
    return;
  }

  // 2. Try High Accuracy GPS first, then Relaxed/Cached GPS, then Network Location fallback
  navigator.geolocation.getCurrentPosition(
    function (pos) {
      finishOk({
        lat: Number(pos.coords.latitude.toFixed(7)),
        lng: Number(pos.coords.longitude.toFixed(7)),
        accuracy: pos.coords.accuracy || null,
        speed: pos.coords.speed || null,
        heading: pos.coords.heading || null,
        source: 'gps_high'
      });
    },
    function (err1) {
      navigator.geolocation.getCurrentPosition(
        function (pos2) {
          finishOk({
            lat: Number(pos2.coords.latitude.toFixed(7)),
            lng: Number(pos2.coords.longitude.toFixed(7)),
            accuracy: pos2.coords.accuracy || null,
            speed: pos2.coords.speed || null,
            heading: pos2.coords.heading || null,
            source: 'gps_low'
          });
        },
        function (err2) {
          var finalErr = err2 || err1 || { code: 2, message: 'GPS unavailable' };
          if (opts.allowNetworkFallback && finalErr.code !== 1) {
            tryNetworkApproxLocation(finishOk, function () { finishErr(finalErr); });
          } else {
            finishErr(finalErr);
          }
        },
        { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 }
      );
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
  );
}

function handleMandatoryLocationRequest() {
  var stEl = document.getElementById('mandatory-loc-status');
  var retryBtn = document.getElementById('mandatory-loc-retry-btn');
  if (stEl) { stEl.style.display = 'block'; stEl.textContent = 'Connecting GPS...'; }
  acquireDeviceGpsOnce(
    function (fix) {
      dismissMandatoryLocationModal();
      if (document.getElementById('screen-login').classList.contains('active')) {
        var inst = mapInstances['login-map-box'];
        if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
        else updateLoginPinBanner(fix.lat, fix.lng);
      }
      showToast('GPS connected & map pinned to your location!');
    },
    function (err) {
      if (retryBtn) retryBtn.style.display = 'block';
      if (stEl) {
        stEl.className = 'pin-status-pill';
        stEl.style.borderColor = 'var(--red)';
        stEl.style.color = 'var(--red)';
        stEl.textContent = (err && err.code === 1)
          ? '⚠️ Location permission required! Please turn ON Location/GPS and tap "Allow Location Now".'
          : '⚠️ GPS still turning ON — tap "I Enabled Location in Settings — Retry" or tap on the map.';
      }
      showToast('Please enable Location/GPS to continue.');
    },
    { allowNetworkFallback: false }
  );
}

document.getElementById('mandatory-loc-allow-btn').addEventListener('click', handleMandatoryLocationRequest);
document.getElementById('mandatory-loc-retry-btn').addEventListener('click', handleMandatoryLocationRequest);

var MANDATORY_MODAL_SKIPPED_KEY = 'sakura_mandatory_modal_bypass_v1';

function dismissMandatoryLocationModal() {
  var modal = document.getElementById('modal-mandatory-location');
  if (modal) modal.classList.remove('open');
  try { localStorage.setItem(MANDATORY_MODAL_SKIPPED_KEY, 'true'); } catch (e) {}
}

var ONE_TIME_LOC_DONE_KEY = 'sakura_one_time_loc_prompt_done_v1';

function ensureMandatoryLocationPermission(roleContext, onGranted) {
  var modal = document.getElementById('modal-mandatory-location');
  var alreadyGranted = false;
  try {
    alreadyGranted = localStorage.getItem(LOC_PERM_GRANTED_KEY) === 'true';
  } catch (e) {}

  function applyFixToLoginMap(fix) {
    if (!fix || fix.lat == null || fix.lng == null) return;
    var loginScr = document.getElementById('screen-login');
    if (loginScr && loginScr.classList.contains('active')) {
      var inst = mapInstances['login-map-box'];
      if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
      else updateLoginPinBanner(fix.lat, fix.lng);
    }
  }

  function showMandatoryPromptModal() {
    if (!modal) { if (onGranted) onGranted(); return; }
    var stEl = document.getElementById('mandatory-loc-status');
    if (stEl) {
      stEl.className = 'pin-status-pill';
      stEl.style.display = 'none';
    }
    modal.classList.add('open');
  }

  if (alreadyGranted) {
    if (modal) modal.classList.remove('open');
    acquireDeviceGpsOnce(function (fix) {
      applyFixToLoginMap(fix);
      if (onGranted) onGranted(fix);
    }, function () {
      if (onGranted) onGranted(null);
    }, { allowNetworkFallback: true });
    return;
  }

  showMandatoryPromptModal();
}

function publishRiderLiveCoords(lat, lng, extra) {
  extra = extra || {};
  var payload = {
    active: true,
    lat: Number(Number(lat).toFixed(7)),
    lng: Number(Number(lng).toFixed(7)),
    accuracy: extra.accuracy != null ? Number(extra.accuracy) : null,
    speed: extra.speed != null ? Number(extra.speed) : null,
    heading: extra.heading != null ? Number(extra.heading) : null,
    riderId: extra.riderId || state.riderLive.riderId || 'RDR-01',
    orderId: extra.orderId || state.riderLive.orderId || '',
    arrivedOrderId: extra.arrivedOrderId != null ? extra.arrivedOrderId : (state.riderLive.arrivedOrderId || ''),
    updatedAt: new Date().toISOString()
  };
  state.riderLive = payload;
  writeJSON(RIDER_LIVE_KEY, payload);
  fbRequest('PUT', 'riderLive', payload);
  updateFloatingRiderTrackerBar();
  if (document.getElementById('modal-live-rider') && document.getElementById('modal-live-rider').classList.contains('open')) {
    updateLiveRiderModalMap(activeTrackerOrderId);
  }
}

function startContinuousRiderLiveLocation(orderId, riderId) {
  if (!navigator.geolocation) {
    showToast('GPS not supported on this device.');
    return;
  }
  if (liveRiderWatchId != null) {
    try { navigator.geolocation.clearWatch(liveRiderWatchId); } catch (e) {}
    liveRiderWatchId = null;
  }
  var rId = riderId || (state.riderLive && state.riderLive.riderId) || 'RDR-01';
  var oId = orderId || (state.riderLive && state.riderLive.orderId) || '';

  acquireDeviceGpsOnce(function (fix) {
    publishRiderLiveCoords(fix.lat, fix.lng, { riderId: rId, orderId: oId, accuracy: fix.accuracy, speed: fix.speed });
  });

  try {
    liveRiderWatchId = navigator.geolocation.watchPosition(
      function (pos) {
        publishRiderLiveCoords(pos.coords.latitude, pos.coords.longitude, {
          riderId: rId,
          orderId: oId,
          accuracy: pos.coords.accuracy,
          speed: pos.coords.speed,
          heading: pos.coords.heading
        });
      },
      function () {},
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    );
  } catch (e) {}

  // Also keep heartbeat interval so even if watchPosition pauses in WebView, last/current fix stays synced
  clearInterval(window.__riderLiveHeartbeat);
  window.__riderLiveHeartbeat = setInterval(function () {
    if (state.staffRole !== 'rider' && !state.riderLive.active) return;
    acquireDeviceGpsOnce(function (fix) {
      publishRiderLiveCoords(fix.lat, fix.lng, { riderId: rId, orderId: oId, accuracy: fix.accuracy });
    });
  }, 12000);
}

function updateFloatingRiderTrackerBar() {
  var bar = document.getElementById('floating-rider-bar');
  var titleEl = document.getElementById('floating-rider-title');
  var subEl = document.getElementById('floating-rider-sub');
  if (!bar || !titleEl || !subEl) return;

  var cust = getCurrentCustomer();
  var activeOrd = null;
  if (cust && Array.isArray(state.orders)) {
    for (var i = 0; i < state.orders.length; i++) {
      var o = state.orders[i];
      if (o && o.customerPhone === cust.phone && (o.riderAppointed || o.riderArrivedAtLocation) && o.status !== 'Delivered' && o.status !== 'Cancelled') {
        activeOrd = o;
        break;
      }
    }
  }

  if (!activeOrd && !(state.riderLive && state.riderLive.active)) {
    bar.classList.remove('visible');
    return;
  }

  var oid = activeOrd ? activeOrd.orderId : (state.riderLive.orderId || 'Active Order');
  var arrived = activeOrd ? !!activeOrd.riderArrivedAtLocation : !!state.riderLive.arrivedOrderId;
  titleEl.textContent = arrived
    ? ('📍 Rider Arrived at Location (' + oid + ')')
    : ('🛵 Rider Appointed (' + oid + ')');
  subEl.textContent = arrived
    ? 'Rider has reached your pickup location • Tap View to track'
    : 'Rider is heading to your location • Tap View to track live';
  bar.setAttribute('data-track-order-id', oid);
  bar.classList.add('visible');
}

var liveTrackerMapInst = null;
function openLiveRiderTrackerModal(orderId) {
  activeTrackerOrderId = orderId || '';
  openModal('modal-live-rider');
  setTimeout(function () {
    updateLiveRiderModalMap(activeTrackerOrderId);
  }, 120);
}

function updateLiveRiderModalMap(orderId) {
  var titleEl = document.getElementById('live-rider-modal-title');
  var infoEl = document.getElementById('live-rider-modal-info');
  var coordsEl = document.getElementById('live-rider-coords-bar');
  var mapBoxId = 'live-rider-map-box';
  var el = document.getElementById(mapBoxId);
  if (!el || typeof L === 'undefined') return;

  var ord = state.orders.find(function (o) { return o.orderId === orderId; });
  var rl = state.riderLive || {};
  var rLat = (rl.lat != null && !isNaN(Number(rl.lat)))
    ? Number(rl.lat)
    : ((ord && ord.riderLastLat != null) ? Number(ord.riderLastLat) : Number(state.settings.shopLat || 29.3854421));
  var rLng = (rl.lng != null && !isNaN(Number(rl.lng)))
    ? Number(rl.lng)
    : ((ord && ord.riderLastLng != null) ? Number(ord.riderLastLng) : Number(state.settings.shopLng || 76.9487159));

  var destLat = (ord && ord.lat != null) ? Number(ord.lat) : Number(state.settings.shopLat || 29.3854421);
  var destLng = (ord && ord.lng != null) ? Number(ord.lng) : Number(state.settings.shopLng || 76.9487159);
  var distToDest = computeDistanceKm(rLat, rLng, destLat, destLng);

  if (titleEl) titleEl.textContent = '🛵 Live Rider Location' + (orderId ? (' — ' + orderId) : '');
  if (infoEl) {
    infoEl.textContent =
      (ord ? ('Order: ' + ord.orderId + ' • ' + ord.customerName + ' • ' + ord.addressText) : 'Live Rider GPS Feed') +
      (distToDest != null ? (' • Distance to destination: ' + distToDest.toFixed(2) + ' km') : '');
  }
  if (coordsEl) {
    var updTxt = rl.updatedAt ? new Date(rl.updatedAt).toLocaleTimeString('en-IN') : 'Live';
    coordsEl.textContent = 'Rider GPS: ' + rLat.toFixed(5) + ', ' + rLng.toFixed(5) + ' • Updated: ' + updTxt;
  }

  if (!liveTrackerMapInst) {
    var map = L.map(mapBoxId, { zoomControl: true, attributionControl: false }).setView([rLat, rLng], 16);
    attachResilientMapTiles(map);
    var destMarker = L.circleMarker([destLat, destLng], {
      radius: 7, color: '#0A0A0A', fillColor: '#16A34A', fillOpacity: 1, weight: 2
    }).addTo(map).bindTooltip('Destination / Pickup Pin');
    var riderMarker = L.marker([rLat, rLng], { icon: createRiderDivIcon() }).addTo(map).bindTooltip('Live Rider');
    liveTrackerMapInst = { map: map, destMarker: destMarker, riderMarker: riderMarker };
    setTimeout(function () { try { map.invalidateSize(true); } catch (e) {} }, 180);
    setTimeout(function () { try { map.invalidateSize(true); } catch (e) {} }, 550);
  } else {
    liveTrackerMapInst.riderMarker.setLatLng([rLat, rLng]);
    liveTrackerMapInst.destMarker.setLatLng([destLat, destLng]);
    liveTrackerMapInst.map.setView([rLat, rLng], 16);
    setTimeout(function () { try { liveTrackerMapInst.map.invalidateSize(true); } catch (e) {} }, 150);
  }
}


/* =========================================================
   MODALS & GLOBAL EVENT WIRING
   ========================================================= */
function openModal(id) {
  var m = document.getElementById(id);
  if (m) m.classList.add('open');
}

function closeModal(id) {
  var m = document.getElementById(id);
  if (m) m.classList.remove('open');
}


function isRunningAsNativeApk() {
  try {
    if (window.SakuraAndroid || window.Android || window.AndroidInterface) return true;
    var ref = String((document && document.referrer) || '');
    if (ref.indexOf('android-app://') === 0) return true;
    if (window.location && window.location.protocol === 'file:') return true;
  } catch (e) {}
  return false;
}

function isRunningAsInstalledPwa() {
  try {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) return true;
    if (window.navigator && window.navigator.standalone === true) return true;
  } catch (e) {}
  return false;
}

function isIosDeviceUser() {
  try {
    var ua = String((navigator && navigator.userAgent) || '');
    var plat = String((navigator && navigator.platform) || '');
    if (/iPad|iPhone|iPod/i.test(ua)) return true;
    if (plat === 'MacIntel' && navigator && navigator.maxTouchPoints > 1) return true;
  } catch (e) {}
  return false;
}

function isAndroidDeviceUser() {
  try {
    var ua = String((navigator && navigator.userAgent) || '');
    return /Android/i.test(ua) && !isIosDeviceUser();
  } catch (e) {}
  return false;
}

function getDirectApkUrlValidated() {
  var apkUrl = String((state.settings && state.settings.apkDownloadUrl) || '').trim();
  if (!apkUrl) return '';
  var lower = apkUrl.split('?')[0].toLowerCase();
  if (lower.slice(-4) === '.zip') return '';
  return apkUrl;
}

function updateApkInstallButtons() {
  var hideApk = isRunningAsNativeApk() || isRunningAsInstalledPwa() || isIosDeviceUser();
  var loginCard = document.getElementById('pwa-apk-install-card');
  var loginBtn = document.getElementById('pwa-install-apk-btn');
  var accBtn = document.getElementById('account-install-apk-btn');
  if (loginCard) loginCard.style.display = hideApk ? 'none' : 'flex';
  if (loginBtn) loginBtn.style.display = hideApk ? 'none' : '';
  if (accBtn) accBtn.style.display = 'none';
}

function startDirectApkDownloadUrl(apkUrl) {
  if (!apkUrl) return;
  showToast('Downloading Sakura-Dry-Cleaners.apk...');
  try {
    var a = document.createElement('a');
    a.href = apkUrl;
    a.download = 'Sakura-Dry-Cleaners.apk';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch (err) {}
  try {
    window.location.assign(apkUrl);
  } catch (err2) {
    window.location.href = apkUrl;
  }
}

function triggerDirectApkDownload() {
  if (isRunningAsInstalledPwa() || isIosDeviceUser()) return;
  var rawUrl = String((state.settings && state.settings.apkDownloadUrl) || '').trim();
  if (!rawUrl) {
    showToast('Set your direct .APK URL in Admin -> Shop Pin, Logo & Contact first.');
    return;
  }
  var apkUrl = getDirectApkUrlValidated();
  if (!apkUrl) {
    showToast('Please provide a direct .APK URL, not a .ZIP file.');
    return;
  }
  startDirectApkDownloadUrl(apkUrl);
}

(function handleAndroidReferralAutoApk() {
  try {
    var params = new URLSearchParams(window.location.search || '');
    var hasRef = !!(params.get('ref') && params.get('ref').trim());
    var wantApk = params.get('apk') === '1' || params.get('install_apk') === '1';
    if ((hasRef || wantApk) && isAndroidDeviceUser() && !isRunningAsInstalledPwa()) {
      var tryAuto = function () {
        var apkUrl = getDirectApkUrlValidated();
        if (apkUrl && !window.__sakuraAutoApkTriggered) {
          window.__sakuraAutoApkTriggered = true;
          setTimeout(function () { startDirectApkDownloadUrl(apkUrl); }, 650);
        }
      };
      tryAuto();
      setTimeout(tryAuto, 1600);
    }
  } catch (e) {}
})();

document.addEventListener('click', function (e) {
  if (e.target.closest('#pwa-install-apk-btn') || e.target.closest('#account-install-apk-btn')) {
    triggerDirectApkDownload();
  }
});

var shareRefWaBtnEl = document.getElementById('share-ref-wa-btn');
if (shareRefWaBtnEl) shareRefWaBtnEl.addEventListener('click', function () {
  var cust = getCurrentCustomer();
  if (!cust) return;
  var code = cust.referralCode || generateReferralCode(cust.phone);
  var url = getReferralShareUrl(code);
  var msg = 'Try Sakura Dry Cleaners in Panipat for Dry Cleaning, Steam Iron, Laundry, Charak, Upholstery & Footwear Care! Use my referral code *' + code + '* when signing up: ' + url;
  window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener');
});

var ARCHIVED_PROFILES_KEY = 'sakura_archived_profiles_v1';
