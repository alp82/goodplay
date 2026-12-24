import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { connect, withDatabase } from "../../../core/db/client.ts";
import { addressOfSite, copyMadeUpCatalog } from "../../support/made-up.ts";
import { madeUpPlanet } from "../../support/planet.ts";
import { TEST_SERVER } from "../../support/server.ts";
import { pictureFor } from "./pictures.ts";

/** What a site with a planet needs beside a site without one. */
export interface PlanetSite {
  database: string;
  url: string;
  /** What its server is told. */
  settings: Record<string, string>;
  clear: () => void;
}

/** A catalog with so many games that they make a planet. Their covers come from here and not from IGDB, because the server itself packs them into sheets. */
export async function preparePlanet(): Promise<PlanetSite> {
  const folder = mkdtempSync(join(tmpdir(), "goodplay-planet-"));
  const pictures = createServer((request, response) => {
    const svg = pictureFor(`/cover_big/${request.url!.split("/").at(-1)!}`);
    if (!svg) return void response.writeHead(404).end();
    void sharp(Buffer.from(svg)).jpeg().toBuffer().then((bytes) => response.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": bytes.length }).end(bytes));
  });
  await new Promise<void>((resolve) => void pictures.listen(0, "127.0.0.1", resolve));
  const database = await copyMadeUpCatalog(TEST_SERVER);
  const sql = connect(withDatabase(TEST_SERVER, database), { max: 2 });
  await madeUpPlanet(sql);
  const url = await addressOfSite(sql);
  await sql.end();
  const { port } = pictures.address() as AddressInfo;
  const settings = { GOODPLAY_PLANET: join(folder, "planet"), GOODPLAY_PICTURES: join(folder, "pictures"), GOODPLAY_PICTURES_FROM: `http://127.0.0.1:${port}` };
  return { database, url, settings, clear: () => rmSync(folder, { recursive: true, force: true }) };
}

/** What the server says once it has packed all covers and put the games of each word in order, so that every test sees the same planets. */
export const ITS_PLANETS_ARE_MADE = /^(?=[\s\S]*sheets are new)(?=[\s\S]*words are in order)/;
