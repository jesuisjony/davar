import {describe, expect, test} from "bun:test";
import {qahalOnboardingStep, qahalPathUpdate} from "@davar/shared/qahalQuestions";
import {assemblyDistanceBand, assemblyMembershipLabel, assembliesErrorMessage, canCreateAssembly, canRequestAssembly, canSeeEndorsements, createAssemblyLabel, hasAssemblyLocation, notificationText, type PinnedAssemblies, pinnedAssemblyIds, unpinnedAssemblies} from "@davar/shared/assembliesPresentation";
import {createAssembliesClient} from "@davar/shared/assembliesClient";
import {isCompleteAccessCode, normalizeAccessCode} from "@davar/shared/assemblyAccessCode";
import type {Account, Assembly} from "@davar/shared/productContracts";
import {ProductApiError} from "@davar/shared/productClient";
import en from "../../../../locales/en.json";
import es from "../../../../locales/es.json";
import he from "../../../../locales/he.json";
const resolve = (locale: unknown, key: string) => key.split(".").reduce<unknown>((node, part) => node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined, locale);
function english(key: string) {
  for (const locale of [en, es, he]) expect(String(resolve(locale, key) ?? "").trim()).not.toBe("");
  return resolve(en, key);
}
const account: Account = {id: "qa", display_name: "QA", admitted: true, onboarding_complete: true, leader_verified: false, providers: ["email"], profile: {experience: "experienced", gender: "female"}, settings: {}, settings_version: 0, consultations_remaining: 1, discoverable: false, contact_visible: false};
const assembly: Assembly = {id: "local", name: "QA", kind: "in_person", city: "City", can_manage: false, member_state: "not_member", distance_km: null, meeting_url: null, established_year: null, leader_name: null, member_count: 0};
describe("shared Assemblies behavior on mobile", () => {
  test("Back from the name step revisits Starting question 3 and changing paths asks the full set", () => {
    const profile = {experience: "starting" as const, answers: {"1": true, "3": false}};
    const name = qahalOnboardingStep(profile);
    expect(name.step).toBe("name");
    const previous = qahalOnboardingStep(profile, name.index - 1);
    expect(previous.next).toBe("3");
    expect(qahalOnboardingStep(profile, previous.forward).step).toBe("name");
    const leader = qahalPathUpdate(profile, "leader").profile;
    const first = qahalOnboardingStep(leader);
    expect(first.next).toBe("1");
    expect(first.questions).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
  });
  test("nearby distance bands have translations at each boundary", () => {
    expect([0, 0.9, 1, 4.9, 5, 24.9, 25, 100].map(km => english(assemblyDistanceBand(km)))).toEqual([
      "Under 1 km", "Under 1 km", "1–5 km", "1–5 km", "5–25 km", "5–25 km", "25+ km", "25+ km",
    ]);
  });
  test("endorsements belong to the leader path and creation names its kind", () => {
    expect(canSeeEndorsements(account)).toBe(false);
    expect(canSeeEndorsements({...account, profile: {experience: "leader"}})).toBe(true);
    expect(canSeeEndorsements({...account, leader_verified: true})).toBe(true);
    expect(createAssemblyLabel("in_person")).toBe("assemblies.creation.local");
    expect(english(createAssemblyLabel("in_person"))).toBe("Create local assembly");
    expect(createAssemblyLabel("online")).toBe("assemblies.creation.online");
    expect(english(createAssemblyLabel("online"))).toBe("Create online assembly");
  });
  test("notification kinds read as sentences with a fallback for unknown kinds", () => {
    expect(notificationText("join_requested")).toBe("assemblies.notifications.join_requested");
    expect(english(notificationText("join_requested"))).toBe("A membership request was sent.");
    expect(notificationText("endorsement_declined")).toBe("assemblies.notifications.endorsement_declined");
    expect(english(notificationText("endorsement_declined"))).toBe("A leader endorsement was declined.");
    expect(notificationText("something_new")).toBe("assemblies.notifications.update");
    expect(notificationText("constructor")).toBe("assemblies.notifications.update");
    expect(english(notificationText("something_new"))).toBe("Your assemblies have an update.");
  });
  test("leader search sends the trimmed name as an encoded query", async () => {
    const paths: string[] = [];
    const client = createAssembliesClient({request: async <T,>(path: string) => { paths.push(path); return {leaders: [{id: "ana", name: "Ana", city: null}]} as T; }});
    expect(await client.leaders("  Ana & Co ")).toEqual([{id: "ana", name: "Ana", city: null}]);
    expect(paths).toEqual(["/assemblies/leaders?q=Ana%20%26%20Co"]);
  });
  test("invitation normalization preserves leading zeroes and rejects incomplete codes", () => {
    expect(normalizeAccessCode(" 012-3456 ")).toBe("0123456");
    expect(isCompleteAccessCode("0123456")).toBe(true);
    expect(isCompleteAccessCode("01234567")).toBe(true);
    for (const value of ["", "123456", "123456789", "DAVAR01"]) expect(isCompleteAccessCode(value)).toBe(false);
  });
  test("city coordinates at zero are valid and missing or non-finite values are not", () => {
    expect(hasAssemblyLocation({latitude: 0, longitude: 0})).toBe(true);
    expect(hasAssemblyLocation({latitude: 0})).toBe(false);
    expect(hasAssemblyLocation({latitude: NaN, longitude: 0})).toBe(false);
  });
  test("join actions respect Starting members leaders and existing membership", () => {
    expect(canRequestAssembly(account, assembly)).toBe(true);
    expect(canRequestAssembly({...account, profile: {experience: "starting"}}, assembly)).toBe(false);
    expect(canRequestAssembly(account, {...assembly, member_state: "requested"})).toBe(false);
    expect(canRequestAssembly(account, {...assembly, can_manage: true})).toBe(false);
    expect(canRequestAssembly({...account, active_assembly_id: "other"}, assembly)).toBe(false);
  });
  test("creation requires verification complete onboarding and no current assembly", () => {
    const leader = {...account, leader_verified: true, profile: {experience: "leader" as const, gender: "male" as const}};
    expect(canCreateAssembly(leader)).toBe(true);
    expect(canCreateAssembly({...leader, active_assembly_id: "local"})).toBe(false);
    expect(canCreateAssembly({...leader, onboarding_complete: false})).toBe(false);
    expect(canCreateAssembly(account)).toBe(false);
  });
  test("the pinned card shows the active assembly first, then pending requests, once each", () => {
    expect(pinnedAssemblyIds({...account, active_assembly_id: "mine", pending_assembly_ids: ["newer", "mine", "older"]})).toEqual(["mine", "newer", "older"]);
    expect(pinnedAssemblyIds({...account, active_assembly_id: null, pending_assembly_ids: ["newer"]})).toEqual(["newer"]);
    expect(pinnedAssemblyIds(account)).toEqual([]);
  });
  test("discovery leaves out assemblies already pinned above it", () => {
    const pending = {...assembly, id: "pending"};
    const other = {...assembly, id: "other"};
    expect(unpinnedAssemblies({...account, active_assembly_id: "local", pending_assembly_ids: ["pending"]}, [assembly, pending, other])).toEqual([other]);
    expect(unpinnedAssemblies(account, [assembly, other])).toEqual([assembly, other]);
  });
  test("the pinned card loads each assembly by id and reports failures in plain language", async () => {
    const paths: string[] = [];
    const states: PinnedAssemblies[] = [];
    const client = createAssembliesClient({request: async <T,>(path: string) => {
      paths.push(path);
      return {...assembly, id: path.replace("/assemblies/", "")} as T;
    }});
    await client.pinned(account, (state) => states.push(state));
    expect(paths).toEqual([]);
    await client.pinned({...account, active_assembly_id: "mine", pending_assembly_ids: ["newer"]}, (state) => states.push(state));
    expect(paths).toEqual(["/assemblies/mine", "/assemblies/newer"]);
    const offline = createAssembliesClient({request: async () => { throw new ProductApiError("rate_limited", 429); }});
    await offline.pinned({...account, active_assembly_id: "mine"}, (state) => states.push(state));
    expect(states).toEqual([
      {status: "ready", assemblies: []},
      {status: "ready", assemblies: [{...assembly, id: "mine"}, {...assembly, id: "newer"}]},
      {status: "error", message: "assemblies.errors.rate_limited"},
    ]);
    expect(english("assemblies.errors.rate_limited")).toBe("Too many requests. Wait a minute and try again.");
  });
  test("a slow pinned load never replaces the newer one", async () => {
    let finishOld: (value: Assembly) => void = () => {};
    const client = createAssembliesClient({request: <T,>(path: string) => path === "/assemblies/old"
      ? new Promise<T>((resolve) => { finishOld = resolve as (value: Assembly) => void; })
      : Promise.resolve({...assembly, id: "new"} as T)});
    const states: PinnedAssemblies[] = [];
    const older = client.pinned({...account, pending_assembly_ids: ["old"]}, (state) => states.push(state));
    await client.pinned({...account, pending_assembly_ids: ["new"]}, (state) => states.push(state));
    finishOld({...assembly, id: "old"});
    await older;
    expect(states).toEqual([{status: "ready", assemblies: [{...assembly, id: "new"}]}]);
  });
  test("states and errors are human readable without leaking raw server failures", () => {
    expect(assemblyMembershipLabel("requested")).toBe("assemblies.membership.requested");
    expect(english(assemblyMembershipLabel("requested"))).toBe("Request pending");
    expect(assembliesErrorMessage(new ProductApiError("already_member_elsewhere", 409))).toBe("assemblies.errors.already_member_elsewhere");
    expect(english(assembliesErrorMessage(new ProductApiError("already_member_elsewhere", 409)))).toContain("already belong");
    expect(english(assembliesErrorMessage(new ProductApiError("unexpected_code", 500)))).toBe("This action is unavailable. Please try again.");
    const offline = assembliesErrorMessage(new TypeError("private server details"));
    expect(offline).toBe("assemblies.errors.connection");
    expect(english(offline)).not.toContain("private server details");
  });
});
