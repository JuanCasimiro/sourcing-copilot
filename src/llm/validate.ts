// Validadores mínimos para la salida del LLM. El schema estricto ya la restringe en OpenAI;
// esto cubre a los proveedores que lo aplican a medias.

export class LlmOutputError extends Error {}

export function asObject(value: unknown, where: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new LlmOutputError(`${where}: se esperaba un objeto`);
  }
  return value as Record<string, unknown>;
}

export function str(obj: Record<string, unknown>, key: string): string {
  const v = obj[key];
  if (typeof v !== 'string') throw new LlmOutputError(`${key}: se esperaba texto`);
  return v.trim();
}

export function bool(obj: Record<string, unknown>, key: string): boolean {
  const v = obj[key];
  if (typeof v !== 'boolean') throw new LlmOutputError(`${key}: se esperaba true o false`);
  return v;
}

export function strArray(obj: Record<string, unknown>, key: string): string[] {
  const v = obj[key];
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) {
    throw new LlmOutputError(`${key}: se esperaba una lista de textos`);
  }
  return (v as string[]).map((x) => x.trim()).filter(Boolean);
}

export function oneOf<T extends string>(
  obj: Record<string, unknown>,
  key: string,
  options: readonly T[],
): T {
  const v = obj[key];
  if (typeof v !== 'string' || !options.includes(v as T)) {
    throw new LlmOutputError(`${key}: se esperaba uno de ${options.join(', ')}`);
  }
  return v as T;
}

/** Schema estricto de un objeto: todas las propiedades obligatorias, ninguna extra. */
export function strictObject(properties: Record<string, unknown>): Record<string, unknown> {
  return {
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

export const stringList = { type: 'array', items: { type: 'string' } };
