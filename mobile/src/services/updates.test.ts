import { expect, mock, test } from "bun:test";
import { createUpdateService, type UpdateStatus } from "./updates";

function setup({ development = false, enabled = true, available = true } = {}) {
  let time = 0;
  const statuses: UpdateStatus[] = [];
  const client = {
    isEnabled: enabled,
    checkForUpdateAsync: mock(async () => ({
      isAvailable: available,
      isRollBackToEmbedded: false,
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
    (status) => statuses.push(status),
    () => time,
  );
  return {
    client,
    service,
    statuses,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

test("an available update downloads once and waits for an explicit restart", async () => {
  const { client, service, statuses, advance } = setup();
  const pending = service.checkAutomatically();
  advance(60_000);
  await Promise.all([pending, service.checkAutomatically(), service.check()]);
  expect(statuses).toEqual(["checking", "downloading", "ready"]);
  await service.check();
  expect(client.checkForUpdateAsync).toHaveBeenCalledTimes(1);
  expect(client.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  expect(client.reloadAsync).not.toHaveBeenCalled();
  await service.restart();
  expect(client.reloadAsync).toHaveBeenCalledTimes(1);
});

test("automatic checks wait a minute, while manual checks bypass the interval", async () => {
  const { client, service, statuses, advance } = setup({ available: false });
  await service.checkAutomatically();
  advance(59_999);
  await service.checkAutomatically();
  expect(statuses).toEqual(["checking", "upToDate"]);
  advance(1);
  await service.checkAutomatically();
  await service.check();
  expect(client.checkForUpdateAsync).toHaveBeenCalledTimes(3);
  expect(client.fetchUpdateAsync).not.toHaveBeenCalled();
});

test("a native launch download stays ready even when a concurrent check finds nothing", async () => {
  const { service, statuses } = setup({ available: false });
  const checking = service.checkAutomatically();
  service.markPending();
  await checking;
  expect(statuses).toEqual(["checking", "ready"]);
});

test("a fetch with no new update does not offer restart", async () => {
  const { service, client, statuses } = setup();
  client.fetchUpdateAsync.mockResolvedValueOnce({
    isNew: false,
    isRollBackToEmbedded: false,
  });
  await service.check();
  await service.restart();
  expect(statuses).toEqual(["checking", "downloading", "upToDate"]);
  expect(client.reloadAsync).not.toHaveBeenCalled();
});

test("check and download errors allow a manual retry", async () => {
  const { service, client, statuses } = setup();
  client.checkForUpdateAsync.mockRejectedValueOnce(new Error());
  client.fetchUpdateAsync.mockRejectedValueOnce(new Error());
  await service.check();
  expect(statuses.at(-1)).toBe("error");
  await service.check();
  expect(statuses.at(-1)).toBe("error");
  await service.check();
  expect(statuses.at(-1)).toBe("ready");
});

test("development and disabled builds ignore checks, pending updates and restart", async () => {
  for (const options of [{ development: true }, { enabled: false }]) {
    const { service, client, statuses } = setup(options);
    await service.checkAutomatically();
    await service.check();
    service.markPending();
    await service.restart();
    expect(statuses).toEqual([]);
    expect(client.checkForUpdateAsync).not.toHaveBeenCalled();
    expect(client.fetchUpdateAsync).not.toHaveBeenCalled();
    expect(client.reloadAsync).not.toHaveBeenCalled();
  }
});

test("a failed restart can be retried offline without checking again", async () => {
  const { service, client, statuses } = setup();
  service.markPending();
  client.reloadAsync.mockRejectedValueOnce(new Error("reload failed"));
  await expect(service.restart()).rejects.toThrow("reload failed");
  expect(statuses.at(-1)).toBe("ready");
  await service.restart();
  expect(client.reloadAsync).toHaveBeenCalledTimes(2);
  expect(client.checkForUpdateAsync).not.toHaveBeenCalled();
});
