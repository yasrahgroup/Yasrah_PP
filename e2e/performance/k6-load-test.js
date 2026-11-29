import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '15s', target: 10 },
    { duration: '30s', target: 25 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<1000', 'p(99)<2000'],
  },
};

const BASE_URL = __ENV.E2E_API_URL || 'http://127.0.0.1:8001';
const USERNAME = __ENV.E2E_USERNAME || 'companyadmin';
const PASSWORD = __ENV.E2E_PASSWORD || 'password123';

export function setup() {
  const res = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ username: USERNAME, password: PASSWORD, device_id: 'k6-load' }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  check(res, { 'login succeeded': (r) => r.status === 200 });
  return { token: res.json('access_token') };
}

export default function (data) {
  const headers = {
    Authorization: `Bearer ${data.token}`,
    'Content-Type': 'application/json',
  };

  const dash = http.get(`${BASE_URL}/api/v1/dashboard/summary`, { headers });
  check(dash, { 'dashboard 200/404': (r) => r.status === 200 || r.status === 404 });

  const customers = http.get(`${BASE_URL}/api/v1/customers`, { headers });
  check(customers, { 'customers 200': (r) => r.status === 200 });

  const materials = http.get(`${BASE_URL}/api/v1/raw-materials`, { headers });
  check(materials, { 'raw-materials 200': (r) => r.status === 200 });

  const jobCards = http.get(`${BASE_URL}/api/v1/job-cards`, { headers });
  check(jobCards, { 'job-cards 200': (r) => r.status === 200 });

  sleep(1);
}
