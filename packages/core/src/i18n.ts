export type SupportedLocale = 'en' | 'hi';

export interface I18nDictionary {
  appName: string;
  tableChip: string;
  menuTitle: string;
  unavailable: string;
  addToCart: string;
  viewCart: string;
  placeOrder: string;
  payAtCounterNote: string;
  orderNotePrivacyWarning: string;
  statusPlaced: string;
  statusAccepted: string;
  statusPreparing: string;
  statusReady: string;
  statusServed: string;
  statusRejected: string;
  statusCancelled: string;
  stillWaiting: string;
  callWaiter: string;
  delayedBanner: string;
  reconnecting: string;
  demoModeBanner: string;
}

export const DICTIONARIES: Record<SupportedLocale, I18nDictionary> = {
  en: {
    appName: 'TableTap',
    tableChip: 'Table {label}',
    menuTitle: 'Menu',
    unavailable: 'Unavailable',
    addToCart: 'Add',
    viewCart: 'View Cart',
    placeOrder: 'Place Order',
    payAtCounterNote: "You'll pay the cashier after your meal.",
    orderNotePrivacyWarning: 'Do not enter personal details.',
    statusPlaced: 'Order placed',
    statusAccepted: 'Accepted by kitchen',
    statusPreparing: 'Preparing your order',
    statusReady: 'Ready for pickup / on its way',
    statusServed: 'Served',
    statusRejected: 'Order rejected',
    statusCancelled: 'Cancelled',
    stillWaiting: 'Still waiting. Tap to call a waiter',
    callWaiter: 'Call waiter',
    delayedBanner: 'Running a few minutes late. New estimate {time}',
    reconnecting: 'Reconnecting…',
    demoModeBanner: 'Demo mode — sample cafe & simulated kitchen',
  },
  hi: {
    appName: 'टेबलटैप',
    tableChip: 'टेबल {label}',
    menuTitle: 'मेनू',
    unavailable: 'उपलब्ध नहीं',
    addToCart: 'जोड़ें',
    viewCart: 'कार्ट देखें',
    placeOrder: 'ऑर्डर करें',
    payAtCounterNote: 'भोजन के बाद कैशियर को भुगतान करें।',
    orderNotePrivacyWarning: 'कृपया व्यक्तिगत जानकारी न लिखें।',
    statusPlaced: 'ऑर्डर प्राप्त हुआ',
    statusAccepted: 'रसोई ने स्वीकार किया',
    statusPreparing: 'आपका ऑर्डर तैयार हो रहा है',
    statusReady: 'तैयार है — टेबल पर आ रहा है',
    statusServed: 'परोसा गया',
    statusRejected: 'ऑर्डर अस्वीकृत',
    statusCancelled: 'रद्द किया गया',
    stillWaiting: 'प्रतीक्षा जारी है। वेटर को बुलाने के लिए टैप करें',
    callWaiter: 'वेटर बुलाएँ',
    delayedBanner: 'थोड़ी देरी हो रही है। नया समय {time}',
    reconnecting: 'पुनः कनेक्ट हो रहा है…',
    demoModeBanner: 'डेमो मोड — सैंपल कैफ़े',
  },
};

export function t(
  locale: SupportedLocale,
  key: keyof I18nDictionary,
  vars?: Record<string, string>,
): string {
  let text = DICTIONARIES[locale][key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, v);
    }
  }
  return text;
}
