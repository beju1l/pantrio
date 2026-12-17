import PG from "embedded-postgres";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { createServer } from "node:net";
const exe =
  process.env.PANTRIO_BIN ||
  resolve(
    "backend/target/release/pantrio" +
      (process.platform === "win32" ? ".exe" : ""),
  );
if (!existsSync(exe) || !existsSync("frontend/dist/index.html"))
  throw Error("Bitte Backend und Frontend zuerst bauen. Siehe README.md.");
for (const port of [8788, 55439]) {
  await new Promise((ok, fail) => {
    const probe = createServer();
    probe.on("error", () =>
      fail(Error("Port " + port + " belegt. Läuft Pantrio bereits?")),
    );
    probe.listen(port, "127.0.0.1", () => probe.close(ok));
  });
}
mkdirSync(".local", { recursive: true });
const key = ".local/key";
if (!existsSync(key))
  writeFileSync(key, randomBytes(24).toString("hex"), { mode: 0o600 });
const password = readFileSync(key, "utf8").trim();
const pg = new PG({
  databaseDir: resolve(".local/db"),
  user: "postgres",
  password,
  port: 55439,
  persistent: true,
  postgresFlags: ["-h", "127.0.0.1"],
});
if (!existsSync(".local/db/PG_VERSION")) await pg.initialise();
await pg.start();
try {
  const app = spawn(exe, [], {
    stdio: "inherit",
    env: {
      ...process.env,
      BIND: "127.0.0.1:8788",
      DATABASE_URL:
        "postgres://postgres:" + password + "@127.0.0.1:55439/postgres",
    },
  });
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => app.kill());
  process.exitCode = await new Promise((ok, fail) => {
    app.once("error", fail);
    app.once("exit", (code) => ok(code ?? 0));
  });
} finally {
  await pg.stop();
}
