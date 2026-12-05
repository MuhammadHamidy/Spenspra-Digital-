import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Gauge, Rate, Trend } from 'k6/metrics';

const SSO_BASE_URL = (__ENV.SSO_BASE_URL || 'http://127.0.0.1:18080/api').replace(/\/+$/, '');
const CLASSES_BASE_URL = (__ENV.CLASSES_BASE_URL || SSO_BASE_URL).replace(/\/+$/, '');
const TEST_USERNAME = __ENV.TEST_USERNAME || 'siswa_loadtest';
const TEST_PASSWORD = __ENV.TEST_PASSWORD || 'password123';
const VUS = Number(__ENV.VUS || 1000);
const STAGGER_SEC = Number(__ENV.STAGGER_SEC || 15);
const MAX_POLLS = Number(__ENV.MAX_POLLS || 90);

const queueWaitMs = new Trend('queue_wait_ms', true);
const queueWaitedStudents = new Counter('queue_waited_students');
const queuePollsTotal = new Counter('queue_polls_total');
const queueMaxPosition = new Gauge('queue_max_position');

const loginHttpMs = new Trend('login_http_ms', true);
const e2eLoginMs = new Trend('e2e_login_ms', true);
const loginSuccessRate = new Rate('login_success_rate');

const classesFetchMs = new Trend('classes_fetch_ms', true);
const classesCacheHits = new Counter('classes_cache_hits');
const classesSuccessRate = new Rate('classes_success_rate');

export const options = {
  scenarios: {
    exam_rush_1000: {
      executor: 'per-vu-iterations',
      vus: VUS,
      iterations: 1,
      maxDuration: '5m',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    login_success_rate: ['rate>0.99'],
    classes_success_rate: ['rate>0.99'],
    classes_fetch_ms: ['p(95)<200'],
  },
};

function parseJsonSafe(res) {
  try {
    return res.json();
  } catch {
    return null;
  }
}

export default function () {
  if (STAGGER_SEC > 0) {
    sleep(Math.random() * STAGGER_SEC);
  }

  const jsonHeaders = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const tStart = Date.now();

  // 1. Masuk antrean virtual login
  const enterRes = http.post(
    `${SSO_BASE_URL}/auth/queue/enter`,
    JSON.stringify({ ticket_id: '' }),
    { headers: jsonHeaders, timeout: '15s', tags: { name: 'queue_enter' } }
  );

  const enterData = parseJsonSafe(enterRes)?.data || {};
  const ticketId = enterData.ticket_id || '';
  let status = enterData.status || 'ready';
  let pollAfterMs = Number(enterData.poll_after_ms || 2000);
  const initialPos = Number(enterData.position || 0);

  if (status === 'waiting') {
    queueWaitedStudents.add(1);
    queueMaxPosition.add(initialPos);
  }

  // 2. Polling status antrean sampai giliran tiba ("ready")
  const tQueueStart = Date.now();
  let polls = 0;
  while (status === 'waiting' && polls < MAX_POLLS && ticketId) {
    polls += 1;
    queuePollsTotal.add(1);
    sleep(pollAfterMs / 1000 + Math.random() * 0.4);

    const statusRes = http.get(
      `${SSO_BASE_URL}/auth/queue/status?ticket=${encodeURIComponent(ticketId)}`,
      { headers: { Accept: 'application/json' }, timeout: '15s', tags: { name: 'queue_status' } }
    );
    const stData = parseJsonSafe(statusRes)?.data || {};
    status = stData.status || 'ready';
    if (stData.poll_after_ms) {
      pollAfterMs = Number(stData.poll_after_ms);
    }
  }
  queueWaitMs.add(Date.now() - tQueueStart);

  // 3. Submit login (dengan retry jitter ringan jika terkena 429/502/503/504 sementara)
  const loginHeaders = {
    ...jsonHeaders,
    ...(ticketId ? { 'X-Queue-Ticket': ticketId } : {}),
  };

  let loginRes = null;
  let token = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    loginRes = http.post(
      `${SSO_BASE_URL}/auth/login`,
      JSON.stringify({ username: TEST_USERNAME, password: TEST_PASSWORD }),
      { headers: loginHeaders, timeout: '120s', tags: { name: 'auth_login' } }
    );
    const body = parseJsonSafe(loginRes);
    token = body?.data?.token || '';
    if (loginRes.status === 200 && token) {
      break;
    }
    const transient = [429, 502, 503, 504].includes(loginRes.status);
    if (!transient || attempt === 3) {
      break;
    }
    sleep(2.5 + Math.random() * 2.0);
  }

  if (loginRes) {
    loginHttpMs.add(loginRes.timings.duration);
  }
  e2eLoginMs.add(Date.now() - tStart);

  const loginOk = check(loginRes, {
    'login status 200 & token issued': (r) => Boolean(r && r.status === 200 && token),
  });
  loginSuccessRate.add(loginOk ? 1 : 0);

  // 4. Setelah login sukses, akses halaman /ujian yang memanggil /api/school/classes
  if (loginOk && token) {
    const clsRes = http.get(`${CLASSES_BASE_URL}/school/classes`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      timeout: '15s',
      tags: { name: 'school_classes' },
    });

    classesFetchMs.add(clsRes.timings.duration);
    const cacheHeader = clsRes.headers['X-Classes-Cache'] || clsRes.headers['x-classes-cache'] || '';
    if (String(cacheHeader).toUpperCase() === 'HIT') {
      classesCacheHits.add(1);
    }

    const clsOk = check(clsRes, {
      'classes status 200': (r) => r.status === 200,
    });
    classesSuccessRate.add(clsOk ? 1 : 0);
  } else {
    classesSuccessRate.add(0);
  }
}
