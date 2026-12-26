import type { Account, Assembly, MembershipRequest } from "./productContracts";
import { ProductApiError } from "./productClient";

export const assemblySections = ["mine", "discover", "settings"] as const;
export type AssemblySection = (typeof assemblySections)[number];

export function assemblyDistanceBand(km: number) {
  if (km < 1) return "assemblies.discovery.underOneKm";
  if (km < 5) return "assemblies.discovery.oneToFiveKm";
  if (km < 25) return "assemblies.discovery.fiveToTwentyFiveKm";
  return "assemblies.discovery.twentyFiveKmPlus";
}

export function hasAssemblyLocation(profile: Account["profile"]) {
  return typeof profile.latitude === "number" && Number.isFinite(profile.latitude) &&
    typeof profile.longitude === "number" && Number.isFinite(profile.longitude);
}

export function canRequestAssembly(account: Account, assembly: Assembly) {
  return account.onboarding_complete && account.profile.experience !== "starting" &&
    !assembly.can_manage && assembly.member_state === "not_member" &&
    (!account.active_assembly_id || account.active_assembly_id === assembly.id);
}

export function canCreateAssembly(account: Account) {
  return account.onboarding_complete && account.leader_verified &&
    account.profile.gender === "male" && !account.active_assembly_id;
}

export function canSeeEndorsements(account: Account) {
  return account.leader_verified || account.profile.experience === "leader";
}

function keyFor<T extends Record<string, string>, F>(table: T, code: string, fallback: F) {
  return Object.hasOwn(table, code) ? table[code as keyof T] : fallback;
}

const creationKeys = {
  in_person: "assemblies.creation.local",
  online: "assemblies.creation.online",
} as const satisfies Record<Assembly["kind"], string>;

export function createAssemblyLabel(kind: Assembly["kind"]) {
  return creationKeys[kind];
}

export const NOTIFICATION_KEYS = {
  join_requested: "assemblies.notifications.join_requested",
  join_accepted: "assemblies.notifications.join_accepted",
  join_declined: "assemblies.notifications.join_declined",
  endorsement_requested: "assemblies.notifications.endorsement_requested",
  endorsement_accepted: "assemblies.notifications.endorsement_accepted",
  endorsement_declined: "assemblies.notifications.endorsement_declined",
} as const;

export function notificationText(kind: string) {
  return keyFor(NOTIFICATION_KEYS, kind, "assemblies.notifications.update");
}

export type PinnedAssemblies =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; assemblies: Assembly[] };

export function pinnedAssemblyIds(account: Account) {
  return [...new Set([account.active_assembly_id, ...(account.pending_assembly_ids ?? [])])]
    .filter((id): id is string => !!id);
}

export function unpinnedAssemblies(account: Account, assemblies: Assembly[]) {
  const pinned = new Set(pinnedAssemblyIds(account));
  return assemblies.filter((assembly) => !pinned.has(assembly.id));
}

const membershipKeys = {
  not_member: "assemblies.membership.not_member",
  requested: "assemblies.membership.requested",
  member: "assemblies.membership.member",
} as const satisfies Record<Assembly["member_state"], string>;

export function assemblyMembershipLabel(state: Assembly["member_state"]) {
  return membershipKeys[state];
}

const endorsementStateKeys = {
  requested: "assemblies.endorsements.states.requested",
  accepted: "assemblies.endorsements.states.accepted",
  declined: "assemblies.endorsements.states.declined",
} as const;

export function endorsementStateLabel(state: string) {
  return keyFor(endorsementStateKeys, state, endorsementStateKeys.requested);
}

const genderKeys = {
  male: "assemblies.gender.male",
  female: "assemblies.gender.female",
} as const;

export function genderLabel(gender: string | null) {
  return gender ? keyFor(genderKeys, gender, null) : null;
}

export const ERROR_KEYS = {
  authentication_required: "assemblies.errors.authentication_required",
  admission_required: "assemblies.errors.admission_required",
  onboarding_required: "assemblies.errors.onboarding_required",
  invalid_area: "assemblies.errors.invalid_area",
  city_selection_required: "assemblies.errors.city_selection_required",
  starting_cannot_join: "assemblies.errors.starting_cannot_join",
  already_member_elsewhere: "assemblies.errors.already_member_elsewhere",
  leader_verification_required: "assemblies.errors.leader_verification_required",
  ambiguous_member: "assemblies.errors.ambiguous_member",
  leader_cannot_leave: "assemblies.errors.leader_cannot_leave",
  request_not_pending: "assemblies.errors.request_not_pending",
  conflict: "assemblies.errors.conflict",
  contact_support: "assemblies.errors.contact_support",
  two_endorsers_maximum: "assemblies.errors.two_endorsers_maximum",
  telegram_contact_required: "assemblies.errors.telegram_contact_required",
  invalid_city_selection: "assemblies.errors.invalid_city_selection",
  validation_failed: "assemblies.errors.validation_failed",
  rate_limited: "assemblies.errors.rate_limited",
  not_found: "assemblies.errors.not_found",
  forbidden: "assemblies.errors.forbidden",
} as const;

export function assembliesErrorMessage(error: unknown) {
  if (!(error instanceof ProductApiError)) return "assemblies.errors.connection";
  return keyFor(ERROR_KEYS, error.code, "assemblies.errors.unavailable");
}

export function assemblyMembers(members: MembershipRequest[], selectedRequestId: string | null) {
  const acceptedMembers = members.filter((member) => member.state === "member");
  const pendingRequests = members.filter((member) => member.state === "requested");
  const activeRequest = pendingRequests.find((member) => member.id === selectedRequestId) ?? null;
  return { acceptedMembers, pendingRequests, activeRequest };
}

export function parseEstablishedYear(value: string) {
  const year = Number.parseInt(value.trim(), 10);
  return Number.isFinite(year) ? year : null;
}

export type ListState<T> =
  | { status: "closed" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; items: T[] };

export async function loadList<T>(
  setState: (update: (current: ListState<T>) => ListState<T>) => void,
  fetchItems: () => Promise<T[]>,
) {
  const loading: ListState<T> = { status: "loading" };
  setState(() => loading);
  let result: ListState<T>;
  try {
    result = { status: "ready", items: await fetchItems() };
  } catch (error) {
    result = { status: "error", message: assembliesErrorMessage(error) };
  }
  setState(current => current === loading ? result : current);
}
