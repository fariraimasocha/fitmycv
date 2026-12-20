import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

// A one-column, text-only CV, the shape ATS parsers handle best. The standard
// PDF fonts are WinAnsi only, so characters outside Latin-1 are dropped rather
// than throwing the whole attachment away.
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const INK = rgb(0.1, 0.1, 0.1);
const MUTED = rgb(0.38, 0.38, 0.38);
const RULE = rgb(0.8, 0.8, 0.8);

const CHAR_MAP = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201A": "'",
  "\u201C": '"',
  "\u201D": '"',
  "\u2013": "-",
  "\u2014": "-",
  "\u2022": "-",
  "\u2026": "...",
  "\u00A0": " ",
  "\u2192": "->",
};

export function pdfSafe(value) {
  return String(value ?? "")
    .replace(/[\u2018\u2019\u201A\u201C\u201D\u2013\u2014\u2022\u2026\u00A0\u2192]/g, (c) => CHAR_MAP[c] ?? "")
    .replace(/[^\t\n\r\x20-\x7E\u00A0-\u00FF]/g, "");
}

function wrapText(text, font, size, width) {
  const lines = [];
  for (const paragraph of String(text ?? "").split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      // A single word wider than the column is split by characters.
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > width && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > width) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    if (line) lines.push(line);
  }
  return lines;
}

export async function buildCvPdf(cv = {}) {
  const doc = await PDFDocument.create();
  const [font, bold] = await Promise.all([
    doc.embedFont(StandardFonts.Helvetica),
    doc.embedFont(StandardFonts.HelveticaBold),
  ]);

  doc.setTitle(pdfSafe([cv.basics?.name, cv.basics?.label].filter(Boolean).join(" - ")) || "CV");
  if (cv.basics?.name) doc.setAuthor(pdfSafe(cv.basics.name));

  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const newPage = () => {
    page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN;
  };

  const ensure = (height) => {
    if (y - height < MARGIN) newPage();
  };

  const line = (text, { size = 9.5, useBold = false, color = INK, leading = 1.35, x = MARGIN, width = CONTENT_WIDTH, gap = 0 } = {}) => {
    const active = useBold ? bold : font;
    const lineHeight = size * leading;
    for (const piece of wrapText(pdfSafe(text), active, size, width)) {
      ensure(lineHeight);
      if (piece) page.drawText(piece, { x, y: y - size, size, font: active, color });
      y -= lineHeight;
    }
    y -= gap;
  };

  const space = (height) => {
    y -= height;
  };

  const rule = () => {
    ensure(6);
    page.drawLine({
      start: { x: MARGIN, y: y - 3 },
      end: { x: PAGE_WIDTH - MARGIN, y: y - 3 },
      thickness: 0.5,
      color: RULE,
    });
    y -= 10;
  };

  const section = (title) => {
    ensure(28);
    space(6);
    line(title.toUpperCase(), { size: 10, useBold: true });
    rule();
  };

  const basics = cv.basics ?? {};
  line(basics.name || "Your name", { size: 20, useBold: true, leading: 1.2 });
  if (basics.label) line(basics.label, { size: 11, color: MUTED });
  const contact = [basics.email, basics.phone, basics.location, ...(basics.profiles ?? []).map((p) => p?.url)]
    .filter(Boolean)
    .join("  |  ");
  if (contact) line(contact, { size: 9, color: MUTED, gap: 4 });

  if (basics.summary) {
    section("Summary");
    line(basics.summary, { gap: 2 });
  }

  const work = (cv.work ?? []).filter((w) => w?.position || w?.company);
  if (work.length) {
    section("Experience");
    work.forEach((role, index) => {
      ensure(40);
      line(role.position || role.title || "Role", { size: 10.5, useBold: true, leading: 1.25 });
      const dates = [role.startDate, role.endDate].filter(Boolean).join(" - ");
      const where = [role.company, role.location].filter(Boolean).join(", ");
      line([where, dates].filter(Boolean).join("  |  "), { size: 9, color: MUTED });
      const bullets = String(role.description ?? role.highlights?.join("\n") ?? "")
        .split(/\n+/)
        .map((b) => b.replace(/^[\s•*·-]+/, "").trim())
        .filter(Boolean);
      for (const bullet of bullets) line(`- ${bullet}`, { size: 9.5, x: MARGIN + 8, width: CONTENT_WIDTH - 8 });
      if (index < work.length - 1) space(6);
    });
  }

  const education = (cv.education ?? []).filter((e) => e?.institution);
  if (education.length) {
    section("Education");
    for (const entry of education) {
      ensure(24);
      line(entry.degree || entry.fieldOfStudy || entry.institution, { size: 10, useBold: true, leading: 1.25 });
      const detail = [entry.institution, [entry.startDate, entry.endDate].filter(Boolean).join(" - ")]
        .filter(Boolean)
        .join("  |  ");
      line(detail, { size: 9, color: MUTED, gap: 2 });
    }
  }

  const skills = (cv.skills ?? []).filter(Boolean);
  if (skills.length) {
    section("Skills");
    for (const group of skills) {
      const category = group.category || group.name || "";
      const names = group.skills || group.keywords || (typeof group === "string" ? [group] : []);
      if (!category && names.length === 0) continue;
      line(`${category ? `${category}: ` : ""}${names.join(", ")}`, { size: 9.5 });
    }
  }

  const certifications = (cv.certifications ?? []).filter((c) => c?.name);
  if (certifications.length) {
    section("Certifications");
    for (const cert of certifications) {
      line([cert.name, cert.issuer, cert.date].filter(Boolean).join("  |  "), { size: 9.5 });
    }
  }

  const references = (cv.references ?? []).filter((r) => r?.name);
  if (references.length) {
    section("References");
    for (const ref of references) {
      line([ref.name, ref.title, ref.company, ref.email, ref.phone].filter(Boolean).join("  |  "), { size: 9.5 });
    }
  }

  return doc.save();
}
