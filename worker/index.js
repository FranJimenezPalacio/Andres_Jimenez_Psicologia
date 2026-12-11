// @ts-nocheck

const SESSION_COOKIE = 'marketing_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const failedAttempts = new Map();

const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type', ...extra },
});

const marketingHeaders = (headers = {}) => ({
  'cache-control': 'no-store, private, max-age=0',
  'x-robots-tag': 'noindex, nofollow, noarchive',
  ...headers,
});

const base64Url = (value) => btoa(String.fromCharCode(...new Uint8Array(value)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const textBase64Url = (value) => base64Url(new TextEncoder().encode(value));

const timingSafeEqual = (a, b) => {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let result = left.length ^ right.length;
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    result |= (left[index % Math.max(left.length, 1)] || 0) ^ (right[index % Math.max(right.length, 1)] || 0);
  }
  return result === 0;
};

const hmac = async (secret, value) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return base64Url(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value)));
};

const sessionValue = async (secret) => {
  const expires = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `${expires}.${crypto.randomUUID()}`;
  return `${payload}.${await hmac(secret, payload)}`;
};

const hasSession = async (request, env) => {
  // The marketing panel is intentionally accessible without a login prompt.
  return true;
  /*
  try {
    const cookie = request.headers.get('cookie')?.split(';').map((item) => item.trim()).find((item) => item.startsWith(`${SESSION_COOKIE}=`));
    if (!cookie) return false;
    const value = decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1));
    const parts = value.split('.');
    if (parts.length !== 3 || !/^\d+$/.test(parts[0]) || Number(parts[0]) < Math.floor(Date.now() / 1000)) return false;
    return timingSafeEqual(parts[2], await hmac(env.MARKETING_PASSWORD, `${parts[0]}.${parts[1]}`));
  } catch {
    return false;
  }
  */
};

const sessionCookie = async (request, env) => {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${encodeURIComponent(await sessionValue(env.MARKETING_PASSWORD))}; Max-Age=${SESSION_TTL_SECONDS}; Path=/; HttpOnly; SameSite=Strict${secure}`;
};

const clearCookie = 'marketing_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict';

const clientKey = (request) => request.headers.get('CF-Connecting-IP') || request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';

const checkRate = (key) => {
  const now = Date.now();
  const current = failedAttempts.get(key) || { count: 0, resetAt: now + ATTEMPT_WINDOW_MS };
  if (current.resetAt <= now) return { count: 0, resetAt: now + ATTEMPT_WINDOW_MS };
  return current;
};

const recordFailure = (key) => {
  const current = checkRate(key);
  current.count += 1;
  failedAttempts.set(key, current);
  return current;
};

const requireConfig = (env) => {
  const missing = ['GA4_PROPERTY_ID', 'GA_SERVICE_ACCOUNT_EMAIL', 'GA_SERVICE_ACCOUNT_PRIVATE_KEY'].filter((name) => !env[name]);
  return missing;
};

const pemToBytes = (pem) => Uint8Array.from(atob(pem.replace(/\\n/g, '\n').replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s/g, '')), (char) => char.charCodeAt(0));

const serviceToken = async (env) => {
  const header = textBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const claim = textBase64Url(JSON.stringify({ iss: env.GA_SERVICE_ACCOUNT_EMAIL, scope: 'https://www.googleapis.com/auth/analytics.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const key = await crypto.subtle.importKey('pkcs8', pemToBytes(env.GA_SERVICE_ACCOUNT_PRIVATE_KEY), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = base64Url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claim}`)));
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claim}.${signature}` }) });
  if (!response.ok) throw new Error(`OAuth token error (${response.status})`);
  const body = await response.json();
  if (!body.access_token) throw new Error('OAuth response did not contain an access token');
  return body.access_token;
};

const runReport = async (env, body) => {
  const token = await serviceToken(env);
  const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(env.GA4_PROPERTY_ID)}:runReport`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`GA4 Data API error (${response.status})`);
  return response.json();
};

const runRealtime = async (env) => {
  const token = await serviceToken(env);
  const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(env.GA4_PROPERTY_ID)}:runRealtimeReport`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ metrics: [{ name: 'activeUsers' }] }),
  });
  if (!response.ok) throw new Error(`GA4 Realtime API error (${response.status})`);
  return response.json();
};

const dateRange = (startDate, endDate) => [{ startDate, endDate }];
const metricNames = ['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'engagedSessions', 'engagementRate'];
const rowValues = (row) => (row?.metricValues || []).map((item) => item.value);
const numberValue = (value) => Number(value || 0);

const summaryReport = (data) => {
  const values = rowValues(data.rows?.[0]);
  return Object.fromEntries(metricNames.map((name, index) => [name, name === 'engagementRate' ? numberValue(values[index]) * 100 : numberValue(values[index])]));
};

const dimensionRows = (data) => (data.rows || []).map((row) => ({
  dimensions: (row.dimensionValues || []).map((item) => item.value || '(not set)'),
  metrics: rowValues(row).map(numberValue),
}));

const redactPageQuery = (rows) => rows.map((row) => ({ ...row, dimensions: row.dimensions.map((value) => value.split('?')[0] || '/') }));

const query = (startDate, endDate, dimensions = [], metrics = [{ name: 'activeUsers' }], limit = 25, dimensionFilter) => ({
  dateRanges: dateRange(startDate, endDate), dimensions, metrics, limit: String(Math.min(limit, 100)), ...(dimensionFilter ? { dimensionFilter } : {}),
});

const reportFor = async (env, startDate, endDate) => {
  const [summary, trend, channels, sources, landingPages, pages, devices] = await Promise.all([
    runReport(env, query(startDate, endDate, [], metricNames.map((name) => ({ name })), 1)),
    runReport(env, query(startDate, endDate, [{ name: 'date' }], [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'screenPageViews' }], 100)),
    runReport(env, query(startDate, endDate, [{ name: 'sessionDefaultChannelGroup' }], [{ name: 'sessions' }, { name: 'activeUsers' }, { name: 'engagementRate' }], 25)),
    runReport(env, query(startDate, endDate, [{ name: 'sessionSourceMedium' }], [{ name: 'sessions' }, { name: 'activeUsers' }], 25)),
    runReport(env, query(startDate, endDate, [{ name: 'landingPagePlusQueryString' }], [{ name: 'sessions' }, { name: 'activeUsers' }], 25)),
    runReport(env, query(startDate, endDate, [{ name: 'pagePathPlusQueryString' }], [{ name: 'screenPageViews' }, { name: 'activeUsers' }], 25)),
    runReport(env, query(startDate, endDate, [{ name: 'deviceCategory' }], [{ name: 'activeUsers' }, { name: 'sessions' }], 10)),
  ]);
  const channelRows = dimensionRows(channels).map((row) => ({ ...row, metrics: [row.metrics[0] || 0, row.metrics[1] || 0, (row.metrics[2] || 0) * 100] }));
  return { summary: summaryReport(summary), trend: dimensionRows(trend), channels: channelRows, sources: dimensionRows(sources), landingPages: redactPageQuery(dimensionRows(landingPages)), pages: redactPageQuery(dimensionRows(pages)), devices: dimensionRows(devices) };
};

const calendarReport = async (env, startDate, endDate) => {
  const data = await runReport(env, query(startDate, endDate, [{ name: 'date' }, { name: 'sessionDefaultChannelGroup' }], [{ name: 'eventCount' }], 100, { filter: { fieldName: 'eventName', stringFilter: { matchType: 'EXACT', value: 'calendar_link_click' } } }));
  return dimensionRows(data);
};

const parseDates = (url) => {
  const startDate = url.searchParams.get('startDate');
  const endDate = url.searchParams.get('endDate');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || '') || !/^\d{4}-\d{2}-\d{2}$/.test(endDate || '') || startDate > endDate) return null;
  return { startDate, endDate };
};

const analyticsData = async (url, env) => {
  const dates = parseDates(url);
  if (!dates) return json({ error: 'El rango de fechas no es válido.' }, 400);
  const missing = requireConfig(env);
  if (missing.length) return json({ status: 'not_configured', missing, message: 'La conexión con Google Analytics todavía no está configurada.' }, 503);
  try {
    const length = Math.round((new Date(`${dates.endDate}T00:00:00Z`) - new Date(`${dates.startDate}T00:00:00Z`)) / 86400000) + 1;
    const previousEnd = new Date(`${dates.startDate}T00:00:00Z`); previousEnd.setUTCDate(previousEnd.getUTCDate() - 1);
    const previousStart = new Date(previousEnd); previousStart.setUTCDate(previousStart.getUTCDate() - length + 1);
    const iso = (date) => date.toISOString().slice(0, 10);
    const [current, previous, calendar, realtime] = await Promise.all([
      reportFor(env, dates.startDate, dates.endDate),
      reportFor(env, iso(previousStart), iso(previousEnd)),
      calendarReport(env, dates.startDate, dates.endDate),
      runRealtime(env).catch(() => null),
    ]);
    return json({ status: 'ok', period: dates, comparison: { startDate: iso(previousStart), endDate: iso(previousEnd) }, current, previous, calendar, realtime: realtime ? numberValue(realtime.rows?.[0]?.metricValues?.[0]?.value) : null, updatedAt: new Date().toISOString() });
  } catch (error) {
    return json({ status: 'error', message: 'No se pudieron cargar los datos de Google Analytics.', detail: error instanceof Error ? error.message : 'Unknown API error' }, 502);
  }
};

const serveMarketingShell = async (request, env) => {
  const response = await env.ASSETS.fetch(new Request(new URL('/marketing/', request.url), request));
  const headers = new Headers(response.headers); Object.entries(marketingHeaders()).forEach(([key, value]) => headers.set(key, value));
  return new Response(response.body, { status: response.status, headers });
};

const handleLogin = async (request, env) => {
  if (!env.MARKETING_PASSWORD) return json({ error: 'El acceso privado no está configurado.' }, 503);
  const key = clientKey(request); const attempt = checkRate(key);
  if (attempt.count >= MAX_ATTEMPTS) return json({ error: 'Demasiados intentos. Inténtalo más tarde.' }, 429, { 'retry-after': String(Math.ceil((attempt.resetAt - Date.now()) / 1000)) });
  let password = ''; try { const body = await request.json(); password = typeof body.password === 'string' ? body.password : ''; } catch { return json({ error: 'Solicitud no válida.' }, 400); }
  if (!timingSafeEqual(password, env.MARKETING_PASSWORD)) { const failed = recordFailure(key); return json({ error: failed.count >= MAX_ATTEMPTS ? 'Demasiados intentos. Inténtalo más tarde.' : 'La contraseña no es correcta.' }, failed.count >= MAX_ATTEMPTS ? 429 : 401); }
  failedAttempts.delete(key);
  return json({ ok: true }, 200, { 'set-cookie': await sessionCookie(request, env) });
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url); const path = url.pathname;
    if (request.method === 'OPTIONS' && path.startsWith('/api/marketing/')) return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type' } });
    if (path === '/api/marketing/login' && request.method === 'POST') return handleLogin(request, env);
    if (path === '/api/marketing/logout' && request.method === 'POST') return json({ ok: true }, 200, { 'set-cookie': clearCookie });
    if (path.startsWith('/api/marketing/')) {
      if (!(await hasSession(request, env))) return json({ error: 'Necesitas iniciar sesión.' }, 401);
      if (path === '/api/marketing/data' && request.method === 'GET') return analyticsData(url, env);
      if (path === '/api/marketing/session' && request.method === 'GET') return json({ authenticated: true });
      return json({ error: 'Endpoint no encontrado.' }, 404);
    }
    if (path === '/marketing' || path === '/marketing/' || path === '/marketing/index.html') return serveMarketingShell(request, env);
    if (path.startsWith('/marketing/')) return new Response('Not found', { status: 404, headers: marketingHeaders({ 'content-type': 'text/plain; charset=utf-8' }) });
    return env.ASSETS.fetch(request);
  },
};
