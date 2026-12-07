import { readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const mobile = join(import.meta.dir, "..");
const appDir = join(mobile, "app");
const output = join(mobile, "cases", "routes.tsx");

const routeFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    return entry.name.endsWith(".tsx") && !entry.name.startsWith("_")
      ? [path]
      : [];
  });

const routes = routeFiles(appDir)
  .map((file) => {
    const path = relative(appDir, file).replace(/\.tsx$/, "");
    const name = path
      .split("/")
      .filter((segment) => !/^\(.*\)$/.test(segment))
      .join("/");
    const component = `Route${name
      .split(/[^A-Za-z0-9]+/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join("")}`;
    return { name, component, source: `@/app/${path}` };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

export const routesSource = (): string =>
  [
    'import type { ComponentType } from "react";',
    ...routes.map(
      ({ component, source }) => `import ${component} from "${source}";`,
    ),
    "",
    "const Stack = {",
    "  Screen: (_: { name: string; component: ComponentType }) => null,",
    "};",
    "",
    "export function LynkeusRoutes() {",
    "  return (",
    "    <>",
    ...routes.map(
      ({ name, component }) =>
        `      <Stack.Screen name="${name}" component={${component}} />`,
    ),
    "    </>",
    "  );",
    "}",
    "",
  ].join("\n");

if (import.meta.main) writeFileSync(output, routesSource());
