import { telegram } from "@davar/shared/telegram";
import { createAssembliesClient } from "@davar/shared/assembliesClient";
import { assembliesAccess, destinationById } from "@davar/shared/destinations";
import { Redirect } from "expo-router";
import {
	assembliesErrorMessage,
	type AssemblySection,
	assemblySections,
	assemblyMembershipLabel,
	canCreateAssembly,
	canSeeEndorsements,
	createAssemblyLabel,
	endorsementStateLabel,
	hasAssemblyLocation,
	type ListState,
	loadList,
	notificationText,
	type PinnedAssemblies,
	unpinnedAssemblies,
} from "@davar/shared/assembliesPresentation";
import type {
	AccountNotification,
	Assembly,
	AssemblyLeader,
	AssemblyPerson,
	Endorsement,
	MembershipRequest,
} from "@davar/shared/productContracts";
import Slider from "@react-native-community/slider";
import {
	Calendar,
	Globe,
	Link2,
	LockKeyhole,
	MapPin,
	Users,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useTranslation } from "@/src/i18n/useTranslation";
import { productApi, useSession } from "../account/session";
import { DeleteAccount } from "../account/DeleteAccount";
import { SignIn } from "../account/SignIn";
import {
	Action,
	Busy,
	Card,
	Copy,
	Field,
	Page,
	useProductStyle,
} from "../product/ui";
import { useProductCapabilities } from "../product/useProductCapabilities";
import { AssembliesEntry } from "./AssembliesEntry";
import { AssemblyCard } from "./AssemblyCard";
import { AssemblyManagement, type ManagementTab } from "./AssemblyManagement";
import { CityPicker } from "./CityPicker";
import { DiscoveryResults } from "./DiscoveryResults";
import { SettingsProfile } from "./SettingsProfile";
import { Onboarding } from "./Onboarding";
import {
	BackLink,
	ListRow,
	PrimaryButton,
	QuietButton,
	QuietTabs,
	SheetModal,
	SkeletonRow,
	ToggleRow,
	V2Input,
} from "./v2Ui";

const assembliesApi = createAssembliesClient(productApi);
const verseHref = `/(tabs)/${destinationById("verse").id as "verse"}` as const;

export default function AssembliesScreen() {
	const accountId = useSession((s) => s.account?.id);
	const { capabilities, ready } = useProductCapabilities();
	const access = assembliesAccess(capabilities, ready);
	if (access === "closed") return <Redirect href={verseHref} />;
	if (access !== "open") return null;
	return (
		<AssembliesEntry>
			<AssembliesContent key={accountId || "guest"} />
		</AssembliesEntry>
	);
}

function ListFeedback({
	state,
	empty,
}: {
	state: ListState<unknown>;
	empty: string;
}) {
	const { t } = useTranslation();
	if (state.status === "error")
		return (
			<View accessibilityRole="alert">
				<Copy>{t(state.message)}</Copy>
			</View>
		);
	if (
		state.status === "closed" ||
		(state.status === "ready" && state.items.length)
	)
		return null;
	return (
		<View role="status" accessibilityLiveRegion="polite">
			<Copy>
				{state.status === "loading" ? t("assemblies.workspace.loading") : empty}
			</Copy>
		</View>
	);
}

function AssembliesContent() {
	const [section, setSection] = useState<AssemblySection>("mine");
	const { colors, rtl } = useProductStyle();
	const { t, language } = useTranslation();
	const searchVersion = useRef(0);
	const actionPending = useRef(false);
	const [searching, setSearching] = useState(false);
	const [searched, setSearched] = useState(false);
	const [createOpen, setCreateOpen] = useState(false);
	const [creationName, setCreationName] = useState("");
	const [creationYear, setCreationYear] = useState("");
	const [creationMeeting, setCreationMeeting] = useState("");
	const [changeArea, setChangeArea] = useState(false);
	const account = useSession((s) => s.account);
	const refresh = useSession((s) => s.refresh);
	const [kind, setKind] = useState<"online" | "in_person">("in_person");
	const [radius, setRadius] = useState(25);
	const [assemblies, setAssemblies] = useState<Assembly[]>([]);
	const [people, setPeople] = useState<AssemblyPerson[]>([]);
	const [selected, setSelected] = useState<Assembly | null>(null);
	const [managing, setManaging] = useState(false);
	const [members, setMembers] = useState<MembershipRequest[]>([]);
	const [tab, setTab] = useState<ManagementTab>("qahal");
	const [name, setName] = useState("");
	const [establishedYear, setEstablishedYear] = useState("");
	const [meeting, setMeeting] = useState("");
	const [endorser, setEndorser] = useState("");
	const [leaderSearch, setLeaderSearch] = useState<ListState<AssemblyLeader>>({
		status: "closed",
	});
	const [endorsementPanel, setEndorsementPanel] = useState<
		ListState<Endorsement>
	>({
		status: "closed",
	});
	const [notifications, setNotifications] = useState<
		ListState<AccountNotification>
	>({ status: "closed" });
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [pinned, setPinned] = useState<PinnedAssemblies>({ status: "loading" });

	function loadEndorsements() {
		return loadList(setEndorsementPanel, async () => {
			const result = await productApi.request<{ endorsements: Endorsement[] }>(
				"/endorsements",
			);
			return result.endorsements;
		});
	}

	async function run(action: () => Promise<void>, failureMessage?: string) {
		if (actionPending.current) return;
		actionPending.current = true;
		setBusy(true);
		setError("");
		try {
			await action();
		} catch (e) {
			setError(failureMessage ?? assembliesErrorMessage(e));
		} finally {
			actionPending.current = false;
			setBusy(false);
		}
	}

	const searchLatitude = account?.profile.latitude;
	const searchLongitude = account?.profile.longitude;
	const searchCity = account?.profile.city;

	const load = useCallback(async () => {
		const version = ++searchVersion.current;
		setSearching(true);
		setSearched(false);
		setAssemblies([]);
		setPeople([]);
		setError("");
		try {
			const result = await assembliesApi.search(
				{
					kind,
					radius: String(radius),
					latitude: searchLatitude,
					longitude: searchLongitude,
					city: searchCity || "",
				},
				true,
			);
			if (version === searchVersion.current) {
				setAssemblies(result.assemblies);
				setPeople(result.people);
				setSearched(true);
			}
		} catch (cause) {
			if (version === searchVersion.current)
				setError(assembliesErrorMessage(cause));
		} finally {
			if (version === searchVersion.current) setSearching(false);
		}
	}, [kind, radius, searchCity, searchLatitude, searchLongitude]);

	useEffect(() => {
		if (
			section === "discover" &&
			account?.admitted &&
			account.onboarding_complete &&
			(kind === "online" || hasAssemblyLocation(account.profile))
		)
			void load();
		return () => {
			searchVersion.current++;
		};
	}, [
		section,
		account?.id,
		account?.admitted,
		account?.onboarding_complete,
		account?.profile.latitude,
		kind,
		load,
	]);

	useEffect(() => {
		if (account) void assembliesApi.pinned(account, setPinned);
	}, [account]);

	async function changeMembership(
		assembly: Assembly,
		action: "join" | "leave",
	) {
		await productApi.request(`/assemblies/${assembly.id}/${action}`, {
			method: action === "join" ? "POST" : "DELETE",
		});
		if (section === "discover") await load();
		await refresh();
	}

	async function open(assembly: Assembly, openManage = false) {
		const detail = await assembliesApi.show(assembly.id);
		if (detail.can_manage) {
			setMembers(await assembliesApi.members(detail.id));
		} else {
			setMembers([]);
		}
		setSelected(detail);
		setManaging(openManage && detail.can_manage);
		setName(detail.name);
		setEstablishedYear(
			detail.established_year ? String(detail.established_year) : "",
		);
		setMeeting(detail.meeting_url || "");
	}

	const leaders = leaderSearch.status === "ready" ? leaderSearch.items : [];
	const endorsements =
		endorsementPanel.status === "ready" ? endorsementPanel.items : [];
	const pageTitle =
		!account || !account.providers.length
			? t("tabs.assemblies")
			: !account.onboarding_complete || selected
				? ""
				: changeArea
					? t("assemblies.v2.setAreaTitle")
					: t("tabs.assemblies");

	return (
		<Page title={pageTitle}>
			{error ? (
				<Text
					accessibilityRole="alert"
					style={{
						color: "#D4183D",
						fontFamily: "Inter_400Regular",
						fontSize: 14,
						textAlign: rtl ? "right" : "left",
						writingDirection: rtl ? "rtl" : "ltr",
					}}
				>
					{t(error)}
				</Text>
			) : null}
			{busy ? <Busy /> : null}
			{!account || !account.providers.length ? (
				<SignIn link={!!account} />
			) : !account.onboarding_complete ? (
				<Onboarding />
			) : selected ? (
				<View style={{ gap: 20 }}>
					<BackLink
						testID="assembly-detail-back"
						label={t("tabs.assemblies")}
						onPress={() => {
							setSelected(null);
							setManaging(false);
						}}
					/>
					{managing && selected.can_manage ? (
						<AssemblyManagement
							selected={selected}
							members={members}
							tab={tab}
							setTab={setTab}
							name={name}
							setName={setName}
							establishedYear={establishedYear}
							setEstablishedYear={setEstablishedYear}
							meeting={meeting}
							setMeeting={setMeeting}
							busy={busy}
							onSave={(nextName, nextMeeting, nextYear) =>
								void run(async () => {
									await productApi.request(`/assemblies/${selected.id}`, {
										method: "PATCH",
										body: {
											name: nextName,
											meeting_url: nextMeeting,
											established_year: nextYear,
										},
									});
									await open(selected, true);
									await assembliesApi.pinned(account, setPinned);
								})
							}
							onDecide={(id, decision) =>
								void run(async () => {
									await productApi.request(
										`/assemblies/${selected.id}/memberships/${id}/decision`,
										{ method: "POST", body: { decision } },
									);
									await open(selected, true);
									await assembliesApi.pinned(account, setPinned);
								})
							}
							onAddPerson={async (username, onAdded, onError) => {
								await run(async () => {
									try {
										await assembliesApi.addMember(selected.id, username);
									} catch (error) {
										onError(assembliesErrorMessage(error));
										return;
									}
									onAdded();
									await open(selected, true);
									await assembliesApi.pinned(account, setPinned);
								});
							}}
						/>
					) : (
						<AssemblyCard
							account={account}
							assembly={selected}
							busy={busy}
							onMeeting={(url) =>
								void run(() => Linking.openURL(url), "assemblies.v2.detail.openMeetingFailed")
							}
							onMembership={(action) =>
								void run(async () => {
									await changeMembership(selected, action);
									await open(selected);
								})
							}
						>
							{selected.can_manage ? (
								<PrimaryButton
									testID="assembly-open-manage"
									label={t("assemblies.mine.manage")}
									disabled={busy}
									onPress={() => setManaging(true)}
								/>
							) : null}
						</AssemblyCard>
					)}
				</View>
			) : changeArea ? (
				<View testID="set-area-view" style={{ gap: 20 }}>
					<BackLink
						label={t("tabs.assemblies")}
						onPress={() => setChangeArea(false)}
					/>
					<Text
						style={{
							fontFamily: "Inter_400Regular",
							fontSize: 15,
							lineHeight: 22,
							color: colors.textSecondary,
							textAlign: rtl ? "right" : "left",
						}}
					>
						{t("assemblies.v2.setAreaSubtitle")}
					</Text>
					<CityPicker />
					<View style={{ gap: 8 }}>
						<View
							style={{
								flexDirection: rtl ? "row-reverse" : "row",
								justifyContent: "space-between",
								alignItems: "center",
							}}
						>
							<Text
								style={{
									fontFamily: "Inter_400Regular",
									fontSize: 13,
									color: colors.textSecondary,
								}}
							>
								{t("assemblies.v2.searchRadius")}
							</Text>
							<Text
								testID="radius-value-text"
								style={{
									fontFamily: "Inter_600SemiBold",
									fontSize: 18,
									color: colors.textPrimary,
								}}
							>
								{t("assemblies.discovery.distance", { distance: radius })}
							</Text>
						</View>
						<Slider
							testID="radius-slider"
							accessibilityLabel={t("assemblies.v2.searchRadius")}
							minimumValue={1}
							maximumValue={100}
							step={1}
							value={radius}
							minimumTrackTintColor={colors.primary}
							maximumTrackTintColor={colors.border}
							thumbTintColor={colors.primary}
							onValueChange={(value) => setRadius(Math.round(value))}
						/>
					</View>
					<PrimaryButton
						testID="save-area-button"
						label={t("assemblies.v2.saveArea")}
						disabled={busy}
						onPress={() => {
							setChangeArea(false);
							void run(load);
						}}
					/>
				</View>
			) : (
				<>
					<QuietTabs
						active={section}
						onSelect={(next) => {
							setError("");
							setSection(next);
						}}
						disabled={busy}
						items={assemblySections.map((key) => ({
							key,
							label: t(`assemblies.sections.${key}`),
							testID: `assemblies-section-${key}`,
						}))}
					/>
					{section === "mine" ? (
						<>
							{pinned.status === "loading" ? (
								<SkeletonRow />
							) : pinned.status === "error" ? (
								<View style={{ gap: 8 }}>
									<Copy>{t(pinned.message)}</Copy>
									<QuietButton
										label={t("common.retry")}
										disabled={busy}
										onPress={() =>
											void run(() => assembliesApi.pinned(account, setPinned))
										}
									/>
								</View>
							) : pinned.assemblies.length > 0 ? (
								<View style={{ gap: 4 }}>
									{pinned.assemblies.map((assembly) => (
										<ListRow
											key={assembly.id}
											testID={`pinned-assembly-${assembly.id}`}
											leading={
												assembly.kind === "online" ? (
													<Globe
														size={22}
														color={colors.primaryDeep}
														strokeWidth={1.7}
													/>
												) : (
													<Users
														size={22}
														color={colors.primaryDeep}
														strokeWidth={1.7}
													/>
												)
											}
											title={assembly.name}
											meta={`${assembly.city || t("assemblies.kind.online")} · ${t(assemblyMembershipLabel(assembly.member_state))}`}
											onPress={() =>
												void run(() => open(assembly, assembly.can_manage))
											}
										/>
									))}
								</View>
							) : (
								<Copy>{t("assemblies.mine.empty")}</Copy>
							)}

							{canCreateAssembly(account) ? (
								<QuietButton
									testID="assemblies-create-trigger"
									label={t("assemblies.v2.create.action")}
									disabled={busy}
									onPress={() => setCreateOpen(true)}
								/>
							) : account.profile.experience === "leader" &&
								!account.leader_verified ? (
								<Card>
									<Copy>
										{t("assemblies.endorsements.creationRequirement")}
									</Copy>
									<Field
										label={t("assemblies.endorsements.findLabel")}
										value={endorser}
										onChange={(value) => {
											setEndorser(value);
											setLeaderSearch({ status: "closed" });
										}}
									/>
									<Action
										label={t("assemblies.endorsements.find")}
										disabled={busy || leaderSearch.status === "loading"}
										onPress={() =>
											void loadList(setLeaderSearch, () =>
												assembliesApi.leaders(endorser),
											)
										}
									/>
									<ListFeedback
										state={leaderSearch}
										empty={t("assemblies.endorsements.noLeaders")}
									/>
									{leaders.map((leader) => (
										<Action
											key={leader.id}
											disabled={busy}
											label={t("assemblies.endorsements.ask", {
												name: leader.name,
											})}
											onPress={() =>
												void run(async () => {
													await productApi.request("/endorsements", {
														method: "POST",
														body: { leader_id: leader.id },
													});
													setLeaderSearch({ status: "closed" });
												})
											}
										/>
									))}
								</Card>
							) : null}

							{canSeeEndorsements(account) ? (
								<QuietButton
									label={t("assemblies.endorsements.list")}
									disabled={busy}
									expanded={endorsementPanel.status !== "closed"}
									onPress={() =>
										endorsementPanel.status === "closed"
											? void loadEndorsements()
											: setEndorsementPanel({ status: "closed" })
									}
								/>
							) : null}
							<ListFeedback
								state={endorsementPanel}
								empty={t("assemblies.endorsements.empty")}
							/>
							{endorsements.map((item) => (
								<Card key={item.id}>
									<Copy>
										{item.applicant_name} · {item.leader_name} ·{" "}
										{t(endorsementStateLabel(item.state))}
									</Copy>
									{item.state === "declined" ? (
										<Copy>{t("assemblies.endorsements.contactSupport")}</Copy>
									) : null}
									{item.can_decide
										? (["accepted", "declined"] as const).map((state) => (
												<Action
													key={state}
													disabled={busy}
													label={t(
														state === "accepted"
															? "assemblies.endorsements.accept"
															: "assemblies.endorsements.decline",
													)}
													onPress={() =>
														void run(async () => {
															await productApi.request(
																`/endorsements/${item.id}`,
																{
																	method: "PATCH",
																	body: { state },
																},
															);
															await loadEndorsements();
															await refresh();
														})
													}
												/>
											))
										: null}
								</Card>
							))}

							<QuietButton
								label={t("assemblies.workspace.notifications")}
								disabled={busy}
								expanded={notifications.status !== "closed"}
								onPress={() => {
									if (notifications.status !== "closed") {
										setNotifications({ status: "closed" });
										return;
									}
									void loadList(setNotifications, async () => {
										const result = await productApi.request<{
											notifications: AccountNotification[];
										}>("/account/notifications");
										return result.notifications;
									});
								}}
							/>
							<ListFeedback
								state={notifications}
								empty={t("assemblies.workspace.noNotifications")}
							/>
							{notifications.status === "ready" &&
								notifications.items.map((n) => (
									<ListRow
										key={n.id}
										leading={null}
										title={t(notificationText(n.kind))}
										meta={new Date(n.created_at).toLocaleDateString(language, {
											dateStyle: "medium",
										})}
										trailing={
											n.read_at === null ? (
												<View
													accessible
													accessibilityLabel={t("assemblies.workspace.unread")}
													style={{
														height: 8,
														width: 8,
														borderRadius: 4,
														backgroundColor: colors.primaryDeep,
													}}
												/>
											) : null
										}
									/>
								))}
						</>
					) : section === "discover" ? (
						<>
							<QuietTabs
								active={kind}
								disabled={busy}
								onSelect={setKind}
								items={[
									{
										key: "in_person",
										label: t("assemblies.kind.in_person"),
										testID: "assemblies-tab-local",
									},
									{
										key: "online",
										label: t("assemblies.kind.online"),
										testID: "assemblies-tab-online",
									},
								]}
							/>
							{kind === "in_person" ? (
								<Pressable
									testID="assemblies-area-row"
									accessibilityRole="button"
									accessibilityLabel={t(
										"assemblies.discovery.changeCityRadius",
									)}
									onPress={() => setChangeArea(true)}
									style={{
										flexDirection: rtl ? "row-reverse" : "row",
										alignItems: "center",
										gap: 6,
									}}
								>
									<MapPin size={14} color={colors.textSecondary} />
									<Text
										style={{
											flexShrink: 1,
											textAlign: rtl ? "right" : "left",
											fontFamily: "Inter_400Regular",
											fontSize: 13,
											color: colors.textSecondary,
										}}
									>
										{account.profile.city ||
											t("assemblies.discovery.selectCity")}{" "}
										· {t("assemblies.discovery.distance", { distance: radius })}
									</Text>
								</Pressable>
							) : null}
							{account.profile.experience === "starting" ? (
								<Copy>{t("assemblies.discovery.startingNotice")}</Copy>
							) : null}
							{kind === "in_person" && !hasAssemblyLocation(account.profile) ? (
								<Copy>{t("assemblies.discovery.cityRequired")}</Copy>
							) : searching ? (
								<Card>
									<View accessibilityLiveRegion="polite">
										<Copy>{t("assemblies.discovery.loading")}</Copy>
									</View>
									<SkeletonRow />
									<SkeletonRow />
								</Card>
							) : (
								<DiscoveryResults
									assemblies={unpinnedAssemblies(account, assemblies)}
									people={people}
									kind={kind}
									searched={searched}
									busy={busy}
									onOpen={(assembly) => void run(() => open(assembly))}
									onContact={(url) => void run(() => Linking.openURL(url))}
									onChangeArea={() => setChangeArea(true)}
									onRefresh={() => void load()}
								/>
							)}
						</>
					) : (
						<>
							<SettingsHeading label={t("assemblies.v2.settings.profile")} />
							<SettingsProfile account={account} busy={busy} run={run} />
							<SettingsHeading label={t("assemblies.v2.profile.title")} />
							<Card>
								<ToggleRow
									title={t("assemblies.workspace.visibleNearby")}
									description={t("assemblies.onboarding.shareYourNameCity")}
									disabled={busy}
									value={account.discoverable}
									onValueChange={(value) =>
										void run(async () => {
											await productApi.request("/account", {
												method: "PATCH",
												body: { discoverable: value },
											});
											await refresh();
										})
									}
								/>
								{telegram.enabled ? (
									<ToggleRow
										title={t("assemblies.workspace.shareContact")}
										description={
											!account.providers.includes("telegram")
												? t("assemblies.workspace.linkTelegram")
												: t("assemblies.workspace.shareContactCopy")
										}
										disabled={busy || !account.providers.includes("telegram")}
										value={account.contact_visible}
										onValueChange={(contact_visible) =>
											void run(async () => {
												await productApi.request("/account", {
													method: "PATCH",
													body: { contact_visible },
												});
												await refresh();
											})
										}
									/>
								) : null}
							</Card>

							{telegram.enabled &&
								(account.settings.telegram_notifications === true ? (
									<QuietButton
										label={t(
											"assemblies.workspace.disableTelegramNotifications",
										)}
										disabled={busy}
										onPress={() =>
											void run(async () => {
												await productApi.request(
													"/account/notification_preferences",
													{ method: "PATCH", body: { enabled: false } },
												);
												await refresh();
											})
										}
									/>
								) : (
									<SignIn link telegramNotifications />
								))}
							<SettingsHeading label={t("assemblies.workspace.linkedIdentities")} />
							<SignIn link linkedProviders={account.providers} disabled={busy} />
							<DeleteAccount disabled={busy} />
						</>
					)}
					<SheetModal
						testID="create-assembly-sheet"
						visible={createOpen}
						title={t("assemblies.v2.create.action")}
						closeLabel={t("assemblies.v2.close")}
						onClose={() => setCreateOpen(false)}
					>
						<QuietTabs
							active={kind}
							onSelect={setKind}
							items={[
								{ key: "in_person", label: t("assemblies.kind.in_person") },
								{ key: "online", label: t("assemblies.kind.online") },
							]}
						/>
						<V2Input
							label={t("assemblies.creation.name")}
							value={creationName}
							onChange={setCreationName}
							leading={<Users size={16} color={colors.textSecondary} />}
						/>
						<V2Input
							label={t("assemblies.v2.manage.establishedYear")}
							value={creationYear}
							onChange={setCreationYear}
							placeholder="2019"
							keyboardType="number-pad"
							leading={<Calendar size={16} color={colors.textSecondary} />}
						/>
						<V2Input
							label={t("assemblies.card.meetingLink")}
							value={creationMeeting}
							onChange={setCreationMeeting}
							placeholder="https://"
							leading={<Link2 size={16} color={colors.textSecondary} />}
						/>
						<View
							style={{
								flexDirection: rtl ? "row-reverse" : "row",
								alignItems: "center",
								gap: 8,
							}}
						>
							<LockKeyhole size={14} color={colors.textSecondary} />
							<Text
								style={{
									fontFamily: "Inter_400Regular",
									fontSize: 13,
									color: colors.textSecondary,
								}}
							>
								{t("assemblies.v2.create.privateLinksNote")}
							</Text>
						</View>
						<PrimaryButton
							label={t(createAssemblyLabel(kind))}
							disabled={busy || !creationName.trim()}
							onPress={() =>
								void run(async () => {
									const yearNum = creationYear.trim()
										? Number.parseInt(creationYear.trim(), 10)
										: null;
									const created = await productApi.request<Assembly>(
										"/assemblies",
										{
											method: "POST",
											body: {
												name: creationName.trim(),
												kind,
												meeting_url: creationMeeting.trim(),
												...(yearNum ? { established_year: yearNum } : {}),
											},
										},
									);
									setCreationName("");
									setCreationYear("");
									setCreationMeeting("");
									setCreateOpen(false);
									await refresh();
									await open(created, true);
								})
							}
						/>
					</SheetModal>
				</>
			)}
		</Page>
	);
}

function SettingsHeading({ label }: { label: string }) {
	const { colors, rtl } = useProductStyle();
	return (
		<Text
			accessibilityRole="header"
			style={{
				fontFamily: "Inter_600SemiBold",
				fontSize: 16,
				color: colors.textPrimary,
				textAlign: rtl ? "right" : "left",
			}}
		>
			{label}
		</Text>
	);
}
