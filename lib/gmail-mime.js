// RFC 5322 / MIME building for the Gmail send endpoint. Gmail wants the whole
// message base64url encoded in `raw`, so this stays a pure string builder that
// the check script can test without a browser or a server.

const CRLF = "\r\n";

function utf8Bytes(value) {
  return new TextEncoder().encode(String(value));
}

function bytesToBinary(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return binary;
}

export function base64(value) {
  return btoa(bytesToBinary(utf8Bytes(value)));
}

export function base64Bytes(bytes) {
  return btoa(bytesToBinary(bytes));
}

export function toBase64Url(value) {
  const bytes = typeof value === "string" ? utf8Bytes(value) : value;
  return btoa(bytesToBinary(bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function wrap76(value) {
  return String(value).replace(/.{1,76}/g, `$&${CRLF}`).trimEnd();
}

// RFC 2047 for any header with non-ASCII. CRLF is stripped first so a job
// title can never inject a second header.
export function encodeHeader(value) {
  const clean = String(value ?? "").replace(/[\r\n]+/g, " ").trim();
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${base64(clean)}?=`;
}

// ASCII-only filenames. The job title may be any language, but a MIME filename
// with raw UTF-8 confuses too many mail clients.
export function safeFilename(value, fallback = "file") {
  const ascii = String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return ascii || fallback;
}

function boundary(prefix) {
  return `${prefix}_${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
}

/**
 * A multipart/mixed message with a plain-text body and zero or more
 * attachments. `attachments` items are { filename, contentType, content }
 * where content is a Uint8Array or a base64 string.
 */
export function buildMimeMessage({ from, to, subject, text, attachments = [] }) {
  const mixed = boundary("mixed");
  const lines = [
    `From: ${encodeHeader(from)}`,
    `To: ${encodeHeader(to)}`,
    `Subject: ${encodeHeader(subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${mixed}"`,
    "",
    `--${mixed}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    wrap76(base64(text ?? "")),
  ];

  for (const attachment of attachments) {
    const encoded =
      typeof attachment.content === "string" ? attachment.content : base64Bytes(attachment.content ?? new Uint8Array());
    lines.push(
      `--${mixed}`,
      `Content-Type: ${attachment.contentType || "application/octet-stream"}; name="${safeFilename(attachment.filename)}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${safeFilename(attachment.filename)}"`,
      "",
      wrap76(encoded)
    );
  }

  lines.push(`--${mixed}--`, "");
  return lines.join(CRLF);
}
