// Public pages show a partly hidden number ("(347) 659-••••") so visitors know
// there is one to get; the full number is for signed-in users only
// (/api/contact-phones). Never send more than this to signed-out visitors.
export function maskPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = raw.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-••••`;
  return "•••-••••";
}
