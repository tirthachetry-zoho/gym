import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Lang = 'en' | 'hi'

const STORAGE_KEY = 'kf.lang'

// Hindi translations are looked up by the English source string, so untranslated
// labels fall back to English automatically.
const HI: Record<string, string> = {
  // Login page
  'Gym owner & staff login': 'जिम मालिक और स्टाफ लॉगिन',
  'Made for Indian gyms': 'भारतीय जिम्स के लिए',
  'One khata for': 'पूरे जिम का',
  'your whole gym.': 'एक ही खाता।',
  'Fees, attendance, reminders, receipts and reports — in one simple app your front desk can run on any phone.':
    'फीस, अटेंडेंस, रिमाइंडर, रसीद और रिपोर्ट — एक आसान ऐप में, जिसे फ्रंट डेस्क किसी भी फोन पर चला सकता है।',
  'UPI QR + receipts': 'UPI QR + रसीद',
  'Amount filled in. Share on WhatsApp.': 'राशि अपने आप भर जाती है। WhatsApp पर भेजें।',
  'Auto reminders': 'ऑटो रिमाइंडर',
  'Due, expiring and absent members.': 'बकाया, समाप्त होने वाले और अनुपस्थित सदस्य।',
  'Works offline': 'ऑफ़लाइन भी चलता है',
  'View members and queue check-ins.': 'सदस्य देखें और चेक-इन कतार में रखें।',
  'Private by design': 'डेटा सुरक्षित',
  'Separate data for every gym.': 'हर जिम का अलग डेटा।',
  "Today's khata": 'आज का खाता',
  'fees collected': 'फीस जमा',
  'Check-ins': 'चेक-इन',
  Dues: 'बकाया',
  'Follow-ups': 'फॉलो-अप',
  'Welcome back': 'वापसी पर स्वागत है',
  'Sign in to run your gym, collect fees and grow.':
    'अपना जिम चलाने, फीस जमा करने और आगे बढ़ने के लिए साइन इन करें।',
  'Sign in': 'साइन इन',
  'Sign up': 'साइन अप',
  'Demo access': 'डेमो एक्सेस',
  Email: 'ईमेल',
  Password: 'पासवर्ड',
  'Full name': 'पूरा नाम',
  'New here? Create an account': 'नए हैं? खाता बनाएँ',
  'Already have an account? Sign in': 'पहले से खाता है? साइन इन करें',
  'Try each role instantly. Demo accounts are for testing only.':
    'हर रोल तुरंत आज़माएँ। डेमो खाते सिर्फ़ परखने के लिए हैं।',
  'Owner demo': 'मालिक डेमो',
  'Staff demo': 'स्टाफ डेमो',
  'Member demo': 'सदस्य डेमो',
  'Reports, settings, everything': 'रिपोर्ट, सेटिंग्स, सब कुछ',
  'Front desk · members, check-ins, fee collection': 'फ्रंट डेस्क · सदस्य, चेक-इन, फीस',
  'Member app · plan, payments, workouts, progress': 'सदस्य ऐप · प्लान, भुगतान, वर्कआउट, प्रगति',
  'Demo accounts work without the internet and never touch the live gym data.':
    'डेमो खाते बिना इंटरनेट भी चलते हैं और असली जिम डेटा को नहीं छूते।',
  'By continuing you agree to the': 'जारी रखने का मतलब है आप',
  'privacy notice': 'प्राइवेसी नोटिस',
  '. Kaustav Fitness stores contact and fitness data to run the gym and lets members request deletion of their personal data.':
    ' से सहमत हैं। Kaustav Fitness जिम चलाने के लिए संपर्क और फिटनेस डेटा रखता है और सदस्य अपना डेटा हटाने का अनुरोध कर सकते हैं।',
  // Navigation
  Dashboard: 'डैशबोर्ड',
  Members: 'सदस्य',
  Payments: 'भुगतान',
  Enquiries: 'पूछताछ',
  Plans: 'प्लान',
  Fitness: 'फिटनेस',
  Expenses: 'खर्च',
  Reports: 'रिपोर्ट',
  'Import / Export': 'इम्पोर्ट / एक्सपोर्ट',
  Settings: 'सेटिंग्स',
  More: 'और',
  Privacy: 'प्राइवेसी',
  'My home': 'मेरा होम',
  'My check-in': 'मेरा चेक-इन',
  Owner: 'मालिक',
  Staff: 'स्टाफ',
  Member: 'सदस्य',
  'Owner workspace': 'मालिक वर्कस्पेस',
  'Staff workspace': 'स्टाफ वर्कस्पेस',
  'Member workspace': 'सदस्य वर्कस्पेस',
  Namaste: 'नमस्ते',
  'Sign out': 'साइन आउट',
  Language: 'भाषा',
  English: 'English',
  'Offline ready': 'ऑफ़लाइन तैयार',
  'Members and queued check-ins stay on this device when the network drops.':
    'नेटवर्क जाने पर सदस्य और कतार में रखे चेक-इन इसी डिवाइस पर रहते हैं।',
  // Common actions
  Save: 'सेव करें',
  Cancel: 'रद्द करें',
  Delete: 'हटाएँ',
  Edit: 'बदलें',
  Close: 'बंद करें',
  Search: 'खोजें',
  Today: 'आज',
  Active: 'सक्रिय',
  Inactive: 'निष्क्रिय',
  'Add member': 'सदस्य जोड़ें',
  'Collect fee': 'फीस लें',
  'Add check-in': 'चेक-इन करें',
  'Add expense': 'खर्च जोड़ें',
  'New enquiry': 'नई पूछताछ',
}

interface LanguageContextValue {
  lang: Lang
  setLang: (lang: Lang) => void
  /** Translate an English phrase (falls back to the English text). */
  t: (text: string) => string
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

function initialLang(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'hi' || stored === 'en') return stored
  } catch {
    // ignore
  }
  return 'en'
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // ignore
    }
  }, [])

  const t = useCallback(
    (text: string) => {
      if (lang === 'hi') return HI[text] ?? text
      return text
    },
    [lang],
  )

  useEffect(() => {
    document.documentElement.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
  }, [lang])

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider')
  return ctx
}
