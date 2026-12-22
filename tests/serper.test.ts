import { describe, expect, it } from 'vitest';
import { SerperClient, isGoogleRedirect } from '../src/search/serper';

const GOTO = 'https://www.google.com/goto?url=CAESabc&gsessionid=xyz';
const PROFILE_A = 'https://mx.linkedin.com/in/mariana-olvera-ruiz-4a1b22';
const PROFILE_B = 'https://mx.linkedin.com/in/b-perfil';
const PARAMS = { query: 'q', gl: 'mx', hl: 'es' };

const searchResponse = {
  organic: [
    { title: 'A - Drilling Engineer', link: PROFILE_A, snippet: 's1', position: 1 },
    { title: 'B - Drilling Engineer', link: GOTO, snippet: 's2', position: 2 },
    { title: 'sin link' },
  ],
};
const resolvedResponse = {
  organic: [searchResponse.organic[0], { ...searchResponse.organic[1], link: PROFILE_B }],
};

/** fetch falso: responde /search con `search` y /resolve con la cola `resolve`, y anota las llamadas. */
function fakeSerper(search: unknown, resolve: Array<unknown | Error> = []) {
  const calls: Array<{ url: string; body: unknown; headers: Record<string, string> }> = [];
  const fetchFn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init?.body)), headers: init?.headers as Record<string, string> });
    if (url.endsWith('/search')) return Response.json(search);
    const next = resolve.shift();
    if (next instanceof Error) throw next;
    return Response.json(next);
  }) as typeof fetch;
  const waits: number[] = [];
  const client = new SerperClient('clave-de-prueba', fetchFn, async (ms) => void waits.push(ms));
  return { client, calls, waits };
}

describe('isGoogleRedirect', () => {
  it('reconoce los links de redirección de Google y nada más', () => {
    expect(isGoogleRedirect(GOTO)).toBe(true);
    expect(isGoogleRedirect('https://google.com/goto?url=x')).toBe(true);
    expect(isGoogleRedirect(PROFILE_A)).toBe(false);
    expect(isGoogleRedirect('https://www.google.com/search?q=goto')).toBe(false);
  });
});

describe('SerperClient', () => {
  it('manda la clave y la query; sin redirecciones no llama a /resolve', async () => {
    const { client, calls } = fakeSerper({ organic: [searchResponse.organic[0]] });
    const out = await client.search(PARAMS);

    expect(out.map((r) => r.link)).toEqual([PROFILE_A]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.headers['X-API-KEY']).toBe('clave-de-prueba');
    expect(calls[0]?.body).toEqual({ q: 'q', gl: 'mx', hl: 'es', num: 10 });
  });

  it('resuelve las redirecciones con /resolve de Serper, mandándole la respuesta original', async () => {
    const { client, calls } = fakeSerper(searchResponse, [resolvedResponse]);
    const out = await client.search(PARAMS);

    expect(out.map((r) => r.link)).toEqual([PROFILE_A, PROFILE_B]);
    expect(calls.map((c) => c.url)).toEqual([
      'https://google.serper.dev/search',
      'https://google.serper.dev/resolve',
    ]);
    expect(calls[1]?.body).toEqual(searchResponse);
    expect(calls.every((c) => c.url.startsWith('https://google.serper.dev/'))).toBe(true);
  });

  it('si Serper pide esperar, espera (con tope) y reintenta una vez', async () => {
    const { client, calls, waits } = fakeSerper(searchResponse, [{ retryAfter: 300 }, resolvedResponse]);
    const out = await client.search(PARAMS);

    expect(waits).toEqual([45_000]);
    expect(calls).toHaveLength(3);
    expect(out.map((r) => r.link)).toEqual([PROFILE_A, PROFILE_B]);
  });

  it('si /resolve falla, devuelve los resultados con el link sin resolver en vez de tirar la búsqueda', async () => {
    const { client } = fakeSerper(searchResponse, [new Error('timeout')]);
    const out = await client.search(PARAMS);

    expect(out.map((r) => r.link)).toEqual([PROFILE_A, GOTO]);
  });

  it('muestra el error de Serper tal cual', async () => {
    const fetchFn = (async () => new Response('Unauthorized.', { status: 403 })) as typeof fetch;
    await expect(new SerperClient('x', fetchFn).search(PARAMS)).rejects.toThrow(
      'Serper respondió 403: Unauthorized.',
    );
  });
});
