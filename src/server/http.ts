import { type Db, pgDb } from "./db";
import { AuthError, authenticate } from "./tills";

export class BadRequest extends Error {}

let shared: Db | null = null;

export function getDb(): Db {
  const url = process.env.DATABASE_URL;
  if (url) return (shared ??= pgDb(url));
  const unset = () => Promise.reject(new Error("DATABASE_URL is not set."));
  return { query: unset, tx: unset };
}

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Checks the till's key, runs the route and turns failures into statuses the till understands. */
export async function handle(db: Db, request: Request, run: (till: string) => Promise<unknown>): Promise<Response> {
  try {
    const key = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (!key) throw new AuthError(401, "Till key missing.");
    return reply(await run(await authenticate(db, key, request.headers.get("x-device-id") ?? "")));
  } catch (error) {
    if (error instanceof AuthError) return reply({ error: error.message }, error.status);
    if (error instanceof BadRequest) return reply({ error: error.message }, 400);
    console.error(error);
    return reply({ error: "The database is not available." }, 503);
  }
}
