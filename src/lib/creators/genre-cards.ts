// The genre cards at the start of Creator's Space (owner, 1 Dec 2026): "Education, Edutainment, Information, Crime
// Stories, Satire, Fun and Humour, Life Stories and memories, Random, Religious and devotional, Suspense and Thriller,
// and 'My story will have all moods'", plus folk tales and children's stories; "Random" is "I'm not sure. Let my
// Saathi decide". Each card is one of the ENGINE's genres (engine/genres.mjs, mirrored), so the writer's choice goes to
// the engine as its intake's genres.primary; its first line is the engine's own description (labels.json). Choosing a
// card pre-fills the questionnaire's matching choices (the website's presets, changeable); the production presets are
// the engine's own playbook for that genre.
//
// "information" has no genre of its own in the engine yet: it maps to "educational" until the home PC adds one
// (asked in the handoff of 1 Dec 2026).

import labels from "@/engine-mirror/engine/order/labels.json";

export type CardLang = "en" | "gu" | "hi";
type L = Record<CardLang, string>;
export type GenreCard = {
  id: string;
  engine: string | null; // the engine's genre id; null = Saathi decides (not sure / all moods)
  mixed?: boolean; // "all moods": the engine is told the story turns (mixed_ok)
  title: L;
  colour: [string, string]; // the card's colour and its light tint
  desc?: L; // when the engine has no description of its own for this card
  saathi?: L; // what Saathi starts with, in plain words
  // Well-known works of this kind, each in its own script: Gujarati, Hindi, English (owner, 2 Dec 2026). Titles and
  // authors only, as a reference; never quoted.
  like?: [string, string, string];
  preset: Record<string, string | string[]>; // questionnaire answers it pre-fills (only those not yet given)
};

export const GENRE_CARDS: GenreCard[] = [
  {
    id: "fun",
    colour: ["#b5541b", "#fbeee3"],
    engine: "comedy",
    title: { en: "Fun and humour", gu: "હાસ્ય અને મજા", hi: "हास्य और मज़ा" },
    saathi: { en: "A quick, playful telling; music most of the time; sounds that land the jokes", gu: "ઝડપી, રમતિયાળ રજૂઆત; મોટા ભાગે સંગીત; હાસ્યને ઉઠાવતા સાઉન્ડ", hi: "तेज़, चुलबुली प्रस्तुति; ज़्यादातर संगीत; हँसी उभारने वाले साउंड" },
    like: ["રંગતરંગ (જ્યોતીન્દ્ર દવે)", "बड़े भाई साहब (प्रेमचंद)", "Three Men in a Boat (Jerome K. Jerome)"],
    preset: { feel: ["funny", "warm"], delivery: "dramatised", sound: "music_sfx" },
  },
  {
    id: "satire",
    colour: ["#7a4f9e", "#f2ebf8"],
    engine: "satire",
    title: { en: "Satire", gu: "કટાક્ષ / વ્યંગ્ય", hi: "व्यंग्य" },
    saathi: { en: "A dry, knowing voice; pauses that let the point sink in", gu: "સૂકો, ચતુર અવાજ; મુદ્દો મનમાં ઊતરે એવા વિરામ", hi: "सूखी, चतुर आवाज़; बात मन में उतरने देने वाले विराम" },
    like: ["ભદ્રંભદ્ર (રમણભાઈ નીલકંઠ)", "राग दरबारी (श्रीलाल शुक्ल)", "Arms and the Man (Bernard Shaw)"],
    preset: { feel: ["funny"], delivery: "dramatised", sound: "music_sfx" },
  },
  {
    id: "life",
    colour: ["#9a6a2f", "#f7efe2"],
    engine: "biographical",
    title: { en: "Life stories and memories", gu: "જીવનકથા અને સંસ્મરણ", hi: "जीवन कथा और संस्मरण" },
    saathi: { en: "A warm, unhurried voice; gentle music; room for the memories", gu: "હૂંફાળો, નિરાંતનો અવાજ; હળવું સંગીત; યાદોને જગ્યા", hi: "आत्मीय, इत्मीनान भरी आवाज़; हल्का संगीत; यादों को जगह" },
    like: ["સત્યના પ્રયોગો (ગાંધીજી)", "क्या भूलूँ क्या याद करूँ (हरिवंशराय बच्चन)", "Wings of Fire (A. P. J. Abdul Kalam)"],
    preset: { feel: ["nostalgic", "warm"], delivery: "dramatised", sound: "music" },
  },
  {
    id: "devotional",
    colour: ["#8a5f0c", "#fbf3dc"],
    engine: "devotional",
    title: { en: "Religious and devotional", gu: "ધાર્મિક અને ભક્તિ", hi: "धार्मिक और भक्ति" },
    saathi: { en: "A calm, reverent voice; devotional music; long, gentle endings", gu: "શાંત, શ્રદ્ધાભર્યો અવાજ; ભક્તિ સંગીત; લાંબા, હળવા અંત", hi: "शांत, श्रद्धा भरी आवाज़; भक्ति संगीत; लंबे, हल्के अंत" },
    like: ["નરસિંહ મહેતાનાં પ્રભાતિયાં", "रामचरितमानस (तुलसीदास)", "Autobiography of a Yogi (Yogananda)"],
    preset: { feel: ["devotional", "calm"], delivery: "dramatised", sound: "music_sfx", music_wish: ["music:devotional-bhajan"] },
  },
  {
    id: "folk",
    colour: ["#8c3b2e", "#f8e9e5"],
    engine: "folklore",
    title: { en: "Folk tales and mythology", gu: "લોકકથા અને પુરાણ", hi: "लोककथा और पुराण" },
    saathi: { en: "A storyteller's voice, as told at home; sounds of the time; a moral that lands", gu: "ઘરમાં કહેવાતી વાર્તા જેવો અવાજ; એ સમયના સાઉન્ડ; મનમાં ઊતરતો બોધ", hi: "घर में सुनाई जाने वाली कहानी जैसी आवाज़; उस समय के साउंड; मन में उतरती सीख" },
    like: ["સૌરાષ્ટ્રની રસધાર (ઝવેરચંદ મેઘાણી)", "बेताल पच्चीसी", "Folktales from India (A. K. Ramanujan)"],
    preset: { feel: ["warm", "dramatic"], delivery: "dramatised", sound: "music_sfx" },
  },
  {
    id: "children",
    colour: ["#1f7a8c", "#e2f3f5"],
    engine: "children",
    title: { en: "Children's stories", gu: "બાળવાર્તા", hi: "बाल कथाएँ" },
    saathi: { en: "A bright, gentle voice; playful sounds; nothing frightening", gu: "ઉજળો, હળવો અવાજ; રમતિયાળ સાઉન્ડ; કંઈ ડરામણું નહીં", hi: "उजली, कोमल आवाज़; चुलबुले साउंड; कुछ भी डरावना नहीं" },
    like: ["ગિજુભાઈની બાળવાર્તાઓ (ગિજુભાઈ બધેકા)", "ईदगाह (प्रेमचंद)", "The Blue Umbrella (Ruskin Bond)"],
    preset: { feel: ["warm", "funny"], delivery: "dramatised", sound: "music_sfx", audience: "children" },
  },
  {
    id: "thriller",
    colour: ["#3b4a6b", "#e8ecf4"],
    engine: "thriller",
    title: { en: "Suspense and thriller", gu: "રહસ્ય અને રોમાંચ", hi: "रहस्य और रोमांच" },
    saathi: { en: "A taut voice; low, tense music; sudden silences", gu: "તંગ અવાજ; ધીમું, તણાવભર્યું સંગીત; અચાનક મૌન", hi: "तनी हुई आवाज़; धीमा, तनाव भरा संगीत; अचानक चुप्पी" },
    like: ["આશકા માંડલ (અશ્વિની ભટ્ટ)", "चंद्रकांता (देवकीनंदन खत्री)", "And Then There Were None (Agatha Christie)"],
    preset: { feel: ["suspenseful", "dramatic"], delivery: "dramatised", sound: "music_sfx" },
  },
  {
    id: "crime",
    colour: ["#7d2e3a", "#f6e6e9"],
    engine: "mystery",
    title: { en: "Crime stories", gu: "ગુના કથા", hi: "अपराध कथाएँ" },
    saathi: { en: "Clues laid out clearly; a reveal that lands; tension without gore", gu: "સ્પષ્ટ સંકેતો; મનમાં ઊતરતો ખુલાસો; લોહી વગરનો તણાવ", hi: "साफ़ सुराग; मन में उतरता खुलासा; खून-ख़राबे के बिना तनाव" },
    like: ["પીળા રૂમાલની ગાંઠ (હરકિસન મહેતા)", "पैंसठ लाख की डकैती (सुरेंद्र मोहन पाठक)", "The Hound of the Baskervilles (Conan Doyle)"],
    preset: { feel: ["mysterious", "suspenseful"], delivery: "dramatised", sound: "music_sfx" },
  },
  {
    id: "education",
    colour: ["#1e5c57", "#e3ecea"],
    engine: "educational",
    title: { en: "Education", gu: "શિક્ષણ", hi: "शिक्षा" },
    saathi: { en: "A clear teacher's voice; a pause after each idea; quiet music", gu: "સ્પષ્ટ, શિક્ષક જેવો અવાજ; દરેક વિચાર પછી વિરામ; ધીમું સંગીત", hi: "साफ़, शिक्षक जैसी आवाज़; हर विचार के बाद विराम; धीमा संगीत" },
    preset: { feel: ["calm", "inspiring"], delivery: "plain", sound: "music" },
  },
  {
    id: "edutainment",
    colour: ["#2f7a3e", "#e6f3e8"],
    engine: "edutainment",
    title: { en: "Edutainment", gu: "મનોરંજક શિક્ષણ", hi: "मनोरंजक शिक्षा" },
    saathi: { en: "Learning with fun: sections, a recap, sounds that show the idea", gu: "મજા સાથે શીખવું: વિભાગો, અંતે સાર, વિચાર દેખાડતા સાઉન્ડ", hi: "मज़े के साथ सीखना: खंड, अंत में सार, विचार दिखाने वाले साउंड" },
    preset: { feel: ["warm", "inspiring"], delivery: "dramatised", sound: "music_sfx" },
  },
  {
    id: "information",
    colour: ["#2c5d8f", "#e5eef8"],
    engine: "educational", // until the engine has an "information" genre
    title: { en: "Information", gu: "માહિતી", hi: "जानकारी" },
    desc: { en: "facts, news and explainers, told plainly", gu: "હકીકતો, સમાચાર અને સમજૂતી, સીધી રીતે", hi: "तथ्य, समाचार और व्याख्या, सीधे ढंग से" },
    saathi: { en: "A clear, steady voice; light music; the facts as you wrote them", gu: "સ્પષ્ટ, સ્થિર અવાજ; હળવું સંગીત; તમે લખી તેવી હકીકતો", hi: "साफ़, स्थिर आवाज़; हल्का संगीत; आपके लिखे तथ्य" },
    preset: { feel: ["calm"], delivery: "plain", sound: "music" },
  },
  {
    id: "all_moods",
    colour: ["#a03a6e", "#f8e6ef"],
    engine: null,
    mixed: true,
    title: { en: "My story will have all moods", gu: "મારી વાર્તામાં બધા ભાવ છે", hi: "मेरी कहानी में सब भाव हैं" },
    desc: { en: "funny, sad, tense and tender, in turns", gu: "હાસ્ય, દુઃખ, તણાવ અને કોમળતા, વારાફરતી", hi: "हँसी, दुख, तनाव और कोमलता, बारी-बारी से" },
    saathi: { en: "Saathi follows each turn: music, pace and pictures change with the mood", gu: "સાથી દરેક વળાંક અનુસરે: ભાવ સાથે સંગીત, ગતિ અને ચિત્રો બદલાય", hi: "साथी हर मोड़ के साथ चलता है: भाव के साथ संगीत, गति और चित्र बदलते हैं" },
    like: ["માનવીની ભવાઈ (પન્નાલાલ પટેલ)", "गोदान (प्रेमचंद)", "Malgudi Days (R. K. Narayan)"],
    preset: {},
  },
  {
    id: "not_sure",
    colour: ["#55605d", "#edeae2"],
    engine: null,
    title: { en: "I’m not sure. Let my Saathi decide", gu: "મને ખાતરી નથી. મારા સાથીને નક્કી કરવા દો", hi: "मुझे पक्का नहीं पता। मेरे साथी को तय करने दें" },
    desc: { en: "Saathi reads your story and picks the style, with its reason", gu: "સાથી તમારી વાર્તા વાંચીને શૈલી પસંદ કરે, કારણ સાથે", hi: "साथी आपकी कहानी पढ़कर शैली चुनता है, कारण के साथ" },
    preset: {},
  },
];

export const CARD_BY_ID: Record<string, GenreCard> = Object.fromEntries(GENRE_CARDS.map((c) => [c.id, c]));
export const GENRE_CARD_IDS: string[] = GENRE_CARDS.map((c) => c.id);

// The card's first line: the engine's own description of its genre, else the card's.
export function cardDescription(card: GenreCard, lang: CardLang): string {
  const fromEngine = card.engine && !card.desc ? (labels as { genres: Record<string, Record<CardLang, string[]>> }).genres[card.engine]?.[lang]?.[1] : null;
  return fromEngine ?? card.desc?.[lang] ?? "";
}
