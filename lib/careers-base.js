// The address the public careers pages link to (14 Dec 2026). An agency's own page lives under
// /careers/a/<slug>; the first agency's is plain /careers. Links built with cb() keep a visitor — and Google —
// inside the agency they are looking at, instead of relying on the bc_pub cookie alone.
import { currentAgency, MAIN } from "@/lib/prisma";

export function cb(path = "") {
  const a = currentAgency();
  return (a === MAIN ? "/careers" : `/careers/a/${a}`) + path;
}
