import { execFileSync } from "node:child_process";
import { join } from "node:path";

const web = join(import.meta.dir, "../../web");
if (!(await Bun.file(join(web, "public/data/metadata.json")).exists())) {
  execFileSync(process.execPath, ["../scripts/generate-static-data/index.ts"], {
    cwd: web,
    stdio: "inherit",
  });
}

export const asset = (path: string) =>
  Bun.file(join(web, "public/data", path)).json();
