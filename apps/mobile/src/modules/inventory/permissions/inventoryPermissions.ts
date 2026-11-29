export const INVENTORY_VIEW_ROLES = ['ADMIN', 'MANAGER', 'OPERATOR', 'PACKING', 'AUDITOR'] as const;
export const INVENTORY_WRITE_ROLES = ['ADMIN', 'MANAGER', 'PACKING'] as const;

export function canViewInventory(role: string | undefined): boolean {
  if (!role) return false;
  return (INVENTORY_VIEW_ROLES as readonly string[]).includes(role.toUpperCase());
}

export function canManageInventory(role: string | undefined): boolean {
  if (!role) return false;
  return (INVENTORY_WRITE_ROLES as readonly string[]).includes(role.toUpperCase());
}
