// Public GitHub previews run without the owner-specific production integration.
export function api(request) {
  const path = new URL(request.url).pathname;
  if (path !== '/api/session' || request.method !== 'GET') {
    return new Response('Not found', { status: 404 });
  }
  return Response.json({
    status: 'waiting', sessionUrl: null, automaticUpdatesConfigured: false,
    checkingEnabled: false,
  }, { headers: { 'Cache-Control': 'no-store' } });
}
