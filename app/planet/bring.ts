/** A file or an answer about the planet. It is the same for everybody, and tells the server nothing about anybody. */
export async function bring(address: string, signal: AbortSignal | null = null): Promise<Response> {
  const response = await fetch(address, { signal });
  if (!response.ok) throw new Error(`${address} answered ${response.status}`);
  return response;
}
