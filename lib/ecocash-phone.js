// EcoCash numbers: 077 or 078, written as 07..., 2637... or +2637...
export function normalizeEcocashPhone(input) {
  const digits = String(input ?? "").replace(/\D/g, "");
  const local = digits.startsWith("263") ? `0${digits.slice(3)}` : digits;
  return /^07[78]\d{7}$/.test(local) ? local : null;
}
