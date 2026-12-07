# Mobile cases with Lynkeus

[Lynkeus](https://github.com/lynkeushq/lynkeus) hosts the mobile app in Node under jest, with no simulator, and runs the markdown cases in `mobile/cases/`. `./scripts/verify.sh` runs the cases that the branch's diff reaches.

## Run the cases

Run these commands from `mobile/`.

1. Build the web static data once, if `web/public/data/metadata.json` does not exist. `bun run cases` builds it for you, and the web build (`cd web && bun run build`) builds it too.
2. Run every case:

	```sh
	bun run cases cases/*.md
	```

3. Run one case:

	```sh
	bun run cases cases/word-card.md
	```

4. Run the cases that your branch reaches, as `verify.sh` does:

	```sh
	bunx lynkeus map build
	bun run cases $(bunx lynkeus case impact --files --base origin/main)
	```

`scripts/cases.sh` starts `cases/server.ts` on port 8130 (`CASES_PORT` moves it). The server serves `web/public/data` and answers `/capabilities` and `/articles`. Each case gets a fresh host. The token comes from `LYNKEUS_TOKEN`, then `.lynkeus/token`, then a random value. Do not commit the token.

To drive the app by hand, start a host and read the screen:

```sh
CASES_PORT=8130 bun cases/server.ts &
EXPO_PUBLIC_API_URL=http://127.0.0.1:8130 EXPO_PUBLIC_STATIC_DATA_BASE_URL=http://127.0.0.1:8130/data NODE_PATH=$PWD/node_modules bunx lynkeus headless start &
bunx lynkeus screen
```

## Write a case

1. Add a markdown file to `mobile/cases/`. The [Lynkeus case reference](https://github.com/lynkeushq/lynkeus/blob/main/docs/CASES.md) describes the format.
2. Start the case from a known screen with a deep link, such as `app.deeplink: "davar://verse"`. Cases share no state, but a deep link keeps a case independent of the screen that the app opens first.
3. Write route names with the `route:` prefix, such as `app.wait: "route:commentary"`. Expo Router routes are lowercase, and Lynkeus reads a bare lowercase word as text.
4. Find elements by `testID`. Add a `testID` prop only where a case needs one.
5. Run the case, then check coverage:

	```sh
	bunx lynkeus case coverage
	```

If you add, rename, or delete a file under `app/`, run `bun run cases:routes`. The `scripts/lynkeusRoutes.test.ts` test fails until `cases/routes.tsx` matches `app/`.

## How impact selection works

`lynkeus map build` reads `cases/routes.tsx` and writes the route graph to `.lynkeus/graph.json`. Lynkeus does not read Expo Router's `app/` folder, so `scripts/lynkeusRoutes.ts` declares each route file as a screen. Lynkeus ignores the graph in git and `verify.sh` rebuilds it.

`lynkeus case impact` takes the source files that changed against the base, follows their imports up to 4 levels to the screens, and prints the cases that touch those screens. A case touches a screen that it waits for, navigates to, or checks with `app.see: { route }`.

`verify.sh` runs every case when the diff changes `cases/`, `lynkeus.config.json`, `scripts/cases.sh`, `patches/`, `package.json`, or `bun.lock`. Otherwise it runs the impacted cases only. When no case is impacted, it runs none.

Changes under `shared/` do not reach any case, because the diff is taken relative to `mobile/`.

## What the headless host changes

`cases/headless.tsx` adapts the app to jest. None of it runs in the app.

- `lucide-react-native` loads its CommonJS build.
- `react-native-reanimated` stays real. `animations: "sync"` keeps Lynkeus from replacing it with an automock.
- `View` reports the window size to `onLayout` once on mount. The host computes layout but does not send `onLayout`, and the reader waits for a measured height.
- `expo-sqlite` has no native side, so offline state does not load.

`patches/lynkeus@0.7.6.patch` fixes two Lynkeus bugs. The change list is taken relative to `mobile/`, and coverage reads `route:` names.

`lynkeus-agent` is excluded from autolinking in `package.json`, so the native build does not change.
