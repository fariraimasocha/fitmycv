import mongoose from "mongoose";
import getMongoClient from "@/lib/mongodb-client";

// The Gmail link is a second Google account row, provider "google-gmail",
// written by the Auth.js MongoDB adapter when the user consents to the Gmail
// scopes. This module is the only code that reads or refreshes those tokens.
// They never leave the server.
const PROVIDER = "google-gmail";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export class GmailError extends Error {
  constructor(message, { code = "GMAIL_ERROR", status = 500 } = {}) {
    super(message);
    this.name = "GmailError";
    this.code = code;
    this.status = status;
  }
}

const reconnect = () =>
  new GmailError("Gmail access expired. Disconnect Gmail on the Autopilot page, then connect it again.", {
    code: "GMAIL_RECONNECT",
    status: 409,
  });

function userIdValue(userId) {
  const raw = String(userId);
  return mongoose.isValidObjectId(raw) ? new mongoose.Types.ObjectId(raw) : raw;
}

async function accounts() {
  const client = await getMongoClient();
  return client.db().collection("accounts");
}

export async function getGmailAccount(userId) {
  const col = await accounts();
  return col.findOne({ userId: userIdValue(userId), provider: PROVIDER });
}

function scopesOf(account) {
  return new Set(String(account?.scope ?? "").split(/\s+/).filter(Boolean));
}

export async function getGmailConnection(userId) {
  const account = await getGmailAccount(userId);
  if (!account) return { connected: false, canRead: false, canSend: false };
  const scopes = scopesOf(account);
  const full = scopes.has("https://mail.google.com/");
  return {
    connected: true,
    canRead: full || scopes.has("https://www.googleapis.com/auth/gmail.readonly"),
    canSend: full || scopes.has("https://www.googleapis.com/auth/gmail.send"),
  };
}

async function accessToken(account) {
  const expiresAt = Number(account.expires_at ?? 0);
  if (account.access_token && (!expiresAt || expiresAt * 1000 > Date.now() + 60_000)) {
    return account.access_token;
  }
  if (!account.refresh_token) throw reconnect();

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      refresh_token: account.refresh_token,
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const failure = await res.json().catch(() => ({}));
    console.error("Gmail token refresh failed:", failure.error ?? res.status);
    throw reconnect();
  }
  const data = await res.json().catch(() => ({}));
  if (!data.access_token) {
    console.error("Gmail token refresh returned no access token");
    throw reconnect();
  }

  const col = await accounts();
  await col.updateOne(
    { _id: account._id },
    {
      $set: {
        access_token: data.access_token,
        expires_at: Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600),
        ...(data.scope ? { scope: data.scope } : {}),
      },
    }
  );
  return data.access_token;
}

async function gmailRequest(userId, path, init = {}) {
  const account = await getGmailAccount(userId);
  if (!account) throw reconnect();
  const token = await accessToken(account);

  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(20_000),
  });

  if (res.status === 401 || res.status === 403) throw reconnect();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("Gmail API error:", res.status, data.error?.message);
    throw new GmailError("Gmail didn't accept that request. Try again.", {
      status: 502,
    });
  }
  return data;
}

export async function getGmailProfile(userId) {
  const data = await gmailRequest(userId, "/profile");
  return { email: data.emailAddress ?? null };
}

export async function listGmailMessages(userId, { q, maxResults = 10 }) {
  const params = new URLSearchParams({ maxResults: String(maxResults) });
  if (q) params.set("q", q);
  const data = await gmailRequest(userId, `/messages?${params}`);
  return data.messages ?? [];
}

// format=metadata keeps the body off the wire. The classifier only needs the
// headers and the snippet.
export async function getGmailMetadata(userId, id) {
  const params = new URLSearchParams({ format: "metadata" });
  for (const name of ["Subject", "From", "Date"]) params.append("metadataHeaders", name);
  return gmailRequest(userId, `/messages/${encodeURIComponent(id)}?${params}`);
}

export async function sendGmailMessage(userId, raw) {
  const data = await gmailRequest(userId, "/messages/send", {
    method: "POST",
    body: JSON.stringify({ raw }),
  });
  return { id: data.id ?? "", threadId: data.threadId ?? "" };
}

export async function disconnectGmail(userId) {
  const account = await getGmailAccount(userId);
  if (!account) return false;
  const token = account.refresh_token || account.access_token;
  if (token) {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(10_000),
    })
      .then((res) => {
        if (!res.ok) console.warn("Gmail revoke returned", res.status);
      })
      .catch(() => {});
  }
  const col = await accounts();
  await col.deleteOne({ _id: account._id });
  return true;
}
