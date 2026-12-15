export function whatsappHref(phone: string): string | null {
  const trimmed = phone.trim();
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  // WhatsApp requires an international number. The app's guided signup asks
  // for +20 numbers, but Egyptian mobile numbers are often entered locally.
  if (/^01\d{9}$/.test(digits)) {
    digits = `20${digits.slice(1)}`;
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (!trimmed.startsWith('+') && !/^20\d+$/.test(digits)) {
    // A country code cannot be inferred safely for other local numbers.
    return null;
  }

  if (digits.length < 7 || digits.length > 15) return null;
  return `https://wa.me/${digits}`;
}
