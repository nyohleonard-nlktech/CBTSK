import type { Role } from "@/lib/data/types";

/** Where each person works, most responsible role first. */
export const workplaces: { path: `/${string}`; label: string; roles: Role[] }[] = [
  { path: "/admin/applications", label: "Office", roles: ["registrar", "finance", "admin"] },
  { path: "/teach", label: "Teaching", roles: ["lecturer"] },
  { path: "/student", label: "Student account", roles: ["student"] },
];

/** The page a person sees after signing in. Anyone without another role is applying. */
export function homeFor(roles: string[]): `/${string}` {
  return workplaces.find((place) => place.roles.some((role) => roles.includes(role)))?.path ?? "/apply/dashboard";
}
