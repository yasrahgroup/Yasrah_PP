let seq = 1;

export function uniqueSuffix(prefix = 'E2E'): string {
  const ts = Date.now().toString(36).toUpperCase();
  const n = (seq++).toString().padStart(3, '0');
  return `${prefix}-${ts}-${n}`;
}

export function buildCustomerPayload(prefix = 'CUST') {
  const code = uniqueSuffix(prefix);
  return {
    code,
    name: `E2E Glass Customer ${code}`,
    contact_name: 'Tariq Test',
    phone: '+971501234567',
    email: `${code.toLowerCase()}@example.test`,
    address: 'Al Quoz Industrial Area 3, Dubai',
    credit_limit: 250000,
  };
}

export function buildLeadPayload(prefix = 'LEAD') {
  const code = uniqueSuffix(prefix);
  return {
    company_name: `E2E Facade Co ${code}`,
    contact_name: `Contact ${code}`,
    email: `${code.toLowerCase()}@lead.test`,
    phone: '+971509876543',
    source: 'DIRECT',
    estimated_value: 85000,
    notes: 'Automated E2E lead',
  };
}
