export class Refused extends Error {
  readonly status: number;
  constructor(address: string, status: number) {
    super(`${address} answered ${status}`);
    this.status = status;
  }
}

/** A file or an answer about the planet. It is the same for everybody, and tells the server nothing about anybody. */
export async function bring(address: string, options: RequestInit = {}): Promise<Response> {
  const response = await fetch(address, options);
  if (!response.ok) throw new Refused(address, response.status);
  return response;
}
