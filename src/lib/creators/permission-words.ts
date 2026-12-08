import type { Lang, L } from "./questions";

// The permission-letter step's words, for the writer's screen and the server alike (rules in ./permission-letters).
// What the writer reads. "We" voice; Gujarati and Hindi keep everyday English words in their own script.
export const LETTER_WORDS: Record<string, L> = {
  title: {
    en: "The rights holder’s permission letter",
    gu: "હક ધરાવનારનો પરવાનગી પત્ર",
    hi: "अधिकार-धारक का अनुमति पत्र",
  },
  caveat: {
    en: "Having the rights holder’s permission before their work is made into audio or video is a creator’s basic decency and duty. Please upload the letter now (a phone photo is fine), or send it to us within 30 days.",
    gu: "કોઈની રચનાને ઓડિયો કે વિડિયો બનાવતાં પહેલાં હક ધરાવનારની પરવાનગી હોવી એ દરેક ક્રિએટરની પાયાની શિષ્ટતા અને ફરજ છે. કૃપા કરી પત્ર હમણાં અપલોડ કરો (ફોનથી પાડેલો ફોટો ચાલશે), અથવા 30 દિવસમાં અમને મોકલો.",
    hi: "किसी की रचना को ऑडियो या वीडियो बनाने से पहले अधिकार-धारक की अनुमति होना हर क्रिएटर की बुनियादी शिष्टता और कर्तव्य है। कृपया पत्र अभी अपलोड करें (फ़ोन से ली गई फ़ोटो चलेगी), या 30 दिनों में हमें भेजें।",
  },
  emailIt: {
    en: "To email it, write to {email} and mention your story’s title.",
    gu: "ઇમેઇલથી મોકલવા {email} પર લખો અને વાર્તાનું શીર્ષક જણાવો.",
    hi: "ईमेल से भेजने के लिए {email} पर लिखें और कहानी का शीर्षक बताएँ।",
  },
  later: {
    en: "Send it later (within 30 days)",
    gu: "પછી મોકલીશ (30 દિવસમાં)",
    hi: "बाद में भेजें (30 दिनों में)",
  },
  owes: {
    en: "You still owe the permission letter for an earlier request, so this one’s letter is needed now to go on.",
    gu: "અગાઉની એક રિક્વેસ્ટનો પરવાનગી પત્ર હજી બાકી છે, એટલે આગળ વધવા આ રિક્વેસ્ટનો પત્ર હમણાં જ જોઈશે.",
    hi: "पिछली एक रिक्वेस्ट का अनुमति पत्र अभी बाकी है, इसलिए आगे बढ़ने के लिए इस रिक्वेस्ट का पत्र अभी चाहिए।",
  },
  overdue: {
    en: "The permission letter for an earlier request is more than 30 days late. We can’t start another request with written permission until it reaches us. Please send it to {email}; once it arrives, you can go on.",
    gu: "અગાઉની એક રિક્વેસ્ટનો પરવાનગી પત્ર 30 દિવસથી વધુ મોડો છે. તે અમને મળે નહીં ત્યાં સુધી લેખિત પરવાનગીવાળી બીજી રિક્વેસ્ટ શરૂ કરી શકાય નહીં. કૃપા કરી {email} પર મોકલો; મળ્યા પછી તમે આગળ વધી શકશો.",
    hi: "पिछली एक रिक्वेस्ट का अनुमति पत्र 30 दिनों से ज़्यादा देर से है। उसके हमें मिलने तक लिखित अनुमति वाली दूसरी रिक्वेस्ट शुरू नहीं की जा सकती। कृपया {email} पर भेजें; मिलने के बाद आप आगे बढ़ सकेंगे।",
  },
  received: {
    en: "Letter received. Thank you.",
    gu: "પત્ર મળી ગયો. આભાર.",
    hi: "पत्र मिल गया। धन्यवाद।",
  },
  types: {
    en: "A photo (JPG, PNG, WebP) or a PDF, up to 10 MB.",
    gu: "ફોટો (JPG, PNG, WebP) અથવા PDF, 10 MB સુધી.",
    hi: "फ़ोटो (JPG, PNG, WebP) या PDF, 10 MB तक।",
  },
};

export const letterWord = (k: keyof typeof LETTER_WORDS, lang: Lang, email = "") =>
  (LETTER_WORDS[k][lang] || LETTER_WORDS[k].en).replace("{email}", email || "creators@jambuch.in");
