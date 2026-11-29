import React, { createContext, useContext, useState } from 'react';

interface TenantContextValue {
  tenantId: string;
  setTenantId: (tenantId: string) => void;
}

const DEFAULT_TENANT_ID = '00000000-0000-0000-0000-000000000001';

const TenantContext = createContext<TenantContextValue>({
  tenantId: DEFAULT_TENANT_ID,
  setTenantId: () => undefined,
});

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const [tenantId, setTenantId] = useState<string>(DEFAULT_TENANT_ID);
  return <TenantContext.Provider value={{ tenantId, setTenantId }}>{children}</TenantContext.Provider>;
}

export function useTenant() {
  return useContext(TenantContext);
}
