// JSearch-supported job markets. Shared by the Preferences UI (labels) and the
// preferences API (server-side validation) so the two can't drift.
export const COUNTRIES = [
  { code: "us", label: "United States" },
  { code: "gb", label: "United Kingdom" },
  { code: "ca", label: "Canada" },
  { code: "au", label: "Australia" },
  { code: "ie", label: "Ireland" },
  { code: "nz", label: "New Zealand" },
  { code: "in", label: "India" },
  { code: "sg", label: "Singapore" },
  { code: "ae", label: "United Arab Emirates" },
  { code: "za", label: "South Africa" },
  { code: "ng", label: "Nigeria" },
  { code: "ke", label: "Kenya" },
  { code: "zw", label: "Zimbabwe" },
  { code: "gh", label: "Ghana" },
  { code: "eg", label: "Egypt" },
  { code: "de", label: "Germany" },
  { code: "fr", label: "France" },
  { code: "nl", label: "Netherlands" },
  { code: "es", label: "Spain" },
  { code: "it", label: "Italy" },
  { code: "pt", label: "Portugal" },
  { code: "se", label: "Sweden" },
  { code: "pl", label: "Poland" },
  { code: "br", label: "Brazil" },
  { code: "mx", label: "Mexico" },
  { code: "ph", label: "Philippines" },
];

export const COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.code));

// Every ISO 3166 code, for questions where any country can be the answer.
// Names come from Intl, so they follow the reader's language.
export const ALL_COUNTRY_CODES =
  "ad ae af ag ai al am ao ar as at au aw ax az ba bb bd be bf bg bh bi bj bl bm bn bo bq br bs bt bw by bz ca cc cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee eg eh er es et fi fj fk fm fo fr ga gb gd ge gf gg gh gi gl gm gn gp gq gr gt gu gw gy hk hn hr ht hu id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mf mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sj sk sl sm sn so sr ss st sv sx sy sz tc td tg th tj tk tl tm tn to tr tt tv tw tz ua ug um us uy uz va vc ve vg vi vn vu wf ws ye yt za zm zw".split(
    " "
  );

export function countryName(code, locale = "en") {
  if (!code) return "";
  return new Intl.DisplayNames([locale], { type: "region" }).of(String(code).toUpperCase()) ?? "";
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Longest name first, so "South Sudan" is not read as "Sudan". Georgia and
// Jersey are left out: in a job location they are nearly always the US state
// and New Jersey.
const NAMES = ALL_COUNTRY_CODES.filter((code) => code !== "ge" && code !== "je")
  .map((code) => [code, countryName(code)])
  .sort((a, b) => b[1].length - a[1].length)
  .map(([code, name]) => [code, new RegExp(`(?<!\\bNew )(?<![\\p{L}])${escape(name)}(?![\\p{L}])`, "iu")]);

const ALIASES = [
  ["us", /\b(USA|U\.S\.|US)(?!\w)/],
  ["gb", /\b(UK|England|Scotland|Wales)\b/],
  ["ae", /\bUAE\b/],
  ["cz", /\bCzech Republic\b/i],
  ["tr", /\bTurkey\b/i],
  // "Austin, TX". Case matters, or ", in" would be Indiana.
  [
    "us",
    /,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/,
  ],
];

/** The first country a line of text names, as an ISO code in lowercase, or null. */
export function countryInText(text) {
  const line = String(text ?? "");
  return [...NAMES, ...ALIASES].find(([, re]) => re.test(line))?.[0] ?? null;
}
