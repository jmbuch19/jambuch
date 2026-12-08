// What StudioSaathi tells the writer after each decision (owner, 1 Dec 2026): "Saathi means a helping
// hand… if Saathi makes any decision, favourable or unfavourable, or a human eye/ear is needed, it
// must inform the creator why the step was taken, what will happen next, how to solve it if the
// problem persists, whether we are waiting for an answer from Saathi or a person, and where and when
// to start again." Every message below answers those questions, in everyday Gujarati and Hindi.
//
// One line per paragraph ("\n" between them). Used on the page and in the writer's email.

import { LIMITS } from "@/lib/creators/limits";

export type SaathiLang = "en" | "gu" | "hi";
type L = Record<SaathiLang, string>;

const START = "jambuch.in/creators/start";

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
const lines = (parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join("\n");

// ---------------------------------------------------------------- the story can be made

export const CLEAR: Record<"title" | "next" | "pause" | "go", L> = {
  title: {
    en: "Saathi has read your story: we can make it.",
    gu: "સાથીએ તમારી વાર્તા વાંચી છે: અમે તે બનાવી શકીએ છીએ.",
    hi: "साथी ने आपकी कहानी पढ़ ली है: हम इसे बना सकते हैं।",
  },
  next: {
    en: "What happens next: a few questions about who it is for, its mood, the voices and the sound (about 5 to 10 minutes). Then Saathi writes a one-page plan, and you see a fixed price before you pay anything.",
    gu: "હવે શું થશે: વાર્તા કોના માટે છે, તેનો મૂડ, અવાજો અને સાઉન્ડ વિશે થોડા પ્રશ્નો (આશરે 5 થી 10 મિનિટ). પછી સાથી એક પેજનો પ્લાન લખે છે, અને કંઈ પણ પેમેન્ટ કરતાં પહેલાં તમે નક્કી કિંમત જુઓ છો.",
    hi: "आगे क्या होगा: कहानी किसके लिए है, उसका मूड, आवाज़ें और साउंड, इन पर कुछ सवाल (लगभग 5 से 10 मिनट)। फिर साथी एक पेज का प्लान लिखता है, और कोई भी पेमेंट करने से पहले आप तय कीमत देखते हैं।",
  },
  pause: {
    en: `You can stop at any time: your answers are saved, and you carry on from ${START}.`,
    gu: `તમે ગમે ત્યારે અટકી શકો છો: તમારા જવાબો સેવ રહે છે, અને ${START} પરથી આગળ વધી શકો છો.`,
    hi: `आप कभी भी रुक सकते हैं: आपके जवाब सेव रहते हैं, और आप ${START} से आगे बढ़ सकते हैं।`,
  },
  go: { en: "Continue", gu: "આગળ વધો", hi: "आगे बढ़ें" },
};

// ---------------------------------------------------------------- a small change is needed

export function fixNext(lang: SaathiLang, left: number): string {
  const t: L = {
    en: `What happens next: change your story below and press “Check my story again”. Saathi checks it again straight away (${left} checks left).
If you can’t or would rather not change it: reply to the email we sent you. A person from our team reads it within ${LIMITS.replyWorkingDays} working days.
Your request stays saved: you can close this page and come back to ${START} later. We remind you by email before an unfinished request is removed after ${LIMITS.unfinishedDeleteDays} days.`,
    gu: `હવે શું થશે: નીચે તમારી વાર્તામાં ફેરફાર કરો અને “મારી વાર્તા ફરી ચકાસો” દબાવો. સાથી તરત ફરી ચેક કરે છે (${left} ચેક બાકી).
ફેરફાર ન કરી શકો કે ન કરવો હોય તો: અમે મોકલેલા ઇમેઇલનો રિપ્લાય કરો. અમારી ટીમની એક વ્યક્તિ ${LIMITS.replyWorkingDays} કામકાજી દિવસમાં તે વાંચે છે.
તમારી રિક્વેસ્ટ સેવ રહે છે: આ પેજ બંધ કરીને પછી ${START} પર પાછા આવી શકો છો. અધૂરી રિક્વેસ્ટ ${LIMITS.unfinishedDeleteDays} દિવસે ડિલીટ થાય તે પહેલાં અમે ઇમેઇલથી યાદ કરાવીએ છીએ.`,
    hi: `आगे क्या होगा: नीचे अपनी कहानी में बदलाव करें और “मेरी कहानी फिर जाँचें” दबाएँ। साथी तुरंत फिर से चेक करता है (${left} चेक बाकी)।
बदलाव न कर सकें या न करना चाहें तो: हमारे भेजे ईमेल का रिप्लाई करें। हमारी टीम का एक व्यक्ति ${LIMITS.replyWorkingDays} कार्य-दिवसों में उसे पढ़ता है।
आपकी रिक्वेस्ट सेव रहती है: यह पेज बंद करके बाद में ${START} पर लौट सकते हैं। अधूरी रिक्वेस्ट ${LIMITS.unfinishedDeleteDays} दिन बाद डिलीट होने से पहले हम ईमेल से याद दिलाते हैं।`,
  };
  return t[lang];
}

// ---------------------------------------------------------------- a person looks first

export type HumanWhy = "unsure" | "permission" | "public_domain" | "children";

export function waitingForPerson(lang: SaathiLang, why: HumanWhy, reason: string): string {
  const days = LIMITS.replyWorkingDays;
  const open: Record<HumanWhy, L> = {
    unsure: {
      en: "Saathi has read your story and wants a person from our team to look at it before we go further.",
      gu: "સાથીએ તમારી વાર્તા વાંચી છે; આગળ વધતાં પહેલાં અમારી ટીમની એક વ્યક્તિ તેને જુએ એવું સાથી ઇચ્છે છે.",
      hi: "साथी ने आपकी कहानी पढ़ ली है; आगे बढ़ने से पहले साथी चाहता है कि हमारी टीम का एक व्यक्ति इसे देखे।",
    },
    permission: {
      en: "Thank you. You told us you have the rights holder’s written permission, and you took responsibility for it with your tick. Saathi found that your text closely follows a published work, so a person from our team checks this before we go further.",
      gu: "આભાર. તમે જણાવ્યું કે હક ધરાવનારની લેખિત પરવાનગી તમારી પાસે છે, અને ટિક કરીને તેની જવાબદારી લીધી છે. સાથીને જણાયું કે તમારું લખાણ એક પ્રકાશિત રચનાને નજીકથી અનુસરે છે, એટલે આગળ વધતાં પહેલાં અમારી ટીમની એક વ્યક્તિ આ ચેક કરશે.",
      hi: "धन्यवाद। आपने बताया कि अधिकार-धारक की लिखित अनुमति आपके पास है, और टिक करके इसकी ज़िम्मेदारी ली है। साथी को लगा कि आपका लेख एक प्रकाशित रचना के बहुत करीब है, इसलिए आगे बढ़ने से पहले हमारी टीम का एक व्यक्ति इसे चेक करेगा।",
    },
    public_domain: {
      en: "Thank you. You told us the original author died more than 60 years ago, and you took responsibility for it with your tick. Saathi found that your text closely follows a published work, so a person from our team checks this before we go further.",
      gu: "આભાર. તમે જણાવ્યું કે મૂળ લેખકના અવસાનને 60 વર્ષથી વધુ થયાં છે, અને ટિક કરીને તેની જવાબદારી લીધી છે. સાથીને જણાયું કે તમારું લખાણ એક પ્રકાશિત રચનાને નજીકથી અનુસરે છે, એટલે આગળ વધતાં પહેલાં અમારી ટીમની એક વ્યક્તિ આ ચેક કરશે.",
      hi: "धन्यवाद। आपने बताया कि मूल लेखक के निधन को 60 वर्ष से अधिक हो गए हैं, और टिक करके इसकी ज़िम्मेदारी ली है। साथी को लगा कि आपका लेख एक प्रकाशित रचना के बहुत करीब है, इसलिए आगे बढ़ने से पहले हमारी टीम का एक व्यक्ति इसे चेक करेगा।",
    },
    children: {
      en: "Saathi has read your story again with your listeners in mind: children. Some scenes (such as fighting, death or fear) need a person from our team to decide with you how to tell them for young listeners, before we go further.",
      gu: "સાથીએ તમારી વાર્તા તમારા શ્રોતાઓ, એટલે કે બાળકોને ધ્યાનમાં રાખીને ફરી વાંચી છે. કેટલાંક દૃશ્યો (જેમ કે લડાઈ, મૃત્યુ કે ડર) નાનાં શ્રોતાઓ માટે કેવી રીતે કહેવાં, તે આગળ વધતાં પહેલાં અમારી ટીમની એક વ્યક્તિ તમારી સાથે નક્કી કરશે.",
      hi: "साथी ने आपकी कहानी आपके श्रोताओं, यानी बच्चों को ध्यान में रखकर दोबारा पढ़ी है। कुछ दृश्य (जैसे लड़ाई, मृत्यु या डर) छोटे श्रोताओं के लिए कैसे कहे जाएँ, यह आगे बढ़ने से पहले हमारी टीम का एक व्यक्ति आपके साथ तय करेगा।",
    },
  };
  const why_: L = { en: "Saathi’s note: {r}", gu: "સાથીની નોંધ: {r}", hi: "साथी का नोट: {r}" };
  const ready: Partial<Record<HumanWhy, L>> = {
    permission: {
      en: "Keep the permission letter or email ready: our reviewer may ask you for a copy, and it is the quickest way to clear this.",
      gu: "પરવાનગીનો પત્ર કે ઇમેઇલ તૈયાર રાખો: અમારા રિવ્યૂઅર તેની કૉપી માગી શકે છે, અને આ ક્લિયર કરવાનો એ સૌથી ઝડપી રસ્તો છે.",
      hi: "अनुमति का पत्र या ईमेल तैयार रखें: हमारे रिव्यूअर उसकी कॉपी माँग सकते हैं, और इसे क्लियर करने का यही सबसे तेज़ रास्ता है।",
    },
    public_domain: {
      en: "Keep the author’s name and year of death ready: our reviewer may ask for them.",
      gu: "લેખકનું નામ અને અવસાનનું વર્ષ તૈયાર રાખો: અમારા રિવ્યૂઅર તે માગી શકે છે.",
      hi: "लेखक का नाम और निधन का वर्ष तैयार रखें: हमारे रिव्यूअर इन्हें माँग सकते हैं।",
    },
  };
  const rest: L = {
    en: `What happens next: our reviewer reads your story and the details you gave us. Nothing is made and nothing is charged while you wait.
You are waiting for: a person from our team, not Saathi. We email you within ${days} working days.
If you don’t hear from us by then: reply to the email we have just sent you; it comes straight to our team.
Your request stays saved. When we write to you, come back to ${START} and carry on from where you stopped.`,
    gu: `હવે શું થશે: અમારા રિવ્યૂઅર તમારી વાર્તા અને તમે આપેલી વિગતો વાંચશે. રાહ જુઓ ત્યાં સુધી કંઈ બનતું નથી અને કોઈ ચાર્જ નથી.
તમે રાહ જુઓ છો: અમારી ટીમની એક વ્યક્તિની, સાથીની નહીં. ${days} કામકાજી દિવસમાં અમે તમને ઇમેઇલ કરીશું.
ત્યાં સુધી જવાબ ન મળે તો: અમે હમણાં મોકલેલા ઇમેઇલનો રિપ્લાય કરો; તે સીધો અમારી ટીમ પાસે આવે છે.
તમારી રિક્વેસ્ટ સેવ રહે છે. અમારો ઇમેઇલ આવે ત્યારે ${START} પર પાછા આવો અને જ્યાં અટક્યા હતા ત્યાંથી આગળ વધો.`,
    hi: `आगे क्या होगा: हमारे रिव्यूअर आपकी कहानी और आपकी दी गई जानकारी पढ़ेंगे। इंतज़ार के दौरान न कुछ बनता है, न कोई चार्ज लगता है।
आप इंतज़ार कर रहे हैं: हमारी टीम के एक व्यक्ति का, साथी का नहीं। ${days} कार्य-दिवसों में हम आपको ईमेल करेंगे।
तब तक जवाब न मिले तो: हमारे अभी भेजे ईमेल का रिप्लाई करें; वह सीधे हमारी टीम तक आता है।
आपकी रिक्वेस्ट सेव रहती है। हमारा ईमेल आने पर ${START} पर लौटें और जहाँ रुके थे वहीं से आगे बढ़ें।`,
  };
  return lines([open[why][lang], (why === "unsure" || why === "children") && reason && fill(why_[lang], { r: reason }), ready[why]?.[lang], rest[lang]]);
}

// ---------------------------------------------------------------- the story can't be made

export function cannotMake(lang: SaathiLang, reason: string): string {
  const days = LIMITS.replyWorkingDays;
  const t: L = {
    en: `We’re sorry: we can’t make this story as it is.
{why}
What happens now: this request is closed. Nothing has been charged, and your story is deleted from our storage within a day.
If you think we got it wrong: reply to the email we have just sent you. A person from our team reads every reply within ${days} working days.
Start again: you are welcome to come back with a different story, or a new version of this one, at any time at ${START}.`,
    gu: `માફ કરશો: આ વાર્તા જેમ છે તેમ અમે બનાવી શકતા નથી.
{why}
હવે: આ રિક્વેસ્ટ બંધ થાય છે. કોઈ ચાર્જ લાગ્યો નથી, અને તમારી વાર્તા એક દિવસમાં અમારા સ્ટોરેજમાંથી ડિલીટ થાય છે.
અમારી ભૂલ લાગે તો: અમે હમણાં મોકલેલા ઇમેઇલનો રિપ્લાય કરો. અમારી ટીમની એક વ્યક્તિ દરેક રિપ્લાય ${days} કામકાજી દિવસમાં વાંચે છે.
ફરી શરૂ કરવા: બીજી વાર્તા કે આ વાર્તાના નવા વર્ઝન સાથે ગમે ત્યારે ${START} પર આવો.`,
    hi: `क्षमा करें: यह कहानी जैसी है वैसी हम नहीं बना सकते।
{why}
अब: यह रिक्वेस्ट बंद होती है। कोई चार्ज नहीं लगा, और आपकी कहानी एक दिन में हमारे स्टोरेज से डिलीट हो जाती है।
हमसे गलती लगे तो: हमारे अभी भेजे ईमेल का रिप्लाई करें। हमारी टीम का एक व्यक्ति हर रिप्लाई ${days} कार्य-दिवसों में पढ़ता है।
फिर से शुरू करें: दूसरी कहानी या इसी कहानी के नए वर्ज़न के साथ कभी भी ${START} पर आइए।`,
  };
  const why_: L = { en: "Why: {r}", gu: "કારણ: {r}", hi: "कारण: {r}" };
  return t[lang]
    .replace("{why}\n", reason ? fill(why_[lang], { r: reason }) + "\n" : "")
    .trim();
}

// ---------------------------------------------------------------- a person has checked: carry on

// Sent when the reviewer lets a waiting request continue (admin "Let them continue").
export function personSaysContinue(lang: SaathiLang, why: string): { subject: string; body: string } {
  const what: Record<string, L> = {
    screening: {
      en: "A person from our team has read your story: we can make it.",
      gu: "અમારી ટીમની એક વ્યક્તિએ તમારી વાર્તા વાંચી છે: અમે તે બનાવી શકીએ છીએ.",
      hi: "हमारी टीम के एक व्यक्ति ने आपकी कहानी पढ़ ली है: हम इसे बना सकते हैं।",
    },
    screening_permission: {
      en: "A person from our team has checked your story and the written permission you declared: we can make it. You stay responsible for that permission, as you ticked.",
      gu: "અમારી ટીમની એક વ્યક્તિએ તમારી વાર્તા અને તમે જણાવેલી લેખિત પરવાનગી ચેક કરી છે: અમે તે બનાવી શકીએ છીએ. તમે ટિક કર્યું તેમ, એ પરવાનગીની જવાબદારી તમારી રહે છે.",
      hi: "हमारी टीम के एक व्यक्ति ने आपकी कहानी और आपकी बताई लिखित अनुमति चेक कर ली है: हम इसे बना सकते हैं। जैसा आपने टिक किया, उस अनुमति की ज़िम्मेदारी आपकी रहती है।",
    },
    child_audience: {
      en: "A person from our team has read your story with young listeners in mind: we can make it for them. The hard scenes will be told gently, by what they mean rather than in detail, and you will see how in your plan before anything is charged.",
      gu: "અમારી ટીમની એક વ્યક્તિએ નાનાં શ્રોતાઓને ધ્યાનમાં રાખીને તમારી વાર્તા વાંચી છે: અમે તે તેમના માટે બનાવી શકીએ છીએ. અઘરાં દૃશ્યો વિગતે નહીં, પણ તેના અર્થથી હળવાશથી કહેવાશે, અને કોઈ ચાર્જ લાગે તે પહેલાં તમે તમારા પ્લાનમાં તે જોઈ શકશો.",
      hi: "हमारी टीम के एक व्यक्ति ने छोटे श्रोताओं को ध्यान में रखकर आपकी कहानी पढ़ ली है: हम इसे उनके लिए बना सकते हैं। कठिन दृश्य विस्तार से नहीं, उनके अर्थ से नरमी से कहे जाएँगे, और कोई चार्ज लगने से पहले आप अपने प्लान में यह देख सकेंगे।",
    },
    screening_public_domain: {
      en: "A person from our team has checked your story and that the original is in the public domain: we can make it. You stay responsible for that, as you ticked.",
      gu: "અમારી ટીમની એક વ્યક્તિએ તમારી વાર્તા અને મૂળ રચના પબ્લિક ડોમેનમાં હોવાનું ચેક કર્યું છે: અમે તે બનાવી શકીએ છીએ. તમે ટિક કર્યું તેમ, તેની જવાબદારી તમારી રહે છે.",
      hi: "हमारी टीम के एक व्यक्ति ने आपकी कहानी और मूल रचना के पब्लिक डोमेन में होने को चेक कर लिया है: हम इसे बना सकते हैं। जैसा आपने टिक किया, इसकी ज़िम्मेदारी आपकी रहती है।",
    },
  };
  const other: L = {
    en: "A person from our team has looked at your request: you can carry on.",
    gu: "અમારી ટીમની એક વ્યક્તિએ તમારી રિક્વેસ્ટ જોઈ છે: તમે આગળ વધી શકો છો.",
    hi: "हमारी टीम के एक व्यक्ति ने आपकी रिक्वेस्ट देख ली है: आप आगे बढ़ सकते हैं।",
  };
  const rest: L = {
    en: `What happens next: open ${START} and carry on from where you stopped. If you were on the boxes to tick, tick them again: Saathi then reads your story and asks a few questions, one at a time, before writing your plan. Nothing is charged until you see your plan and its fixed price.
If something doesn't work: reply to this email; it comes straight to our team.`,
    gu: `હવે શું થશે: ${START} ખોલો અને જ્યાં અટક્યા હતા ત્યાંથી આગળ વધો. જો ટિક કરવાનાં ખાનાં પર હતા તો ફરી ટિક કરો: પછી સાથી તમારી વાર્તા વાંચીને, પ્લાન લખતાં પહેલાં, એક પછી એક થોડા પ્રશ્નો પૂછે છે. પ્લાન અને તેની નક્કી કિંમત જુઓ ત્યાં સુધી કોઈ ચાર્જ નથી.
કંઈ કામ ન કરે તો: આ ઇમેઇલનો રિપ્લાય કરો; તે સીધો અમારી ટીમ પાસે આવે છે.`,
    hi: `आगे क्या होगा: ${START} खोलें और जहाँ रुके थे वहीं से आगे बढ़ें। अगर टिक करने वाले बॉक्स पर थे तो फिर से टिक करें: फिर साथी आपकी कहानी पढ़कर, प्लान लिखने से पहले, एक-एक करके कुछ सवाल पूछता है। प्लान और उसकी तय कीमत देखने तक कोई चार्ज नहीं।
कुछ काम न करे तो: इस ईमेल का रिप्लाई करें; यह सीधे हमारी टीम तक आता है।`,
  };
  const subject: L = {
    en: "Creator's Space: you can continue",
    gu: "ક્રિએટર્સ સ્પેસ: તમારી રિક્વેસ્ટ આગળ વધી શકે છે · You can continue",
    hi: "क्रिएटर्स स्पेस: आपकी रिक्वेस्ट आगे बढ़ सकती है · You can continue",
  };
  return { subject: subject[lang], body: lines([(what[why] ?? other)[lang], rest[lang]]) };
}

// ---------------------------------------------------------------- the email that carries the same words

export function saathiEmail(lang: SaathiLang, kind: "needs_human" | "refused", name: string, body: string) {
  const subject: Record<typeof kind, L> = {
    needs_human: {
      en: "Creator's Space: a person from our team will read your story",
      gu: "ક્રિએટર્સ સ્પેસ: અમારી ટીમની એક વ્યક્તિ તમારી વાર્તા વાંચશે · A person will read your story",
      hi: "क्रिएटर्स स्पेस: हमारी टीम का एक व्यक्ति आपकी कहानी पढ़ेगा · A person will read your story",
    },
    refused: {
      en: "Creator's Space: about your story",
      gu: "ક્રિએટર્સ સ્પેસ: તમારી વાર્તા વિશે · About your story",
      hi: "क्रिएटर्स स्पेस: आपकी कहानी के बारे में · About your story",
    },
  };
  const dear: L = { en: "Dear {n},", gu: "પ્રિય {n},", hi: "प्रिय {n}," };
  const fallback: L = { en: "writer", gu: "લેખક", hi: "लेखक" };
  return {
    subject: subject[kind][lang],
    text: [fill(dear[lang], { n: name || fallback[lang] }), "", ...body.split("\n").flatMap((p) => [p, ""])].join("\n"),
  };
}

// ---------------------------------------------------------------- the writer's own tick for declared rights

export const PERMISSION_TICK: Record<"written" | "public_domain", L> = {
  written: {
    en: "I have the rights holder’s written permission to turn this work into audio or video. I will show it to Varta Vishva if asked, and I take full responsibility if this is not true.",
    gu: "આ રચનાને ઓડિયો કે વિડિયો બનાવવા માટે હક ધરાવનારની લેખિત પરવાનગી મારી પાસે છે. માગવામાં આવે તો હું તે વાર્તા વિશ્વને બતાવીશ, અને આ સાચું ન હોય તો તેની પૂરી જવાબદારી મારી છે.",
    hi: "इस रचना को ऑडियो या वीडियो बनाने के लिए अधिकार-धारक की लिखित अनुमति मेरे पास है। माँगे जाने पर मैं इसे वार्ता विश्व को दिखाऊँगा/दिखाऊँगी, और यह सच न हो तो इसकी पूरी ज़िम्मेदारी मेरी है।",
  },
  public_domain: {
    en: "The original author died more than 60 years ago, so the work is in the public domain. I will give Varta Vishva the author’s name and year of death if asked, and I take full responsibility if this is not true.",
    gu: "મૂળ લેખકના અવસાનને 60 વર્ષથી વધુ થયાં છે, એટલે આ રચના પબ્લિક ડોમેનમાં છે. માગવામાં આવે તો હું લેખકનું નામ અને અવસાનનું વર્ષ વાર્તા વિશ્વને આપીશ, અને આ સાચું ન હોય તો તેની પૂરી જવાબદારી મારી છે.",
    hi: "मूल लेखक के निधन को 60 वर्ष से अधिक हो गए हैं, इसलिए यह रचना पब्लिक डोमेन में है। माँगे जाने पर मैं लेखक का नाम और निधन का वर्ष वार्ता विश्व को दूँगा/दूँगी, और यह सच न हो तो इसकी पूरी ज़िम्मेदारी मेरी है।",
  },
};

// Which tick applies: only when the writer declared someone else's work with permission or public domain.
export function permissionDeclared(a: Record<string, unknown>): "written" | "public_domain" | null {
  if (!["translation", "adaptation", "permission"].includes(String(a.origin))) return null;
  return a.permission === "written" || a.permission === "public_domain" ? a.permission : null;
}
