/**
 * Sign-up doesn't send a confirmation email, so a mistyped address would only
 * be found out when a password reset never arrives. This spots the common
 * typos and suggests the fix. It never blocks sign-up: it could be wrong.
 */
const COMMON = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com"];

/** Real providers one letter away from a common one. */
const REAL = new Set(["ymail.com", "email.com", "mail.com", "gmx.com", "yahoo.co", "hotmail.co"]);

/** True when b is a with one letter added, dropped, changed, or two neighbours swapped. */
function oneSlipApart(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const restA = a.slice(i);
  const restB = b.slice(i);
  if (a.length === b.length) {
    const swapped = restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2);
    return swapped || restA.slice(1) === restB.slice(1);
  }
  return a.length > b.length ? restA.slice(1) === restB : restA === restB.slice(1);
}

/** The address they probably meant, or null when it looks fine. */
export function suggestEmailFix(email: string): string | null {
  const match = /^([^\s@]+)@([^\s@]+)$/.exec(email.trim());
  if (!match) return null;
  const [, name, rawDomain] = match;
  const domain = rawDomain.toLowerCase();
  if (COMMON.includes(domain) || REAL.has(domain)) return null;

  const common = COMMON.find((known) => oneSlipApart(domain, known));
  if (common) return `${name}@${common}`;

  // ".con", ".cmo" and friends aren't real endings on any domain.
  const ending = /^(.+)\.(con|cmo|ocm|comm|vom|xom)$/.exec(domain);
  return ending ? `${name}@${ending[1]}.com` : null;
}
