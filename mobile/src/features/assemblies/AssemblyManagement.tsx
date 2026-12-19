import { telegram } from "@davar/shared/telegram";
import { useState } from "react";
import { Linking, Text, View } from "react-native";
import {
	BadgeCheck,
	Calendar,
	Link2,
	UserPlus,
	UserRound,
	Users,
} from "lucide-react-native";
import type {
	Assembly,
	MembershipRequest,
} from "@davar/shared/productContracts";
import { genderLabel } from "@davar/shared/assembliesPresentation";
import { useTranslation } from "@/src/i18n/useTranslation";
import { useProductStyle } from "../product/ui";
import {
	BackLink,
	FactLine,
	ListRow,
	PrimaryButton,
	QuietButton,
	QuietTabs,
	SheetModal,
	V2Input,
} from "./v2Ui";

export type ManagementTab = "qahal" | "people" | "requests";

export function AssemblyManagement({
	selected,
	members,
	tab,
	setTab,
	name,
	setName,
	establishedYear,
	setEstablishedYear,
	meeting,
	setMeeting,
	busy,
	onSave,
	onDecide,
	onAddPerson,
}: {
	selected: Assembly;
	members: MembershipRequest[];
	tab: ManagementTab;
	setTab: (value: ManagementTab) => void;
	name: string;
	setName: (value: string) => void;
	establishedYear: string;
	setEstablishedYear: (value: string) => void;
	meeting: string;
	setMeeting: (value: string) => void;
	busy: boolean;
	onSave: (
		name: string,
		meeting: string,
		established_year: number | null,
	) => void;
	onDecide: (id: string, decision: "accepted" | "declined") => void;
	onAddPerson: (
		username: string,
		onAdded: () => void,
		onError: (error: string) => void,
	) => Promise<void>;
}) {
	const { colors, rtl } = useProductStyle();
	const { t } = useTranslation();
	const [selectedRequestId, setSelectedRequestId] = useState<string | null>(
		null,
	);
	const [addOpen, setAddOpen] = useState(false);
	const [addError, setAddError] = useState("");
	const [username, setUsername] = useState("");

	const acceptedMembers = members.filter((m) => m.state === "member");
	const pendingRequests = members.filter((m) => m.state === "requested");
	const activeRequest =
		pendingRequests.find((m) => m.id === selectedRequestId) ?? null;
	const activeGender = activeRequest
		? genderLabel(activeRequest.user.gender)
		: null;

	function parsedYear(): number | null {
		const trimmed = establishedYear.trim();
		if (!trimmed) return null;
		const parsed = Number.parseInt(trimmed, 10);
		return Number.isFinite(parsed) ? parsed : null;
	}

	async function handleAddPerson() {
		const handle = username.trim();
		if (!handle) return;
		setAddError("");
		await onAddPerson(
			handle,
			() => {
				setUsername("");
				setAddOpen(false);
			},
			setAddError,
		);
	}

	return (
		<View style={{ gap: 20 }}>
			<View style={{ gap: 4 }}>
				<Text
					accessibilityRole="header"
					style={{
						fontFamily: "Manrope_600SemiBold",
						fontSize: 28,
						color: colors.textPrimary,
						textAlign: rtl ? "right" : "left",
					}}
				>
					{t("assemblies.v2.manage.heading")}
				</Text>
				<Text
					style={{
						fontFamily: "Inter_400Regular",
						fontSize: 15,
						color: colors.textSecondary,
						textAlign: rtl ? "right" : "left",
					}}
				>
					{selected.name}
					{selected.city ? ` · ${selected.city}` : ""}
				</Text>
			</View>

			<QuietTabs
				active={tab}
				onSelect={(nextTab) => {
					setTab(nextTab);
					setSelectedRequestId(null);
				}}
				items={[
					{
						key: "qahal",
						label: t("assemblies.v2.manage.qahalTab"),
						testID: "manage-tab-qahal",
					},
					{
						key: "people",
						label: t("assemblies.v2.manage.peopleTab"),
						testID: "manage-tab-people",
					},
					{
						key: "requests",
						label: t("assemblies.v2.manage.requestsCountTab", {
							count: pendingRequests.length,
						}),
						testID: "manage-tab-requests",
					},
				]}
			/>

			{tab === "qahal" ? (
				<View style={{ gap: 18 }}>
					<V2Input
						testID="manage-name-input"
						label={t("assemblies.management.name")}
						value={name}
						onChange={setName}
						leading={<Users size={16} color={colors.textSecondary} />}
					/>
					<V2Input
						testID="manage-established-input"
						label={t("assemblies.v2.manage.establishedYear")}
						value={establishedYear}
						onChange={setEstablishedYear}
						placeholder="2019"
						keyboardType="number-pad"
						leading={<Calendar size={16} color={colors.textSecondary} />}
					/>
					<V2Input
						testID="manage-meeting-input"
						label={t("assemblies.management.meetingHttps")}
						value={meeting}
						onChange={setMeeting}
						placeholder="https://"
						leading={<Link2 size={16} color={colors.textSecondary} />}
					/>
					<View>
						{selected.city ? (
							<FactLine
								label={t("assemblies.v2.facts.place")}
								value={selected.city}
							/>
						) : null}
						<FactLine
							label={t("assemblies.card.meetingLink")}
							value={t("assemblies.v2.facts.membersOnly")}
						/>
					</View>
					<PrimaryButton
						testID="manage-save-button"
						label={t("assemblies.v2.manage.saveChanges")}
						disabled={busy || !name.trim()}
						onPress={() => onSave(name.trim(), meeting.trim(), parsedYear())}
					/>
				</View>
			) : tab === "people" ? (
				<View style={{ gap: 16 }}>
					<View>
						{acceptedMembers.map((member) => {
							const isLeader = member.is_leader;
							return (
								<ListRow
									key={member.id}
									leading={
										<UserRound
											size={22}
											color={colors.primaryDeep}
											strokeWidth={1.7}
										/>
									}
									title={member.user.name}
									meta={
										isLeader
											? `${t("assemblies.v2.facts.leader")} · ${t("assemblies.v2.facts.verified")}`
											: t("assemblies.membership.member")
									}
									trailing={
										isLeader ? (
											<BadgeCheck
												size={18}
												color={colors.primaryDeep}
												strokeWidth={1.7}
											/>
										) : null
									}
								/>
							);
						})}
					</View>
					<QuietButton
						testID="manage-add-person-trigger"
						label={t("assemblies.v2.manage.addPerson")}
						disabled={busy}
						onPress={() => {
							setAddError("");
							setAddOpen(true);
						}}
					/>
				</View>
			) : activeRequest ? (
				<View style={{ gap: 20 }}>
					<BackLink
						label={t("assemblies.v2.manage.requestsTab")}
						onPress={() => setSelectedRequestId(null)}
					/>
					<View style={{ gap: 4 }}>
						<Text
							accessibilityRole="header"
							style={{
								fontFamily: "Manrope_600SemiBold",
								fontSize: 28,
								color: colors.textPrimary,
								textAlign: rtl ? "right" : "left",
							}}
						>
							{activeRequest.user.name}
						</Text>
						<Text
							style={{
								fontFamily: "Inter_400Regular",
								fontSize: 15,
								color: colors.textSecondary,
								textAlign: rtl ? "right" : "left",
							}}
						>
							{t("assemblies.v2.manage.requestedToJoin", {
								name: selected.name,
							})}
						</Text>
					</View>
					<View>
						{activeGender ? (
							<FactLine
								label={t("assemblies.v2.facts.sex")}
								value={t(activeGender)}
							/>
						) : null}
						{activeRequest.user.age !== null &&
						activeRequest.user.age !== undefined ? (
							<FactLine
								label={t("assemblies.v2.facts.age")}
								value={String(activeRequest.user.age)}
							/>
						) : null}
						{telegram.enabled && activeRequest.user.contact_url ? (
							<FactLine
								label={t("assemblies.v2.facts.contact")}
								value={t("assemblies.discovery.contactTelegram")}
								tone="accent"
								onPress={() =>
									void Linking.openURL(activeRequest.user.contact_url!)
								}
							/>
						) : null}
					</View>
					<View style={{ gap: 8 }}>
						<PrimaryButton
							label={t("assemblies.management.accept")}
							disabled={busy}
							onPress={() => {
								onDecide(activeRequest.id, "accepted");
								setSelectedRequestId(null);
							}}
						/>
						<QuietButton
							centered
							label={t("assemblies.management.decline")}
							disabled={busy}
							onPress={() => {
								onDecide(activeRequest.id, "declined");
								setSelectedRequestId(null);
							}}
						/>
					</View>
				</View>
			) : (
				<View style={{ gap: 8 }}>
					{pendingRequests.length === 0 ? (
						<Text
							style={{
								fontFamily: "Inter_400Regular",
								fontSize: 15,
								color: colors.textSecondary,
								textAlign: rtl ? "right" : "left",
							}}
						>
							{t("assemblies.v2.manage.noRequests")}
						</Text>
					) : (
						pendingRequests.map((member) => {
							const memberGender = genderLabel(member.user.gender);
							const meta = [
								member.user.age
									? t("assemblies.management.age", { age: member.user.age })
									: null,
								memberGender ? t(memberGender) : null,
							]
								.filter(Boolean)
								.join(" · ");
							return (
								<ListRow
									key={member.id}
									leading={
										<UserRound
											size={22}
											color={colors.primaryDeep}
											strokeWidth={1.7}
										/>
									}
									title={member.user.name}
									meta={meta || t("assemblies.membership.requested")}
									onPress={() => setSelectedRequestId(member.id)}
								/>
							);
						})
					)}
				</View>
			)}

			<SheetModal
				testID="add-person-sheet"
				visible={addOpen}
				title={t("assemblies.v2.manage.addPerson")}
				closeLabel={t("assemblies.v2.close")}
				onClose={() => setAddOpen(false)}
			>
				<V2Input
					testID="add-person-username-input"
					label={t("assemblies.v2.manage.username")}
					value={username}
					onChange={setUsername}
					placeholder="@"
					leading={<UserPlus size={16} color={colors.textSecondary} />}
				/>
				<Text
					style={{
						fontFamily: "Inter_400Regular",
						fontSize: 13,
						color: colors.textSecondary,
						textAlign: rtl ? "right" : "left",
					}}
				>
					{t("assemblies.v2.manage.addPersonHint", { name: selected.name })}
				</Text>
				{addError ? (
					<Text accessibilityRole="alert" style={{ color: "#D4183D" }}>
						{t(addError)}
					</Text>
				) : null}
				<PrimaryButton
					testID="add-person-submit-button"
					label={t("assemblies.v2.manage.addPerson")}
					disabled={busy || !username.trim()}
					onPress={() => void handleAddPerson()}
				/>
			</SheetModal>
		</View>
	);
}
