// Writes a CV or cover letter as a Word file, in the browser, with nothing to
// install. A .docx is a zip of a few XML files. One column, real headings and
// real Word bullets, so it is easy to edit and any ATS can read it.
// ponytail: one plain layout for every template, and the zip is stored, not
// compressed. Bring in the "docx" package if the templates ever need matching.
import { bulletsOf } from "../lib/ats/rules.js";

const xml = (value) =>
  String(value ?? "")
    // Characters XML 1.0 does not allow make Word refuse the whole file.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const run = (text, props = "") => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
const BOLD = "<w:b/>";
const ITALIC = "<w:i/>";
const para = (runs, props = "") => `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ""}${runs}</w:p>`;
const heading = (text) => para(run(text), '<w:pStyle w:val="Heading1"/>');
const bullet = (text) => para(run(text), '<w:pStyle w:val="ListBullet"/>');

// Text on the left, date or place on the right margin.
const split = (left, right, props, style = "") =>
  para(run(left, props) + (right ? `<w:r><w:tab/></w:r>${run(right, props === ITALIC ? ITALIC : "")}` : ""), `${style}<w:tabs><w:tab w:val="right" w:pos="9746"/></w:tabs><w:spacing w:after="0"/>`);
const KEEP = "<w:keepNext/>";
const joined = (parts, by) => parts.filter(Boolean).join(by);
const dates = (entry) => joined([entry.startDate, entry.endDate], " - ");

function cvBody({ basics = {}, work = [], education = [], certifications = [], references = [], skills = [] }) {
  const out = [para(run(basics.name), '<w:pStyle w:val="Title"/>')];
  const centred = '<w:spacing w:after="0"/><w:jc w:val="center"/>';
  const contact = joined([basics.email, basics.phone, basics.location], "  |  ");
  const links = (basics.profiles || []).map((p) => (p.url ? joined([p.network, p.url], ": ") : p.network));
  if (basics.label) out.push(para(run(basics.label), centred));
  if (contact) out.push(para(run(contact), centred));
  if (links.some(Boolean)) out.push(para(run(joined(links, "  |  ")), centred));

  if (basics.summary) out.push(heading("Summary"), para(run(basics.summary)));
  if (work.length) out.push(heading("Experience"));
  for (const job of work) {
    out.push(split(job.position || job.company, dates(job), BOLD, KEEP));
    if (job.position && (job.company || job.location)) out.push(split(job.company, job.location, ITALIC, KEEP));
    out.push(...bulletsOf(job.description).map(bullet));
  }
  if (education.length) out.push(heading("Education"));
  for (const entry of education) {
    const degree = joined([entry.degree, entry.fieldOfStudy], " in ");
    out.push(split(degree || entry.institution, dates(entry), BOLD));
    if (degree && entry.institution) out.push(para(run(entry.institution, ITALIC)));
  }
  if (skills.length) out.push(heading("Skills"));
  for (const group of skills) {
    out.push(para((group.category ? run(`${group.category}: `, BOLD) : "") + run((group.skills || []).join(", ")), '<w:spacing w:after="40"/>'));
  }
  const certs = certifications.filter((c) => c.name);
  if (certs.length) out.push(heading("Certifications"));
  for (const cert of certs) out.push(split(joined([cert.name, cert.issuer], ", "), cert.date, ""));
  const refs = references.filter((r) => r.name);
  if (refs.length) out.push(heading("References"));
  for (const ref of refs) {
    out.push(para(run(ref.name, BOLD), '<w:spacing w:after="0"/>'));
    out.push(para(run(joined([joined([ref.title, ref.company], ", "), ref.email, ref.phone], "  |  "))));
  }
  return out.join("");
}

function letterBody({ content, meta = {} }) {
  const subtitle = joined([meta.jobTitle, meta.jobCompany], " at ");
  return [
    meta.name && para(run(meta.name), '<w:pStyle w:val="Title"/>'),
    subtitle && para(run(subtitle), '<w:spacing w:after="240"/><w:jc w:val="center"/>'),
    ...String(content ?? "").split(/\n+/).filter((line) => line.trim()).map((line) => para(run(line.trim()), '<w:spacing w:after="160"/>')),
  ].filter(Boolean).join("");
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006";
const PART = "application/vnd.openxmlformats-officedocument.wordprocessingml";

const style = (id, name, paragraph, text) =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr>${paragraph}</w:pPr><w:rPr>${text}</w:rPr></w:style>`;

const STYLES = `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${
  style("Title", "Title", '<w:spacing w:after="40"/><w:jc w:val="center"/>', '<w:b/><w:sz w:val="34"/><w:szCs w:val="34"/>')
}${
  style("Heading1", "heading 1", '<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr><w:spacing w:before="220" w:after="80"/><w:outlineLvl w:val="0"/>', '<w:b/><w:caps/><w:sz w:val="22"/><w:szCs w:val="22"/>')
}${
  style("ListBullet", "List Bullet", '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="40"/>', "")
}</w:styles>`;

const NUMBERING = `${HEAD}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="\u2022"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="240"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
const crc32 = (bytes) => ~bytes.reduce((crc, byte) => CRC[(crc ^ byte) & 0xff] ^ (crc >>> 8), -1) >>> 0;

// 2 or 4 byte little endian numbers, as the zip format wants them.
const le = (...pairs) => pairs.flatMap(([value, size]) => Array.from({ length: size }, (_, i) => (value >>> (8 * i)) & 0xff));

function zip(files) {
  const encoder = new TextEncoder();
  const chunks = [];
  const directory = [];
  let offset = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = encoder.encode(content);
    // Version, UTF-8 names, stored, 1 Jan 1980, checksum, sizes, name length.
    const shared = le([20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]);
    chunks.push(Uint8Array.from([...le([0x04034b50, 4]), ...shared, ...name]), data);
    directory.push(...le([0x02014b50, 4], [20, 2]), ...shared, ...le([0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), ...name);
    offset += 30 + name.length + data.length;
  }
  const count = Object.keys(files).length;
  chunks.push(Uint8Array.from([...directory, ...le([0x06054b50, 4], [0, 2], [0, 2], [count, 2], [count, 2], [directory.length, 4], [offset, 4], [0, 2])]));
  return chunks;
}

/** The Word file for the same payload printDocument() takes, as a Blob. */
export function buildDocx(payload) {
  const body = payload.kind === "cv" ? cvBody(payload.data || {}) : letterBody(payload);
  return new Blob(
    zip({
      "[Content_Types].xml": `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${PART}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${PART}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${PART}.numbering+xml"/></Types>`,
      "_rels/.rels": `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`,
      "word/document.xml": `${HEAD}<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1080" w:bottom="1000" w:left="1080" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`,
      "word/styles.xml": STYLES,
      "word/numbering.xml": NUMBERING,
      "word/_rels/document.xml.rels": `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/></Relationships>`,
    }),
    { type: `${PART}.document` },
  );
}

/** Saves the payload as a Word file, named like its PDF. */
export function downloadDocx(payload) {
  const url = URL.createObjectURL(buildDocx(payload));
  const link = document.createElement("a");
  link.href = url;
  link.download = payload.filename.replace(/\.pdf$/i, ".docx");
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
