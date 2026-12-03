interface PagesEnv {
  API: Fetcher;
}

const PUBLIC_PATHS = new Set([
  '/api/health',
  '/api/catalog',
  '/api/shipping/quote',
  '/api/cart/quote',
]);

export const onRequest: PagesFunction<PagesEnv> = async ({ request, env }) => {
  const url = new URL(request.url);
  const path = url.pathname;
  const isPublic = PUBLIC_PATHS.has(path) || path.startsWith('/api/images/');

  if (!isPublic) {
    return new Response(JSON.stringify({ error: 'Não encontrado.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  return env.API.fetch(request);
};
