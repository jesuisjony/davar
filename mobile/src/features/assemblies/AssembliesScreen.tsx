import { createAssembliesClient } from "@davar/shared/assembliesClient";
import { destinationOpen } from "@davar/shared/destinations";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Pressable, Switch, Text, View } from "react-native";
import { DiscoveryResults } from "./DiscoveryResults";
import { AssemblyManagement } from "./AssemblyManagement";
import { AssemblyCard } from "./AssemblyCard";
import {
	assembliesErrorMessage,
	canCreateAssembly,
	canSeeEndorsements,
	createAssemblyLabel,
	endorsementStateLabel,
	hasAssemblyLocation,
	notificationText,
	type PinnedAssemblies,
	unpinnedAssemblies,
} from "@davar/shared/assembliesPresentation";
import { CityPicker } from "./CityPicker";
import type {
	Assembly,
	MembershipRequest,
	AssemblyPerson,
	AssemblyLeader,
	Endorsement,
	AccountNotification,
} from "@davar/shared/productContracts";
import { productApi, useSession } from "../account/session";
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
import { Onboarding } from "./Onboarding";
import { AssembliesEntry } from "./AssembliesEntry";
import { useProductCapabilities } from "../product/useProductCapabilities";
import { useTranslation } from "@/src/i18n/useTranslation";

const assembliesApi = createAssembliesClient(productApi);

export default function AssembliesScreen() {
	const accountId = useSession((s) => s.account?.id);
	const { capabilities } = useProductCapabilities();
	const { t } = useTranslation();
	if (!destinationOpen(capabilities, "assemblies"))
		return (
			<Page title={t("tabs.assemblies")}>
				<Copy>{t("featureAvailability.assembliesUnavailable")}</Copy>
			</Page>
		);
	return (
		<AssembliesEntry>
			<AssembliesContent key={accountId || "guest"} />
		</AssembliesEntry>
	);
}

function AssembliesContent() {
	const { colors, rtl } = useProductStyle();
	const { t } = useTranslation();
	const searchVersion = useRef(0);
	const actionPending = useRef(false);
	const [searching, setSearching] = useState(false);
	const [searched, setSearched] = useState(false);
	const [creationName, setCreationName] = useState("");
	const [changeCity, setChangeCity] = useState(false);
	const account = useSession((s) => s.account);
	const refresh = useSession((s) => s.refresh);
	const [kind, setKind] = useState<"online" | "in_person">("in_person");
	const [radius, setRadius] = useState("25");
	const [assemblies, setAssemblies] = useState<Assembly[]>([]);
	const [people, setPeople] = useState<AssemblyPerson[]>([]);
	const [selected, setSelected] = useState<Assembly | null>(null);
	const [members, setMembers] = useState<MembershipRequest[]>([]);
	const [tab, setTab] = useState<"qahal" | "people" | "requests">("qahal");
	const [name, setName] = useState("");
	const [meeting, setMeeting] = useState("");
	const [endorser, setEndorser] = useState("");
	const [leaders, setLeaders] = useState<AssemblyLeader[]>([]);
	const [endorsements, setEndorsements] = useState<Endorsement[]>([]);
	const [notifications, setNotifications] = useState<AccountNotification[]>([]);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [pinned, setPinned] = useState<PinnedAssemblies>({ status: "loading" });
	async function run(action: () => Promise<void>) {
		if (actionPending.current) return;
		actionPending.current = true;
		setBusy(true);
		setError("");
		try {
			await action();
		} catch (e) {
			setError(assembliesErrorMessage(e));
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
					radius,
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
			account?.admitted &&
			account.onboarding_complete &&
			(kind === "online" || hasAssemblyLocation(account.profile))
		)
			void load();
		return () => {
			searchVersion.current++;
		};
	}, [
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
		await load();
		await refresh();
	}
	async function open(assembly: Assembly) {
		const detail = await assembliesApi.show(assembly.id);
		if (detail.can_manage) {
			setMembers(await assembliesApi.members(detail.id));
		} else {
			setMembers([]);
		}
		setSelected(detail);
		setName(detail.name);
		setMeeting(detail.meeting_url || "");
	}
	return (
		<Page
			title={
				account?.admitted && !account.onboarding_complete
					? ""
					: t("tabs.assemblies")
			}
		>
			{error ? (
				<Text
					accessibilityRole="alert"
					style={{
						color: colors.textPrimary,
						writingDirection: rtl ? "rtl" : "ltr",
					}}
				>
					{t(error)}
				</Text>
			) : null}
			{busy || searching ? <Busy /> : null}
			{!account || !account.providers.length ? (
				<SignIn link={!!account} />
			) : !account.onboarding_complete ? (
				<Onboarding />
			) : (
				<>
					{selected ? (
						<>
							<Action
								label={t("assemblies.discovery.back")}
								onPress={() => setSelected(null)}
							/>
							<AssemblyCard
								account={account}
								assembly={selected}
								busy={busy}
								onMeeting={(url) => void run(() => Linking.openURL(url))}
								onMembership={(action) =>
									void run(async () => {
										await changeMembership(selected, action);
										await open(selected);
									})
								}
							/>
							{selected.can_manage ? (
								<AssemblyManagement
									selected={selected}
									members={members}
									tab={tab}
									setTab={setTab}
									name={name}
									setName={setName}
									meeting={meeting}
									setMeeting={setMeeting}
									busy={busy}
									onSave={(name, meeting) =>
										void run(async () => {
											await productApi.request(`/assemblies/${selected.id}`, {
												method: "PATCH",
												body: { name, meeting_url: meeting },
											});
											await open(selected);
											await assembliesApi.pinned(account, setPinned);
										})
									}
									onDecide={(id, decision) =>
										void run(async () => {
											await productApi.request(
												`/assemblies/${selected.id}/memberships/${id}/decision`,
												{ method: "POST", body: { decision } },
											);
											await open(selected);
											await assembliesApi.pinned(account, setPinned);
										})
									}
								/>
							) : null}
						</>
					) : (
						<>
							<Text
								accessibilityRole="header"
								style={{
									fontFamily: "Inter_600SemiBold",
									fontSize: 13,
									color: colors.textSecondary,
									textAlign: rtl ? "right" : "left",
									writingDirection: rtl ? "rtl" : "ltr",
								}}
							>
								{t("assemblies.mine.title")}
							</Text>
							{pinned.status === "loading" ? (
								<Copy>{t("assemblies.mine.loading")}</Copy>
							) : null}
							{pinned.status === "error" ? (
								<>
									<Copy>{t(pinned.message)}</Copy>
									<Action
										label={t("common.retry")}
										disabled={busy}
										onPress={() =>
											void run(() => assembliesApi.pinned(account, setPinned))
										}
									/>
								</>
							) : null}
							{pinned.status === "ready" && !pinned.assemblies.length ? (
								<Copy>{t("assemblies.mine.empty")}</Copy>
							) : null}
							{pinned.status === "ready"
								? pinned.assemblies.map((assembly) => (
										<AssemblyCard
											key={assembly.id}
											account={account}
											assembly={assembly}
											busy={busy}
											onMeeting={(url) => void run(() => Linking.openURL(url))}
											onMembership={(action) =>
												void run(() => changeMembership(assembly, action))
											}
										>
											{assembly.can_manage ? (
												<Action
													label={t("assemblies.mine.manage")}
													disabled={busy}
													onPress={() => void run(() => open(assembly))}
												/>
											) : null}
										</AssemblyCard>
									))
								: null}
							<View
								style={{
									flexDirection: rtl ? "row-reverse" : "row",
									flexWrap: "wrap",
									gap: 8,
								}}
							>
								{(["in_person", "online"] as const).map((value) => (
									<Pressable
										key={value}
										accessibilityRole="tab"
										accessibilityState={{ selected: kind === value }}
										disabled={busy}
										onPress={() => setKind(value)}
										style={{
											paddingVertical: 8,
											paddingHorizontal: 16,
											borderRadius: 999,
											backgroundColor:
												kind === value ? colors.primary : "transparent",
										}}
									>
										<Text
											style={{
												fontFamily: "Inter_600SemiBold",
												fontSize: 13,
												color:
													kind === value ? "#FFFFFF" : colors.textSecondary,
											}}
										>
											{t(
												value === "in_person"
													? "assemblies.kind.in_person"
													: "assemblies.kind.online",
											)}
										</Text>
									</Pressable>
								))}
							</View>
							{kind === "in_person" ? (
								<>
									<Pressable
										accessibilityRole="button"
										accessibilityLabel={t("assemblies.discovery.changeCityRadius")}
										onPress={() => setChangeCity(!changeCity)}
									>
										<Text
											style={{
												fontFamily: "Inter_400Regular",
												fontSize: 12,
												color: colors.textSecondary,
											}}
										>
											{account.profile.city || t("assemblies.discovery.selectCity")} ·{" "}
											{t("assemblies.discovery.distance", { distance: radius })}
										</Text>
									</Pressable>
									{changeCity ? (
										<>
											<CityPicker />
											<View
												style={{
													flexDirection: rtl ? "row-reverse" : "row",
													flexWrap: "wrap",
													gap: 8,
												}}
											>
												{["10", "25", "50", "100"].map((r) => (
													<Pressable
														key={r}
														onPress={() => setRadius(r)}
														style={{
															padding: 10,
															borderRadius: 20,
															backgroundColor:
																r === radius ? colors.primary : "transparent",
														}}
													>
														<Text
															style={{
																color:
																	r === radius
																		? "#FFFFFF"
																		: colors.textSecondary,
															}}
														>
															{t("assemblies.discovery.distance", { distance: r })}
														</Text>
													</Pressable>
												))}
											</View>
											<Action
												label={t("assemblies.discovery.searchLocal")}
												disabled={busy}
												onPress={() => void run(load)}
											/>
										</>
									) : null}
								</>
							) : null}
							{kind === "online" ? (
								<Action
									label={t("assemblies.discovery.refresh")}
									disabled={busy || searching}
									onPress={() => void load()}
								/>
							) : null}
							{account.profile.experience === "starting" ? (
								<Copy>{t("assemblies.discovery.startingNotice")}</Copy>
							) : null}
							{kind === "in_person" && !hasAssemblyLocation(account.profile) ? (
								<Copy>{t("assemblies.discovery.cityRequired")}</Copy>
							) : null}
							<DiscoveryResults
								assemblies={unpinnedAssemblies(account, assemblies)}
								people={people}
								searched={searched}
								busy={busy}
								onOpen={(assembly) => void run(() => open(assembly))}
								onContact={(url) => void run(() => Linking.openURL(url))}
							/>
							{canCreateAssembly(account) ? (
								<Card>
									<Copy>{t("assemblies.creation.qahalTitle")}</Copy>
									<Field
										label={t("assemblies.creation.name")}
										value={creationName}
										onChange={setCreationName}
									/>
									<Copy>
										{account.profile.city ||
											t("assemblies.creation.cityInOnboarding")}
									</Copy>
									<Action
										label={t(createAssemblyLabel(kind))}
										disabled={busy || !creationName.trim()}
										onPress={() =>
											void run(async () => {
												const created = await productApi.request<Assembly>(
													"/assemblies",
													{
														method: "POST",
														body: { name: creationName.trim(), kind },
													},
												);
												setCreationName("");
												await refresh();
												await load();
												await open(created);
											})
										}
									/>
								</Card>
							) : account.profile.experience === "leader" &&
								!account.leader_verified ? (
								<Card>
									<Copy>{t("assemblies.endorsements.creationRequirement")}</Copy>
									<Field
										label={t("assemblies.endorsements.findLabel")}
										value={endorser}
										onChange={setEndorser}
									/>
									<Action
										label={t("assemblies.endorsements.find")}
										disabled={busy}
										onPress={() =>
											void run(async () => {
												setLeaders(await assembliesApi.leaders(endorser));
											})
										}
									/>
									{leaders.map((leader) => (
										<Action
											key={leader.id}
											disabled={busy}
											label={t("assemblies.endorsements.ask", { name: leader.name })}
											onPress={() =>
												void run(async () => {
													await productApi.request("/endorsements", {
														method: "POST",
														body: { leader_id: leader.id },
													});
													setLeaders([]);
												})
											}
										/>
									))}
								</Card>
							) : null}
						</>
					)}
					<Card>
						<Copy>{t("assemblies.workspace.hiddenByDefault")}</Copy>
						<Switch
							accessibilityLabel={t("assemblies.workspace.discoverable")}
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
					</Card>
					<Card>
						<Copy>{t("assemblies.workspace.shareContactCopy")}</Copy>
						<Switch
							accessibilityLabel={t("assemblies.workspace.shareContact")}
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
						{!account.providers.includes("telegram") ? (
							<Copy>{t("assemblies.workspace.linkTelegram")}</Copy>
						) : null}
					</Card>
					{canSeeEndorsements(account) ? (
						<Action
							label={t("assemblies.endorsements.list")}
							disabled={busy}
							onPress={() =>
								void run(async () => {
									setEndorsements(
										(
											await productApi.request<{
												endorsements: typeof endorsements;
											}>("/endorsements")
										).endorsements,
									);
								})
							}
						/>
					) : null}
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
													await productApi.request(`/endorsements/${item.id}`, {
														method: "PATCH",
														body: { state },
													});
													setEndorsements(
														(
															await productApi.request<{
																endorsements: typeof endorsements;
															}>("/endorsements")
														).endorsements,
													);
													await refresh();
												})
											}
										/>
									))
								: null}
						</Card>
					))}
					{account.settings.telegram_notifications === true ? (
						<Action
							label={t("assemblies.workspace.disableTelegramNotifications")}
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
					)}
					<Action
						label={t("assemblies.workspace.notifications")}
						disabled={busy}
						onPress={() =>
							void run(async () => {
								const result = await productApi.request<{
									notifications: { id: string; kind: string }[];
								}>("/account/notifications");
								setNotifications(result.notifications);
							})
						}
					/>
					{notifications.map((n) => (
						<Copy key={n.id}>{t(notificationText(n.kind))}</Copy>
					))}
				</>
			)}
		</Page>
	);
}
