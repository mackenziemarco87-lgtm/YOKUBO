export const invitationRoles = [
  { value: "member", label: "Staff" },
  { value: "admin", label: "Manager" },
  { value: "maintenance", label: "Maintenance" },
  { value: "executive_housekeeper", label: "Executive housekeeper" },
  { value: "reception", label: "Reception" },
] as const;
export function teamRoleLabel(role: string) {
  if (role === "owner") return "Owner";
  return invitationRoles.find(item => item.value === role)?.label ?? "Unknown role";
}
