/**
 * Expressive Indian English + Indian Regional Languages (Hindi, Tamil, Kannada)
 * Tour Guide & Place-Matched Web Audio Soundscape Engine.
 * - Eliminates flat/American accent fallback whenever en-IN, Indian-accent, or Commonwealth voices exist
 * - Supports 1-tap switching between Indian English (en-IN), हिन्दी (hi-IN), தமிழ் (ta-IN), and ಕನ್ನಡ (kn-IN)
 * - Breaks narration into natural human tour-guide beats with varied rate, pitch, and pauses
 * - Ducks background temple/river/mountain soundscapes softly while speaking
 */

export const GUIDE_LANGUAGES = [
  { code: 'en-IN', label: '🇮🇳 Indian English', short: 'EN-IN' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)', short: 'हिन्दी' },
  { code: 'ta-IN', label: 'தமிழ் (Tamil)', short: 'தமிழ்' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ (Kannada)', short: 'ಕನ್ನಡ' },
];

const INDIAN_ENGLISH_HINTS = [
  'rishi',
  'veena',
  'neerja',
  'prabhat',
  'google india',
  'heera',
  'ravi',
  'lekha',
  'india',
  'en-in',
  'en_in',
];

let guideSpeechToken = 0;
let activeTimer = null;
let currentlySpeaking = false;
let currentStateCallback = null;
let voiceListenerRegistered = false;

// Web Audio state
let audioCtx = null;
let masterGain = null;
let activeProfile = '';
let activeLabel = '';
let activeBaseVolume = 0.55;
let isDucked = false;
let activeNodes = [];
let activeIntervals = [];

function registerVoiceListener() {
  if (voiceListenerRegistered || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  voiceListenerRegistered = true;
  try {
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      window.speechSynthesis.getVoices();
    });
  } catch {
    // ignore
  }
}

function cleanProse(text) {
  return String(text || '')
    .replace(/\*\*/g, '')
    .replace(/[`_#]/g, '')
    .replace(/—/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function polishIndianEnglishPhonics(text) {
  return cleanProse(text)
    .replace(/\bSri\b/g, 'Shree')
    .replace(/\bTirtha\b/g, 'Teertha')
    .replace(/\bPrasad\b/g, 'Prasaadam')
    .replace(/\bGhat\b/g, 'Ghaat')
    .replace(/\bGhats\b/g, 'Ghaats');
}

function splitLongClause(text, maxChars = 210) {
  const cleaned = cleanProse(text);
  if (cleaned.length <= maxChars) return [cleaned];
  const sentences = cleaned.split(/(?<=[.!?।])\s+/).filter(Boolean);
  const chunks = [];
  let buf = '';
  for (const s of sentences) {
    if (buf && (buf.length + s.length + 1) > maxChars) {
      chunks.push(buf.trim());
      buf = s;
    } else {
      buf = buf ? `${buf} ${s}` : s;
    }
  }
  if (buf) chunks.push(buf.trim());
  return chunks.length > 0 ? chunks : [cleaned];
}

function scoreVoiceForLang(v, targetLang = 'en-IN') {
  const lang = (v.lang || '').toLowerCase().replace('_', '-');
  const name = (v.name || '').toLowerCase();
  const targetPrefix = targetLang.toLowerCase().split('-')[0];

  if (targetLang === 'en-IN') {
    if (lang === 'en-in') {
      const highTier = ['neerja', 'prabhat', 'rishi', 'veena', 'google', 'heera', 'ravi'].some((k) => name.includes(k));
      return highTier ? 260 : 240;
    }
    if (INDIAN_ENGLISH_HINTS.some((h) => name.includes(h))) return 220;
    // Google/Microsoft Indian regional voices pronounce English text in an authentic Indian cadence when en-IN is missing
    const qualityHindi = lang.startsWith('hi') && ['google', 'microsoft', 'swara', 'madhur', 'lekha', 'kalpana'].some((k) => name.includes(k));
    if (qualityHindi) return 185;
    if (['en-gb', 'en-sg', 'en-au', 'en-nz'].some((c) => lang.startsWith(c))) return 155;
    if (lang.startsWith('hi') || lang.startsWith('ta') || lang.startsWith('kn')) return 120;
    if (lang.startsWith('en-us') || lang === 'en') return 40;
    return 10;
  }

  // Regional Indian language: hi-IN, ta-IN, kn-IN
  if (lang === targetLang.toLowerCase()) {
    return name.includes('google') || name.includes('microsoft') ? 280 : 255;
  }
  if (lang.startsWith(`${targetPrefix}-`) || lang === targetPrefix) return 240;
  if (lang === 'en-in') return 110;
  if (lang.startsWith('hi')) return 80;
  if (lang.startsWith('en-gb')) return 50;
  return 15;
}

/**
 * Enumerate browser SpeechSynthesis voices ranked specifically for the requested target language.
 */
export function getVoicesList(targetLang = 'en-IN') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  registerVoiceListener();
  const voices = window.speechSynthesis.getVoices() || [];
  return [...voices].sort((a, b) => scoreVoiceForLang(b, targetLang) - scoreVoiceForLang(a, targetLang));
}

export function pickVoiceForLanguage(targetLang = 'en-IN', preferredUri = '') {
  const voices = getVoicesList(targetLang);
  if (voices.length === 0) return null;
  if (preferredUri) {
    const exact = voices.find((v) => v.voiceURI === preferredUri || v.name === preferredUri);
    if (exact) return exact;
  }
  return voices[0];
}

// Legacy alias kept for compatibility
export function pickIndianEnglishVoice(preferredUri = '') {
  return pickVoiceForLanguage('en-IN', preferredUri);
}

/**
 * Return human-readable summary of whichever voice will be used for `targetLang`.
 */
export function getActiveVoiceSummary(targetLang = 'en-IN', preferredUri = '') {
  const v = pickVoiceForLanguage(targetLang, preferredUri);
  if (!v) {
    return {
      voiceName: 'System default voice',
      voiceLang: targetLang,
      hasNativeVoice: false,
    };
  }
  const vLang = (v.lang || '').toLowerCase().replace('_', '-');
  const prefix = targetLang.toLowerCase().split('-')[0];
  const hasNativeVoice =
    targetLang === 'en-IN'
      ? vLang === 'en-in' || INDIAN_ENGLISH_HINTS.some((h) => (v.name || '').toLowerCase().includes(h))
      : vLang.startsWith(prefix);

  return {
    voiceName: v.name || 'Browser voice',
    voiceLang: v.lang || targetLang,
    hasNativeVoice,
  };
}

function getPlaceRegionalSnippet(place, lang) {
  const blob = `${place.id || ''} ${place.name || ''} ${place.location || ''} ${place.deity || ''}`.toLowerCase();

  if (lang === 'hi-IN') {
    if (blob.includes('kedarnath')) {
      return {
        sanctum: 'यहाँ हिमालय की गोद में ३,५८३ मीटर की ऊँचाई पर द्वादश ज्योतिर्लिंग श्री केदारनाथ का पावन त्रिकोणाकार शिवलिंग विराजमान है।',
        legend: 'मान्यता है कि कुरुक्षेत्र के बाद पांडवों को दर्शन देते हुए महादेव बैल रूप में प्रकट हुए थे। इसी का कूबड़ केदारनाथ में और मुख नेपाल के डोलेश्वर महादेव में पूजित है।',
      };
    }
    if (blob.includes('badrinath')) {
      return {
        sanctum: 'अलकनंदा के तट पर श्री बदरीविशाल भगवान शालिग्राम शिला में ध्यानमग्न मुद्रा में विराजमान हैं। सामने तप्तकुंड और ब्रह्मकपाल तीर्थ स्थित हैं।',
        legend: 'आदि शंकराचार्य ने नारद कुंड से इस दिव्य प्रतिमा को पुनः स्थापित किया था। यह भारत के चारों धामों और १०८ दिव्य देशों में प्रमुख है।',
      };
    }
    if (blob.includes('muktinath')) {
      return {
        sanctum: 'नेपाल के ३,८०० मीटर ऊँचे मुस्तांग पर्वतों में श्री मुक्ति नारायण मंदिर के चारों ओर १०८ पावन मुक्तिधारा जल-स्रोतों और अनंत ज्वाला माई के दर्शन होते हैं।',
        legend: 'यह १०८ दिव्य देशों में एक सौ छठा स्थान है और शालिग्राम शिला की काली गंडकी घाटी के समीप स्थित है।',
      };
    }
    if (blob.includes('pashupatinath')) {
      return {
        sanctum: 'बागमती नदी के पावन तट पर स्वर्ण-मंडित पशुपतिनाथ मंदिर में पंचमुखी भगवान शिव का दिव्य ज्योतिर्लिंग विराजमान है।',
        legend: 'पुराणों के अनुसार महादेव यहाँ मृग रूप धारण कर मृगस्थली वन में विहार करने आए थे। संध्या समय यहाँ की आरती अत्यंत भावपूर्ण होती है।',
      };
    }
    if (blob.includes('jagannath') || blob.includes('puri')) {
      return {
        sanctum: 'पुरी के श्री मंदिर में भगवान जगन्नाथ, बड़े भैया बलभद्र और बहन सुभद्रा पवित्र नीम की लकड़ी यानी दारु ब्रह्म के रूप में विराजमान हैं।',
        legend: 'पूर्व धाम पुरी के शिखर पर ध्वजा सदा हवा की विपरीत दिशा में लहराती है और यहाँ का महाप्रसादम विश्वप्रसिद्ध है।',
      };
    }
    if (blob.includes('varanasi') || blob.includes('kashi') || blob.includes('boat ride')) {
      return {
        sanctum: 'काशी के चौरासी घाटों और श्री काशी विश्वनाथ धाम में उत्तरवाहिनी माँ गंगा की धारा प्रातःकाल स्वर्ण आभा से चमक उठती है।',
        legend: 'बाबा विश्वनाथ स्वयं यहाँ मोक्ष प्रदान करते हैं और संध्या दशाश्वमेध गंगा आरती की घंटियाँ समस्त वातावरण को भक्तिमय बना देती हैं।',
      };
    }
    if (blob.includes('haridwar') || blob.includes('rishikesh')) {
      return {
        sanctum: 'हर की पौड़ी और लक्ष्मण-राम झूला के मध्य पतितपावनी माँ गंगा पर्वतों से उतरकर शीतल धारा में बहती हैं।',
        legend: 'संध्या के समय हजारों दीपों की गंगा आरती में सारा तट हर हर गंगे के जयघोष से गूँज उठता है।',
      };
    }
    if (blob.includes('tirumala')) {
      return {
        sanctum: 'सात पहाड़ियों पर विराजमान कलियुग के प्रत्यक्ष देव भगवान श्री वेंकटेश्वर स्वामी आनंद निलयम स्वर्ण विमान के भीतर दर्शन देते हैं।',
        legend: 'भक्तों के कष्ट हरने वाले बालाजी तिरुमाला १०८ दिव्य देशों में सर्वोपरि माने जाते हैं।',
      };
    }
    if (blob.includes('ayodhya')) {
      return {
        sanctum: 'सरयू नदी के तट पर भव्य नागर शैली के श्री राम जन्मभूमि मंदिर में काले कृष्णशिला से निर्मित पाँच वर्षीय बालक रामलला विराजमान हैं।',
        legend: 'हर रामनवमी के मध्याह्न में सूर्य किरणों द्वारा प्रभु के मस्तक पर दिव्य सूर्य तिलक होता है।',
      };
    }
    if (blob.includes('somnath')) {
      return {
        sanctum: 'अरब सागर की उठती लहरों के ठीक सामने द्वादश ज्योतिर्लिंगों में प्रथम श्री सोमनाथ महादेव का विशाल पाषाण मंदिर स्थित है।',
        legend: 'चंद्र देव के शाप निवारण हेतु यहाँ भगवान शिव सोमनाथ रूप में प्रकट हुए थे। बाण स्तंभ से दक्षिण ध्रुव तक सीधा समुद्र है।',
      };
    }
    if (blob.includes('statue of unity')) {
      return {
        sanctum: 'नर्मदा नदी के साधु बेट द्वीप पर १८२ मीटर ऊँची लौहपुरुष सरदार वल्लभभाई पटेल की यह विश्व की सबसे ऊँची प्रतिमा स्थित है।',
        legend: 'यह भव्य स्मारक ५६२ रियासतों को एक सूत्र में पिरोने वाले सरदार पटेल और देश के गाँवों की मिट्टी की एकता का प्रतीक है।',
      };
    }
    if (blob.includes('doli') || blob.includes('pony')) {
      return {
        sanctum: 'गौरीकुंड से केदारनाथ या कटरा से भवन की खड़ी पहाड़ी चढ़ाई पर डंडी-कंडी, पालकी और पहाड़ी खच्चर वरिष्ठ यात्रियों को आराम से दर्शन कराते हैं।',
        legend: 'बादलों से ढकी वादियों में जय भोलेनाथ और जय माता दी के स्वरों के बीच यह पर्वतीय यात्रा आजीवन स्मृति बन जाती है।',
      };
    }
    if (blob.includes('srirangam') || blob.includes('padmanabha') || blob.includes('guruvayur')) {
      return {
        sanctum: 'इस पावन दक्षिण भारतीय दिव्य देश में भगवान श्री महाविष्णु शांत व दिव्य स्वरूप में भक्तों को आशीर्वाद देते हैं।',
        legend: 'आलवार संतों के दिव्य प्रबंधम पाशुरों और दीपों की पंक्तियों से यह प्राचीन मंदिर सदा जीवंत रहता है।',
      };
    }
    return {
      sanctum: `इस पावन स्थान पर ${cleanProse(place.deity || 'ईश्वर')} का अत्यंत शांत, सुंदर और भक्तिमय दर्शन प्राप्त होता है।`,
      legend: cleanProse(place.tourGuide?.popularLegends || place.story || 'सदियों पुरानी आस्था और संत परंपरा यहाँ आज भी जीवंत है।'),
    };
  }

  if (lang === 'ta-IN') {
    if (blob.includes('srirangam')) {
      return {
        sanctum: 'காவிரி ஆற்றின் நடுவே எழுந்தருளியுள்ள பூலோக வைகுண்டம் ஸ்ரீரங்கத்தில், ஸ்ரீ ரங்கநாதப் பெருமாள் தெற்கு நோக்கி ஆதிசேஷன் மீது பள்ளி கொண்டருளுகிறார்.',
        legend: '108 திவ்ய தேசங்களில் முதன்மையான கோயில் இது. விபீஷணனுக்கு அருள் செய்ய பெருமாள் இங்கேயே தங்கியதாகத் தல புராணம் கூறுகிறது.',
      };
    }
    if (blob.includes('rameswaram')) {
      return {
        sanctum: 'உலகப் புகழ்பெற்ற ஆயிரம் தூண் மண்டபங்களுடன் கூடிய ராமநாதசுவாமி ஜோதிர்லிங்கத் திருக்கோயில் தென்னிந்திய நான்கு தாமங்களில் ஒன்றாகும்.',
        legend: 'இலங்கைப் போருக்குப் பிறகு ஸ்ரீ ராமர் இங்கு சிவலிங்கம் பிரதிஷ்டை செய்து வழிபட்டார்.',
      };
    }
    if (blob.includes('madurai')) {
      return {
        sanctum: 'வைகை நதிக்கரையில் அன்னை மீனாட்சி அம்மனும் சுந்தரேசுவரரும் கோபுரங்கள் சூழக் கோவில் கொண்டருளுகின்றனர்.',
        legend: 'தடாதகைப் பிராட்டியாக அவதரித்த மீனாட்சியின் திருக்கல்யாணமும் ஆயிரங்கால் மண்டபச் சிற்பங்களும் உலகப் புகழ் பெற்றவை.',
      };
    }
    if (blob.includes('chidambaram')) {
      return {
        sanctum: 'ஒரே சந்நிதியில் ஆனந்த தாண்டவம் ஆடும் நடராஜப் பெருமானையும், திவ்ய தேசம் ஸ்ரீ கோவிந்தராஜப் பெருமாளையும் தரிசிக்கும் அற்புதத் தலம் சிதம்பரம்.',
        legend: 'சிதம்பர ரகசியம் எனப்படும் ஆகாசத் தலமும், 108 பரதநாட்டியக் கரணங்கள் செதுக்கப்பட்ட கோபுரங்களும் இதன் பெருமையாகும்.',
      };
    }
    if (blob.includes('tirumala')) {
      return {
        sanctum: 'ஏழுமலை மீது ஆனந்த நிலையத் தங்க விமானத்தின் கீழ் கலியுக வரதன் ஸ்ரீ வேங்கடேசப் பெருமாள் நின்ற கோலத்தில் அருள்பாலிக்கிறார்.',
        legend: 'நம்மாழ்வார், ஆண்டாள் மற்றும் பல ஆழ்வார்கள் பாடிய 99-வது திவ்ய தேசம் திருவேங்கடம் ஆகும்.',
      };
    }
    if (blob.includes('padmanabha') || blob.includes('guruvayur')) {
      return {
        sanctum: 'திருவனந்தபுரம் ஸ்ரீ அனந்தபத்மநாப சுவாமியை மூன்று வாயில்கள் வழியாகவும், குருவாயூரப்பனை அஞ்சனக் கல்லிலும் தரிசிக்கும் பாக்கியம் கிடைக்கிறது.',
        legend: 'நம்மாழ்வார் மங்களாசாசனம் செய்த மலைநாட்டு திவ்ய தேசங்கள் கேரளப் பயணத்தின் மகுடமாகும்.',
      };
    }
    if (blob.includes('kedarnath') || blob.includes('badrinath')) {
      return {
        sanctum: 'இமயமலையின் பனிச்சிகரங்களுக்கு இடையே கேதார்நாத் ஜோதிர்லிங்கமும், அலக்நந்தா நதிக்கரையில் பத்ரிநாத் திவ்ய தேசமும் அமைந்துள்ளன.',
        legend: 'ஆதி சங்கராச்சாரியார் புதுப்பித்த இத்திருத்தலங்கள் பாரதத்தின் புனித ஆன்மீக அடையாளங்களாகும்.',
      };
    }
    if (blob.includes('statue of unity')) {
      return {
        sanctum: 'நர்மதை ஆற்றங்கரையில் 182 மீட்டர் உயரத்தில் சர்தார் வல்லபாய் பட்டேலின் பிரம்மாண்ட ஒற்றுமைச் சிலை உயர்ந்து நிற்கிறது.',
        legend: 'இந்தியாவின் 562 சமஸ்தானங்களை ஒன்றிணைத்த இரும்பு மனிதரின் நினைவாக இச்சிலை எழுப்பப்பட்டுள்ளது.',
      };
    }
    if (blob.includes('doli') || blob.includes('pony')) {
      return {
        sanctum: 'மலைப்பாதைகளில் டோலி பல்லக்கு மற்றும் குதிரை சவாரி மூலம் முதியோர்களும் எளிதாக இமயமலை தரிசனம் பெற முடிகிறது.',
        legend: 'இயற்கை அருவிகளும் பக்தி கோஷங்களும் இப்பயணத்தை மறக்க முடியாத அனுபவமாக்குகின்றன.',
      };
    }
    return {
      sanctum: `இந்தப் புண்ணியத் தலத்தில் ${cleanProse(place.deity || 'இறைவன்')} அருள்பாலிக்கும் கருவறையையும் கோபுரங்களையும் அமைதியாகத் தரிசிக்கலாம்.`,
      legend: 'பல்லாண்டுகால ஆழ்வார், நாயன்மார் மரபுகளும் கோவில் வரலாறும் இத்தலத்திற்குப் பெருமை சேர்க்கின்றன.',
    };
  }

  if (lang === 'kn-IN') {
    if (blob.includes('srirangapatna') || blob.includes('shivanasamudra')) {
      return {
        sanctum: 'ಕಾವೇರಿ ನದಿಯ ದ್ವೀಪಗಳಲ್ಲಿ ಆದಿರಂಗ ಶ್ರೀರಂಗಪಟ್ಟಣ ಮತ್ತು ಮಧ್ಯರಂಗ ಶಿವನಸಮುದ್ರ ಶ್ರೀ ರಂಗನಾಥ ಸ್ವಾಮಿಯ ದಿವ್ಯ ದರ್ಶನ ಲಭಿಸುತ್ತದೆ.',
        legend: 'ಧನುರ್ಮಾಸದಲ್ಲಿ ಪಂಚರಂಗ ಕ್ಷೇತ್ರಗಳ ದರ್ಶನ ಮಾಡುವುದು ಕರ್ನಾಟಕ ಮತ್ತು ತಮಿಳುನಾಡಿನ ಪರಮ ಪವಿತ್ರ ಪರಂಪರೆಯಾಗಿದೆ.',
      };
    }
    if (blob.includes('udupi') || blob.includes('kollur') || blob.includes('hampi')) {
      return {
        sanctum: 'ಕರುನಾಡಿನ ಪವಿತ್ರ ಕ್ಷೇತ್ರಗಳಾದ ಉಡುಪಿ ಕನಕನ ಕಿಂಡಿ ಕೃಷ್ಣ, ಕೊಲ್ಲೂರು ಮೂಕಾಂಬಿಕೆ ಮತ್ತು ಹಂಪಿಯ ಕಲ್ಲಿನ ರಥ ಅತ್ಯದ್ಭುತ ದರ್ಶನ ನೀಡುತ್ತವೆ.',
        legend: 'ಶ್ರೀ ಮಧ್ವಾಚಾರ್ಯರು, ಕನಕದಾಸರು, ಆದಿ ಶಂಕರಾಚಾರ್ಯರು ಮತ್ತು ವಿಜಯನಗರ ಅರಸರ ಭಕ್ತಿ ಇಲ್ಲಿ ಸದಾ ಜೀವಂತವಾಗಿದೆ.',
      };
    }
    if (blob.includes('kedarnath') || blob.includes('badrinath') || blob.includes('muktinath')) {
      return {
        sanctum: 'ಹಿಮಾಲಯದ ಎತ್ತರದ ಪರ್ವತಗಳಲ್ಲಿ ಶ್ರೀ ಕೇದಾರನಾಥ, ಶ್ರೀ ಬದರಿನಾಥ ಮತ್ತು ನೇಪಾಳದ ಮುಕ್ತಿನಾಥ ಕ್ಷೇತ್ರಗಳ ದಿವ್ಯ ದರ್ಶನ ಪಡೆಯಬಹುದು.',
        legend: 'ಪ್ರಕೃತಿಯ ಸೌಂದರ್ಯ ಮತ್ತು ಸಾವಿರಾರು ವರ್ಷಗಳ ಪುರಾಣ ಕಥೆಗಳು ಈ ಹಿಮಾಲಯ ಯಾತ್ರೆಯನ್ನು ಮರೆಯಲಾಗದ ಅನುಭವವಾಗಿಸುತ್ತವೆ.',
      };
    }
    if (blob.includes('tirumala')) {
      return {
        sanctum: 'ಏಳು ಬೆಟ್ಟಗಳ ಒಡೆಯ ತಿರುಮಲ ಶ್ರೀ ವೆಂಕಟೇಶ್ವರ ಸ್ವಾಮಿಯು ಆನಂದ ನಿಲಯ ಚಿನ್ನದ ಗೋಪುರದೊಳಗೆ ಭಕ್ತರಿಗೆ ದರ್ಶನ ನೀಡುತ್ತಾರೆ.',
        legend: 'ಪುರಂದರದಾಸರು ಮತ್ತು ಅನ್ನಮಾಚಾರ್ಯರ ಕೀರ್ತನೆಗಳಿಂದ ಈ ದಿವ್ಯ ದೇಶವು ಸದಾ ಮೊಳಗುತ್ತಿರುತ್ತದೆ.',
      };
    }
    if (blob.includes('statue of unity')) {
      return {
        sanctum: 'ನರ್ಮದಾ ನದಿಯ ತೀರದಲ್ಲಿ ೧೮೨ ಮೀಟರ್ ಎತ್ತರದ ಸರ್ದಾರ್ ವಲ್ಲಭಭಾಯಿ ಪಟೇಲರ ಏಕತಾ ಪ್ರತಿಮೆ ವಿಶ್ವದಲ್ಲೇ ಅತ್ಯಂತ ಎತ್ತರವಾಗಿದೆ.',
        legend: 'ಭಾರತದ ಐಕ್ಯತೆಗೆ ಶ್ರಮಿಸಿದ ಉಕ್ಕಿನ ಮನುಷ್ಯನ ಸ್ಮಾರಕವಾಗಿ ಈ ಭವ್ಯ ಪ್ರತಿಮೆಯನ್ನು ನಿರ್ಮಿಸಲಾಗಿದೆ.',
      };
    }
    if (blob.includes('doli') || blob.includes('pony')) {
      return {
        sanctum: 'ಕೇದಾರನಾಥ ಮತ್ತು ವೈಷ್ಣೋದೇವಿ ಬೆಟ್ಟಗಳಲ್ಲಿ ಡೋಲಿ ಪಲ್ಲಕ್ಕಿ ಹಾಗೂ ಕುದುರೆ ಸವಾರಿಯ ಮೂಲಕ ಹಿರಿಯ ಭಕ್ತರು ಆರಾಮವಾಗಿ ದರ್ಶನ ಮಾಡುತ್ತಾರೆ.',
        legend: 'ಬೆಟ್ಟದ ಜಲಪಾತಗಳು ಮತ್ತು ಭಜನೆಗಳ ನಡುವೆ ಈ ಪಯಣವು ಹೃದಯಸ್ಪರ್ಶಿಯಾಗಿರುತ್ತದೆ.',
      };
    }
    return {
      sanctum: `ಈ ಪುಣ್ಯ ಕ್ಷೇತ್ರದಲ್ಲಿ ${cleanProse(place.deity || 'ಭಗವಂತನ')} ಶಾಂತ ಮತ್ತು ಸುಂದರ ದರ್ಶನವನ್ನು ಪಡೆಯಬಹುದು.`,
      legend: 'ಪುರಾಣಗಳು, ಭಕ್ತಿ ಕೀರ್ತನೆಗಳು ಮತ್ತು ಶತಮಾನಗಳ ಇತಿಹಾಸ ಈ ಕ್ಷೇತ್ರವನ್ನು ಅತ್ಯಂತ ಪವಿತ್ರವಾಗಿಸಿವೆ.',
    };
  }

  return null;
}

/**
 * Compose conversational, modulated tour-guide beats in the selected language (`en-IN`, `hi-IN`, `ta-IN`, `kn-IN`).
 * Pure & deterministic so it runs cleanly in both browser and Node.js unit tests.
 */
export function composeTourGuideBeats(place, lang = 'en-IN') {
  if (!place) return [];
  const cleanName = cleanProse(String(place.name || 'Sacred Shrine').split('(')[0]);
  const loc = cleanProse(place.location || 'India');
  const isUnvisited = place.visited === false;
  const isHighlight = Boolean(place.isJourneyHighlight || place.tags?.includes('cultural-event'));
  const tg = place.tourGuide || {};

  if (lang === 'hi-IN' || lang === 'ta-IN' || lang === 'kn-IN') {
    const snippet = getPlaceRegionalSnippet(place, lang);
    const greetings = {
      'hi-IN': isUnvisited
        ? `नमस्ते! ${loc} में स्थित ${cleanName} की वर्चुअल तीर्थयात्रा में आपका हार्दिक स्वागत है।`
        : `नमस्ते! आइए ${loc} में स्थित पावन ${cleanName} की सुखद यात्रा स्मृतियों को फिर से ताज़ा करें।`,
      'ta-IN': isUnvisited
        ? `வணக்கம்! ${loc} பகுதியில் உள்ள ${cleanName} திருத்தலத்தின் மெய்நிகர் தரிசனத்திற்கு அன்புடன் வரவேற்கிறோம்.`
        : `வணக்கம்! ${loc} பகுதியில் நீங்கள் தரிசித்த ${cleanName} பயண நினைவுகளை மகிழ்வுடன் மீண்டும் நினைவுகூர்வோம்.`,
      'kn-IN': isUnvisited
        ? `ನಮಸ್ಕಾರ! ${loc} ನಲ್ಲಿರುವ ${cleanName} ಕ್ಷೇತ್ರದ ವರ್ಚುವಲ್ ದರ್ಶನಕ್ಕೆ ಆತ್ಮೀಯ ಸ್ವಾಗತ.`
        : `ನಮಸ್ಕಾರ! ${loc} ನಲ್ಲಿ ನೀವು ಭೇಟಿ ನೀಡಿದ ${cleanName} ಯಾತ್ರೆಯ ಮಧುರ ನೆನಪುಗಳನ್ನು ಮತ್ತೆ ಸವಿಯೋಣ.`,
    };
    const closings = {
      'hi-IN': 'अब शांति से इन चित्रों, मंदिर घंटियों और दिव्य वातावरण का आनंद लें।',
      'ta-IN': 'இப்போது அமைதியாக இந்தத் திருவுருவக் காட்சிகளையும் ஆலய நாதத்தையும் ரசித்து மகிழுங்கள்.',
      'kn-IN': 'ಈಗ ಶಾಂತವಾಗಿ ಈ ಸುಂದರ ಚಿತ್ರಗಳನ್ನು ಮತ್ತು ದೇವಾಲಯದ ನಾದವನ್ನು ಆನಂದಿಸಿ.',
    };

    return [
      { text: greetings[lang], rate: 0.96, pitch: 1.06, pauseMs: 420 },
      { text: snippet.sanctum, rate: 0.91, pitch: 0.99, pauseMs: 480 },
      { text: snippet.legend, rate: 0.95, pitch: 1.04, pauseMs: 460 },
      { text: closings[lang], rate: 0.90, pitch: 1.00, pauseMs: 340 },
    ];
  }

  // Indian English (en-IN) — warm Indian cadence, natural conversational pauses & modulation
  const beats = [];
  let introText;
  if (isUnvisited && isHighlight) {
    introText = `Namaskaram! Welcome aboard this uplifting virtual journey through ${cleanName}, in ${loc}.`;
  } else if (isUnvisited) {
    introText = `Namaskaram! Welcome to your peaceful virtual darshan of ${cleanName}, in ${loc}.`;
  } else if (place.travelDateLabel && !place.travelDateLabel.includes('TBD')) {
    introText = `Namaskaram! Let us revisit ${cleanName} in ${loc}, from your memorable ${cleanProse(place.travelDateLabel)} teertha yatra.`;
  } else {
    introText = `Namaskaram! Let us step warmly back into your memories of ${cleanName}, in ${loc}.`;
  }

  beats.push({
    text: polishIndianEnglishPhonics(introText),
    rate: 0.97,
    pitch: 1.07,
    pauseMs: 420,
  });

  if (place.story) {
    for (const chunk of splitLongClause(polishIndianEnglishPhonics(place.story), 210).slice(0, 2)) {
      beats.push({
        text: chunk,
        rate: 0.93,
        pitch: 1.01,
        pauseMs: 430,
      });
    }
  }

  if (tg.idolAndSanctum) {
    const lead = isHighlight ? 'Look closely at this vivid scene.' : 'Now, look softly inside the sanctum.';
    const parts = splitLongClause(polishIndianEnglishPhonics(`${lead} ${tg.idolAndSanctum}`), 220).slice(0, 2);
    parts.forEach((chunk, idx) => {
      beats.push({
        text: chunk,
        rate: 0.88,
        pitch: 0.97,
        pauseMs: idx === parts.length - 1 ? 500 : 320,
      });
    });
  }

  if (tg.popularLegends) {
    const parts = splitLongClause(polishIndianEnglishPhonics(`And listen to this cherished sthala purana! ${tg.popularLegends}`), 220).slice(0, 2);
    parts.forEach((chunk, idx) => {
      beats.push({
        text: chunk,
        rate: 1.00,
        pitch: 1.08,
        pauseMs: idx === parts.length - 1 ? 460 : 320,
      });
    });
  }

  if (place?.prasad?.title || place?.annualFestivals) {
    const prasadLine = place.prasad?.title
      ? `When visiting, devotees treasure the sacred prasad: ${place.prasad.title}.`
      : '';
    const festLine = place.annualFestivals
      ? `The temple shines especially bright during ${place.annualFestivals}.`
      : '';
    const combinedPrasad = polishIndianEnglishPhonics(`${prasadLine} ${festLine}`.trim());
    const parts = splitLongClause(combinedPrasad, 220).slice(0, 2);
    parts.forEach((chunk, idx) => {
      beats.push({
        text: chunk,
        rate: 0.96,
        pitch: 1.05,
        pauseMs: idx === parts.length - 1 ? 420 : 280,
      });
    });
  }

  if (tg.historicalDetails || place?.history?.builtBy || tg.mythologyRefs || place?.mythology?.epicSource) {
    const histPart =
      place?.history?.ageApprox && place?.history?.builtBy
        ? `${place.history.ageApprox}, shaped by ${place.history.builtBy}.`
        : tg.historicalDetails || '';
    const mythPart = place?.mythology?.epicSource
      ? `Its legend connects to ${place.mythology.epicSource}.`
      : tg.mythologyRefs || '';
    const combinedHist = polishIndianEnglishPhonics(`${histPart} ${mythPart}`.trim());
    const [firstHist] = splitLongClause(combinedHist, 225);
    if (firstHist) {
      beats.push({
        text: `${firstHist} Take a peaceful moment to swipe through all ten temple views and listen to the sacred raga score.`,
        rate: 0.92,
        pitch: 1.00,
        pauseMs: 360,
      });
    }
  }

  return beats;
}

export function getLocalizedGuidePreview(place, lang = 'en-IN') {
  return composeTourGuideBeats(place, lang).map((b) => b.text).join(' ');
}

function applyAmbienceGain(targetVolume, rampSec = 0.35) {
  if (!audioCtx || !masterGain) return;
  try {
    const now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, targetVolume), now + rampSec);
  } catch {
    // ignore Web Audio state races
  }
}

export function stopGuideSpeech() {
  guideSpeechToken += 1;
  if (activeTimer) {
    clearTimeout(activeTimer);
    activeTimer = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  currentlySpeaking = false;
  if (isDucked) {
    isDucked = false;
    applyAmbienceGain(activeBaseVolume, 0.4);
  }
  if (currentStateCallback) {
    const cb = currentStateCallback;
    currentStateCallback = null;
    cb(false);
  }
}

export function isGuideSpeaking() {
  return currentlySpeaking;
}

/**
 * Speak expressive beat-by-beat Indian tour guide narration in en-IN, hi-IN, ta-IN, or kn-IN.
 */
export function speakExpressiveGuide(place, opts = {}) {
  const { lang = 'en-IN', preferredVoiceUri = '', onStateChange = null } = opts;
  stopGuideSpeech();

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onStateChange?.(false, 'Spoken guide is not supported in this browser.');
    return;
  }

  const beats = composeTourGuideBeats(place, lang);
  if (beats.length === 0) {
    onStateChange?.(false);
    return;
  }

  const token = ++guideSpeechToken;
  const voice = pickVoiceForLanguage(lang, preferredVoiceUri);
  currentlySpeaking = true;
  currentStateCallback = onStateChange;

  if (audioCtx && masterGain) {
    isDucked = true;
    applyAmbienceGain(activeBaseVolume * 0.22, 0.3);
  }

  onStateChange?.(true);

  const speakBeat = (index) => {
    if (token !== guideSpeechToken) return;
    if (index >= beats.length) {
      currentlySpeaking = false;
      currentStateCallback = null;
      if (isDucked) {
        isDucked = false;
        applyAmbienceGain(activeBaseVolume, 0.5);
      }
      onStateChange?.(false);
      return;
    }

    const beat = beats[index];
    const utterance = new SpeechSynthesisUtterance(beat.text);
    utterance.lang = voice?.lang || lang;
    if (voice) utterance.voice = voice;
    utterance.rate = beat.rate;
    utterance.pitch = beat.pitch;
    utterance.volume = 0.96;

    const advance = () => {
      if (token !== guideSpeechToken) return;
      activeTimer = setTimeout(() => speakBeat(index + 1), beat.pauseMs || 380);
    };

    utterance.onend = advance;
    utterance.onerror = () => {
      if (token !== guideSpeechToken) return;
      currentlySpeaking = false;
      currentStateCallback = null;
      if (isDucked) {
        isDucked = false;
        applyAmbienceGain(activeBaseVolume, 0.4);
      }
      onStateChange?.(false);
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      utterance.onerror();
    }
  };

  speakBeat(0);
}

/* ---------------- Web Audio Place-Matched Ambient Soundscapes ---------------- */

function ensureAudioContext(initialVolume = 0.55) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  if (!masterGain) {
    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    if (typeof audioCtx.createDynamicsCompressor === 'function') {
      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, audioCtx.currentTime);
      compressor.knee.setValueAtTime(18, audioCtx.currentTime);
      compressor.ratio.setValueAtTime(4, audioCtx.currentTime);
      compressor.attack.setValueAtTime(0.01, audioCtx.currentTime);
      compressor.release.setValueAtTime(0.25, audioCtx.currentTime);
      masterGain.connect(compressor);
      compressor.connect(audioCtx.destination);
    } else {
      masterGain.connect(audioCtx.destination);
    }
  }
  activeBaseVolume = Math.max(0.05, Math.min(0.85, initialVolume));
  return audioCtx;
}

function clearAmbienceNodes() {
  for (const id of activeIntervals) clearInterval(id);
  activeIntervals = [];
  for (const n of activeNodes) {
    try {
      if (typeof n.stop === 'function') n.stop();
    } catch {
      // ignore
    }
    try {
      if (typeof n.disconnect === 'function') n.disconnect();
    } catch {
      // ignore
    }
  }
  activeNodes = [];
}

function createNoiseBuffer(ctx, seconds = 4) {
  const len = ctx.sampleRate * seconds;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 2.2;
  }
  return buf;
}

function scheduleBell(ctx, dest, freq = 528, gainPeak = 0.08, decay = 2.6) {
  const now = ctx.currentTime;
  [1, 2.02, 3.04].forEach((mult, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = idx === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq * mult, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainPeak / (idx * 2 + 1), now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + decay + 0.08);
  });
}

function scheduleFluteNote(ctx, dest, freq) {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.045, now + 0.45);
  g.gain.linearRampToValueAtTime(0.03, now + 1.4);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);
  osc.connect(g);
  g.connect(dest);
  osc.start(now);
  osc.stop(now + 2.4);
}

function buildDrone(ctx, dest, freqs, gainLevel = 0.045, wave = 'sine') {
  freqs.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    g.gain.setValueAtTime(gainLevel / (i * 0.45 + 1), ctx.currentTime);
    osc.connect(g);
    g.connect(dest);
    osc.start();
    activeNodes.push(osc, g);
  });
}

const RAGA_SCORES = {
  'himalaya-wind': {
    ragaSummary: 'Raga Bhupali · Himalayan Bansuri, Santoor & Tanpura',
    root: 146.83, // D3
    fifth: 220.0, // A3
    scale: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 493.88, 440.0, 369.99, 329.63],
    breezeType: 'lowpass',
    breezeFreq: 380,
    breezeGain: 0.06,
    leadInstrument: 'bansuri',
  },
  'river-ghat': {
    ragaSummary: 'Raga Yaman Kalyan · Shehnai-Flute, Veena & Gentle Ganga Flow',
    root: 130.81, // C3
    fifth: 196.0, // G3
    scale: [261.63, 293.66, 329.63, 369.99, 392.0, 440.0, 493.88, 523.25, 493.88, 392.0],
    breezeType: 'bandpass',
    breezeFreq: 540,
    breezeGain: 0.065,
    leadInstrument: 'veena',
  },
  'ocean-temple': {
    ragaSummary: 'Raga Hamsadhwani · Coastal Veena, Waves & Soft Mridangam',
    root: 130.81,
    fifth: 196.0,
    scale: [261.63, 293.66, 329.63, 392.0, 493.88, 523.25, 493.88, 392.0, 329.63, 293.66],
    breezeType: 'lowpass',
    breezeFreq: 460,
    breezeGain: 0.055,
    leadInstrument: 'veena',
  },
  'devi-flute': {
    ragaSummary: 'Raga Bhairavi · Expressive Bansuri, Harmonium & Tanpura',
    root: 146.83,
    fifth: 220.0,
    scale: [293.66, 311.13, 349.23, 392.0, 440.0, 466.16, 523.25, 587.33, 466.16, 392.0],
    breezeType: null,
    leadInstrument: 'bansuri',
  },
  'kirtan-sarovar': {
    ragaSummary: 'Raga Bilawal · Gurbani Harmonium, Rabab-Santoor & Sarovar Calm',
    root: 130.81,
    fifth: 196.0,
    scale: [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25, 440.0, 392.0],
    breezeType: null,
    leadInstrument: 'harmonium',
  },
  'shiva-sanctum': {
    ragaSummary: 'Raga Malkauns · Deep Sanctum Tanpura, Damaru-Pulse & Bansuri',
    root: 110.0, // A2
    fifth: 164.81,
    scale: [220.0, 261.63, 293.66, 349.23, 392.0, 440.0, 392.0, 349.23, 293.66, 261.63],
    breezeType: null,
    leadInstrument: 'bansuri',
  },
  'temple-south': {
    ragaSummary: 'Raga Mohanam (Carnatic) · Saraswati Veena, Tanpura & Nadaswaram Warmth',
    root: 130.81,
    fifth: 196.0,
    scale: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 329.63, 293.66],
    breezeType: null,
    leadInstrument: 'veena',
  },
};

function scheduleTanpuraPluck(ctx, dest, freq, peak = 0.05) {
  const now = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1150, now);
  filter.frequency.exponentialRampToValueAtTime(340, now + 2.5);
  filter.connect(dest);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const g = ctx.createGain();
  osc1.type = 'sawtooth';
  osc2.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, now);
  osc2.frequency.setValueAtTime(freq * 1.003, now);

  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(peak, now + 0.08);
  g.gain.exponentialRampToValueAtTime(peak * 0.35, now + 1.1);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 2.7);

  osc1.connect(g);
  osc2.connect(g);
  g.connect(filter);
  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + 2.8);
  osc2.stop(now + 2.8);
}

function scheduleBansuriNote(ctx, dest, freq, duration = 2.6, peak = 0.068) {
  const now = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1600, now);
  filter.connect(dest);

  const osc = ctx.createOscillator();
  const vib = ctx.createOscillator();
  const vibGain = ctx.createGain();
  const g = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq * 0.985, now);
  osc.frequency.exponentialRampToValueAtTime(freq, now + 0.22);

  vib.type = 'sine';
  vib.frequency.setValueAtTime(4.8, now);
  vibGain.gain.setValueAtTime(freq * 0.006, now);
  vib.connect(vibGain);
  vibGain.connect(osc.frequency);

  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(peak, now + 0.42);
  g.gain.linearRampToValueAtTime(peak * 0.72, now + duration * 0.65);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(g);
  g.connect(filter);
  osc.start(now);
  vib.start(now);
  osc.stop(now + duration + 0.1);
  vib.stop(now + duration + 0.1);
}

function scheduleSantoorOrVeenaPluck(ctx, dest, freq, decay = 2.4, peak = 0.062) {
  const now = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2200, now);
  filter.frequency.exponentialRampToValueAtTime(520, now + decay);
  filter.connect(dest);

  [1, 2].forEach((mult, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = idx === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq * mult, now);
    // Subtle gamaka bend at onset on fundamental
    if (idx === 0) {
      osc.frequency.setValueAtTime(freq * 0.96, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.14);
    }
    const level = peak / (idx * 2 + 1);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(level, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
    osc.connect(g);
    g.connect(filter);
    osc.start(now);
    osc.stop(now + decay + 0.08);
  });
}

function scheduleHarmoniumChord(ctx, dest, freqs, duration = 4.2, peak = 0.04) {
  const now = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(980, now);
  filter.connect(dest);

  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, now);
    const level = peak / (idx * 0.5 + 1);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(level, now + 0.75);
    g.gain.linearRampToValueAtTime(level * 0.75, now + duration * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(filter);
    osc.start(now);
    osc.stop(now + duration + 0.1);
  });
}

function scheduleSoftTablaPulse(ctx, dest, rootFreq = 65.41, peak = 0.055) {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(rootFreq * 1.45, now);
  osc.frequency.exponentialRampToValueAtTime(rootFreq, now + 0.16);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(peak, now + 0.018);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
  osc.connect(g);
  g.connect(dest);
  osc.start(now);
  osc.stop(now + 0.55);
}

export function startAmbience(place, volume = 0.55) {
  if (typeof window === 'undefined' || !place) return;
  const profile = place.ambientProfile && RAGA_SCORES[place.ambientProfile] ? place.ambientProfile : 'temple-south';
  const raga = RAGA_SCORES[profile];
  const label = place.ambientLabel || raga.ragaSummary;

  if (activeProfile === profile && activeNodes.length > 0) {
    activeBaseVolume = Math.max(0.05, Math.min(0.85, volume));
    applyAmbienceGain(isDucked ? activeBaseVolume * 0.24 : activeBaseVolume, 0.3);
    return;
  }

  let ctx;
  try {
    ctx = ensureAudioContext(volume);
  } catch {
    return;
  }
  if (!ctx || !masterGain) return;

  clearAmbienceNodes();
  activeProfile = profile;
  activeLabel = label;

  const subBus = ctx.createGain();
  subBus.gain.setValueAtTime(0.95, ctx.currentTime);
  subBus.connect(masterGain);
  activeNodes.push(subBus);

  // 1) Optional soft natural atmosphere layer (never harsh static)
  if (raga.breezeType) {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, 6);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = raga.breezeType;
    filter.frequency.setValueAtTime(raga.breezeFreq || 440, ctx.currentTime);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(raga.breezeGain || 0.055, ctx.currentTime);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(subBus);
    src.start();
    activeNodes.push(src, filter, ng);
  }

  // 2) Continuous warm Tanpura foundation + cyclical Pa-Sa-Sa-sa string plucks
  buildDrone(ctx, subBus, [raga.root, raga.fifth], 0.085, 'sine');
  const tanpuraCycle = [raga.fifth, raga.root * 2, raga.root * 2, raga.root];
  let tanpuraStep = 0;
  scheduleTanpuraPluck(ctx, subBus, tanpuraCycle[0], 0.13);
  activeIntervals.push(
    setInterval(() => {
      tanpuraStep = (tanpuraStep + 1) % tanpuraCycle.length;
      scheduleTanpuraPluck(ctx, subBus, tanpuraCycle[tanpuraStep], 0.125);
    }, 1350),
  );

  // 3) Expressive Raga Alap melody progression (Bansuri / Veena / Harmonium)
  const scale = raga.scale;
  let noteIdx = 0;
  const playLeadStep = () => {
    const freq = scale[noteIdx % scale.length];
    noteIdx += 1;
    if (raga.leadInstrument === 'bansuri') {
      scheduleBansuriNote(ctx, subBus, freq, 2.55, 0.18);
      if (noteIdx % 3 === 0) {
        scheduleSantoorOrVeenaPluck(ctx, subBus, scale[(noteIdx + 2) % scale.length], 2.1, 0.12);
      }
    } else if (raga.leadInstrument === 'veena') {
      scheduleSantoorOrVeenaPluck(ctx, subBus, freq, 2.35, 0.17);
      if (noteIdx % 4 === 1) {
        scheduleHarmoniumChord(ctx, subBus, [raga.root * 2, raga.fifth * 2], 3.8, 0.095);
      }
    } else {
      scheduleHarmoniumChord(ctx, subBus, [freq, raga.fifth * 2], 3.6, 0.115);
      scheduleSantoorOrVeenaPluck(ctx, subBus, scale[(noteIdx + 1) % scale.length] * 1.0, 2.0, 0.13);
    }
  };
  playLeadStep();
  activeIntervals.push(setInterval(playLeadStep, 1850));

  // 4) Soft devotional mridangam / bayan rhythmic pulse + rare warm sanctum resonance (every 24s)
  let beatStep = 0;
  activeIntervals.push(
    setInterval(() => {
      beatStep += 1;
      if (beatStep % 2 === 1) {
        scheduleSoftTablaPulse(ctx, subBus, raga.root * 0.5, 0.15);
      }
    }, 1850),
  );
  activeIntervals.push(
    setInterval(() => {
      scheduleSantoorOrVeenaPluck(ctx, subBus, raga.root * 2, 3.6, 0.14);
    }, 24000),
  );

  applyAmbienceGain(isDucked ? activeBaseVolume * 0.24 : activeBaseVolume, 0.65);
  window.__yatraAudioState = getAudioDebugState;
}

export function stopAmbience() {
  clearAmbienceNodes();
  activeProfile = '';
  activeLabel = '';
  if (audioCtx && masterGain) {
    applyAmbienceGain(0.0001, 0.2);
  }
  if (typeof window !== 'undefined') {
    window.__yatraAudioState = getAudioDebugState;
  }
}

export function setAmbienceVolume(vol) {
  activeBaseVolume = Math.max(0.05, Math.min(0.85, Number(vol) || 0.55));
  if (activeNodes.length > 0 && audioCtx && masterGain) {
    applyAmbienceGain(isDucked ? activeBaseVolume * 0.22 : activeBaseVolume, 0.25);
  }
}

export function getActiveAmbienceInfo() {
  const raga = RAGA_SCORES[activeProfile] || RAGA_SCORES['temple-south'];
  return {
    active: activeNodes.length > 0,
    profile: activeProfile,
    label: activeLabel,
    ragaSummary: raga.ragaSummary,
  };
}

export function getAudioDebugState() {
  return {
    contextState: audioCtx?.state || 'none',
    activeNodes: activeNodes.length,
    activeIntervals: activeIntervals.length,
    activeProfile,
    ragaSummary: getActiveAmbienceInfo().ragaSummary,
  };
}

export function playGentleBell() {
  try {
    const ctx = ensureAudioContext(activeBaseVolume);
    if (!ctx) return;
    scheduleBell(ctx, ctx.destination, 528, 0.045, 1.3);
  } catch {
    // ignore
  }
}
