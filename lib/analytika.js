// Sends a paid EcoCash payment to Analytika, which shows it next to the Polar
// payments, credited to the visit that brought the buyer. Re-sending is safe:
// the transaction id keeps it one payment. No-op until both env vars are set.
export async function reportEcocashToAnalytika(payment, user) {
  const { ANALYTIKA_URL, ANALYTIKA_API_KEY } = process.env;
  if (!ANALYTIKA_URL || !ANALYTIKA_API_KEY) return false;
  const res = await fetch(new URL("/api/v1/payments", ANALYTIKA_URL), {
    method: "POST",
    headers: { authorization: `Bearer ${ANALYTIKA_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      transaction_id: `pesepay:${payment.referenceNumber}`,
      amount: payment.amount,
      currency: "USD",
      provider: "ecocash",
      timestamp: new Date(payment.paidAt ?? Date.now()).toISOString(),
      visitor_id: payment.analytikaVisitorId || undefined,
      session_id: payment.analytikaSessionId || undefined,
      email: user?.email,
      name: user?.name,
    }),
  });
  if (!res.ok) throw new Error(`Analytika ${res.status}: ${await res.text()}`);
  return true;
}
