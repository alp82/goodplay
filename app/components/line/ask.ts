/** Asks the catalog. The wish stands in the address, as in that of the page, and the server's log leaves it out. */
export async function askCatalog<Answer>(address: string): Promise<Answer> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`The catalog answered ${response.status}`);
  return (await response.json()) as Answer;
}
