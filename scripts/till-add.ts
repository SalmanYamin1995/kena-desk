// npm run till:add T1
import { pgDb } from "@/server/db";
import { addTill } from "@/server/tills";

async function main() {
  const url = process.env.DATABASE_URL;
  const code = process.argv[2];
  if (!url || !code) throw new Error("Usage: npm run till:add <CODE>, with DATABASE_URL set.");
  const key = await addTill(pgDb(url), code);
  console.log(`Key for till ${code} (shown once):\n\n  ${key}\n`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error.message);
    process.exit(1);
  },
);
