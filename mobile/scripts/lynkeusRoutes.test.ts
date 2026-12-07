import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { routesSource } from "./lynkeusRoutes";

test("cases/routes.tsx matches app/ (regenerate with bun run cases:routes)", () => {
  const committed = readFileSync(
    join(import.meta.dir, "..", "cases", "routes.tsx"),
    "utf8",
  );
  expect(committed).toBe(routesSource());
});
