# Design tools

Scripts for working on `design/davar.pen` without the Pencil app. They need Node 20+. The renderer also needs Chrome and the `playwright-core` and `lucide-static` packages on `NODE_PATH`.

## pen-render

Renders frames of a `.pen` file to PNG and writes a layout dump next to each image. The dump lists every node's box, font, color, gap and padding.

```sh
node design/tools/pen-render.mjs design/davar.pen <outDir> --match '<regex on frame name>' [--ids a,b] [--mode light|dark] [--scale 2] [--rtl]
```

- It approximates Pencil's flex layout with HTML and CSS in headless Chrome. A frame with no `layout` is a row, `vertical` is a column, and `none` is absolute. It supports `fill_container`, `fit_content`, refs with `descendants` overrides, and `$variables` per theme mode.
- A frame with `theme: {"mode": "dark"}` renders dark. `--mode` forces one mode for every frame.
- Set `CHROME` if Chrome is not at `/usr/bin/google-chrome`.
- It is a preview, not Pencil. If a frame looks wrong here, check it in Pencil before you change the design. Fix the renderer when it is the renderer that is wrong.

## pen-check

Validates a `.pen` file against its last committed version.

```sh
node design/tools/pen-check.mjs design/davar.pen [--base <git-rev>]
```

It fails on any of these:

- invalid JSON
- an id that is not 5 or 6 alphanumeric characters, or that appears twice
- a ref to a missing or non-reusable node
- a `descendants` key that is not an id inside the referenced component
- a property name that the base revision (default `HEAD`) never uses
- a literal color that the base revision never uses, or an unknown `$variable`
- a changed `version` or `themes`, or a changed or removed variable

Run it before every commit that touches a `.pen` file.

## qahal-v2-gen

Builds the `08b — Assemblies / Qahal · Redesign v2` section and its `v2` components from code. It is idempotent: each run removes what it wrote before and writes it again with the same ids.

```sh
node design/tools/qahal-v2-gen.mjs design/davar.pen
node design/tools/pen-check.mjs design/davar.pen
```

Edit the generator rather than the generated nodes. If the section is later edited by hand in Pencil, stop using the generator, because a rerun would overwrite those edits.

To regenerate the reference PNGs in `design/renders/qahal-v2/`, delete the folder, run `node design/tools/pen-render.mjs design/davar.pen design/renders/qahal-v2 --match '^DAVAR-ASSEMBLIES-[0-9A-Z]+ v2' --scale 1`, delete the `*.layout.txt`, `tokens.txt` and `index.json` files it writes, and update `index.md` if a frame was added or renamed.
