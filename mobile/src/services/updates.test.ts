import { expect, mock, test } from "bun:test";
import {
  createUpdateService,
  offeredUpdateId,
  type UpdateSnapshot,
} from "./updates";

function setup({
  development = false,
  enabled = true,
  available = true,
  updateId = "update-a",
} = {}) {
  let time = 0;
  const snapshots: UpdateSnapshot[] = [];
  const client = {
    isEnabled: enabled,
    checkForUpdateAsync: mock(async () => ({
      isAvailable: available,
      isRollBackToEmbedded: false,
      manifest: available ? { id: updateId } : undefined,
    })),
    fetchUpdateAsync: mock(async () => ({
      isNew: true,
      isRollBackToEmbedded: false,
    })),
    reloadAsync: mock(async () => {}),
  };
  const service = createUpdateService(
    client,
    development,
    (snapshot) => snapshots.push(snapshot),
    () => time,
  );
  return {
    client,
    service,
    snapshots,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

test("an available update waits for Update, then downloads and reloads", async () => {
  const { client, service, snapshots, advance } = setup();
  const pending = service.checkAutomatically();
  advance(60_000);
  await Promise.all([pending, service.checkAutomatically(), service.check()]);
  expect(snapshots.map((item) => item.status)).toEqual([
    "checking",
    "available",
  ]);
  expect(snapshots.at(-1)?.updateId).toBe("update-a");
  expect(client.fetchUpdateAsync).not.toHaveBeenCalled();
  await service.apply();
  expect(client.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  expect(client.reloadAsync).toHaveBeenCalledTimes(1);
  expect(snapshots.map((item) => item.status)).toEqual([
    "checking",
    "available",
    "downloading",
    "ready",
  ]);
});

test("a skipped update id is not offered again, and a later id is", () => {
  expect(
    offeredUpdateId({ isAvailable: false, isRollBackToEmbedded: false }),
  ).toBeNull();
  expect(
    offeredUpdateId({ isAvailable: false, isRollBackToEmbedded: true }),
  ).toBe("embedded-rollback");
  expect(
    offeredUpdateId({
      isAvailable: true,
      isRollBackToEmbedded: false,
      manifest: { id: "update-b" },
    }),
  ).toBe("update-b");
});

test("automatic checks wait a minute, while manual checks bypass the interval", async () => {
  const { client, service, snapshots, advance } = setup({ available: false });
  await service.checkAutomatically();
  advance(59_999);
  await service.checkAutomatically();
  expect(snapshots.map((item) => item.status)).toEqual([
    "checking",
    "upToDate",
  ]);
  advance(1);
  await service.checkAutomatically();
  await service.check();
  expect(client.checkForUpdateAsync).toHaveBeenCalledTimes(3);
  expect(client.fetchUpdateAsync).not.toHaveBeenCalled();
});

test("an offline check stays silent", async () => {
  const { client, service, snapshots } = setup();
  await service.checkAutomatically(false);
  await service.check(false);
  expect(snapshots).toEqual([]);
  expect(client.checkForUpdateAsync).not.toHaveBeenCalled();
});

test("a native launch download stays ready even when a concurrent check finds nothing", async () => {
  const { service, snapshots } = setup({ available: false });
  const checking = service.checkAutomatically();
  service.markPending("update-a");
  await checking;
  expect(snapshots.map((item) => item.status)).toEqual(["checking", "ready"]);
  expect(snapshots.at(-1)?.updateId).toBe("update-a");
});

test("a fetch with no new update does not reload", async () => {
  const { service, client, snapshots } = setup();
  client.fetchUpdateAsync.mockResolvedValueOnce({
    isNew: false,
    isRollBackToEmbedded: false,
  });
  await service.check();
  await service.apply();
  expect(snapshots.map((item) => item.status)).toEqual([
    "checking",
    "available",
    "downloading",
    "upToDate",
  ]);
  expect(client.reloadAsync).not.toHaveBeenCalled();
});

test("check and download errors stay quiet and can be retried", async () => {
  const { service, client, snapshots } = setup();
  client.checkForUpdateAsync.mockRejectedValueOnce(new Error());
  await service.check();
  expect(snapshots.at(-1)?.status).toBe("error");
  client.fetchUpdateAsync.mockRejectedValueOnce(new Error());
  await service.check();
  expect(snapshots.at(-1)?.status).toBe("available");
  await service.apply();
  expect(snapshots.at(-1)?.status).toBe("available");
  await service.apply();
  expect(client.reloadAsync).toHaveBeenCalledTimes(1);
});

test("development and disabled builds ignore checks, pending updates and restart", async () => {
  for (const options of [{ development: true }, { enabled: false }]) {
    const { service, client, snapshots } = setup(options);
    await service.checkAutomatically();
    await service.check();
    service.markPending();
    await service.apply();
    await service.restart();
    expect(snapshots).toEqual([]);
    expect(client.checkForUpdateAsync).not.toHaveBeenCalled();
    expect(client.fetchUpdateAsync).not.toHaveBeenCalled();
    expect(client.reloadAsync).not.toHaveBeenCalled();
  }
});

test("a failed restart can be retried offline without checking again", async () => {
  const { service, client, snapshots } = setup();
  service.markPending("update-a");
  client.reloadAsync.mockRejectedValueOnce(new Error("reload failed"));
  await expect(service.restart()).rejects.toThrow("reload failed");
  expect(snapshots.at(-1)?.status).toBe("ready");
  await service.restart();
  expect(client.reloadAsync).toHaveBeenCalledTimes(2);
  expect(client.checkForUpdateAsync).not.toHaveBeenCalled();
});
