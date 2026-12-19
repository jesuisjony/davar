import { type ReactNode, useState } from "react";
import { Text, View } from "react-native";
import { LockKeyhole } from "lucide-react-native";
import { canRequestAssembly } from "@davar/shared/assembliesPresentation";
import type { Account, Assembly } from "@davar/shared/productContracts";
import { useTranslation } from "@/src/i18n/useTranslation";
import { useProductStyle } from "../product/ui";
import { FactLine, PrimaryButton, QuietButton, SheetModal } from "./v2Ui";

export function AssemblyCard({
	account,
	assembly,
	busy,
	onMeeting,
	onMembership,
	children,
}: {
	account: Account;
	assembly: Assembly;
	busy: boolean;
	onMeeting: (url: string) => void;
	onMembership: (action: "join" | "leave") => void;
	children?: ReactNode;
}) {
	const { colors, rtl } = useProductStyle();
	const { t } = useTranslation();
	const [leaveOpen, setLeaveOpen] = useState(false);
	const meetingUrl = assembly.meeting_url;

	const isRequested = assembly.member_state === "requested";
	const isMember = assembly.member_state === "member";
	const subtitle = isRequested
		? t("assemblies.v2.detail.pendingSubtitle")
		: `${
				isMember
					? t("assemblies.membership.member")
					: assembly.kind === "online"
						? t("assemblies.v2.onlineAssembly")
						: t("assemblies.v2.localAssembly")
			}${assembly.city ? ` · ${assembly.city}` : ""}`;

	return (
		<View style={{ gap: 20 }}>
			<View style={{ gap: 6 }}>
				<Text
					accessibilityRole="header"
					style={{
						fontFamily: "Manrope_600SemiBold",
						fontSize: 28,
						lineHeight: 33,
						color: colors.textPrimary,
						textAlign: rtl ? "right" : "left",
					}}
				>
					{isRequested ? t("assemblies.membership.requested") : assembly.name}
				</Text>
				<Text
					style={{
						fontFamily: "Inter_400Regular",
						fontSize: 15,
						lineHeight: 22,
						color: colors.textSecondary,
						textAlign: rtl ? "right" : "left",
					}}
				>
					{subtitle}
				</Text>
			</View>

			<View>
				{isRequested ? (
					<>
						<FactLine
							label={t("assemblies.v2.facts.assembly")}
							value={assembly.name}
						/>
						<FactLine
							label={t("assemblies.v2.facts.status")}
							value={t("assemblies.v2.facts.underReview")}
							tone="warning"
						/>
					</>
				) : null}

				{assembly.leader_name ? (
					<FactLine
						label={t("assemblies.v2.facts.leader")}
						value={`${assembly.leader_name} · ${t("assemblies.v2.facts.verified")}`}
					/>
				) : null}

				{assembly.established_year ? (
					<FactLine
						label={t("assemblies.v2.facts.established")}
						value={String(assembly.established_year)}
					/>
				) : null}

				<FactLine
					label={t("assemblies.v2.facts.place")}
					value={assembly.city || t("assemblies.kind.online")}
				/>

				<FactLine
					label={t("assemblies.v2.facts.members")}
					value={t("assemblies.v2.facts.peopleCount", {
						count: assembly.member_count,
					})}
				/>

				{meetingUrl ? (
					<FactLine
						label={t("assemblies.card.meetingLink")}
						value={meetingUrl}
						tone="accent"
						onPress={() => onMeeting(meetingUrl)}
					/>
				) : null}
			</View>

			<View
				style={{
					flexDirection: rtl ? "row-reverse" : "row",
					alignItems: "flex-start",
					gap: 8,
				}}
			>
				<LockKeyhole
					size={14}
					color={colors.textSecondary}
					style={{ marginTop: 2 }}
				/>
				<Text
					style={{
						flex: 1,
						fontFamily: "Inter_400Regular",
						fontSize: 13,
						lineHeight: 19,
						color: colors.textSecondary,
						textAlign: rtl ? "right" : "left",
					}}
				>
					{isMember
						? t("assemblies.v2.detail.memberLinkNote")
						: isRequested
							? t("assemblies.v2.detail.oneAssemblyNote")
							: t("assemblies.v2.detail.privateMeetingNote")}
				</Text>
			</View>

			<View style={{ gap: 10 }}>
				{meetingUrl ? (
					<PrimaryButton
						label={t("assemblies.card.openMeeting")}
						disabled={busy}
						onPress={() => onMeeting(meetingUrl)}
					/>
				) : null}
				{canRequestAssembly(account, assembly) ? (
					<PrimaryButton
						testID="assembly-request-join"
						label={t("assemblies.card.join")}
						disabled={busy}
						onPress={() => onMembership("join")}
					/>
				) : null}
				{!assembly.can_manage && isRequested ? (
					<QuietButton
						testID="assembly-withdraw-trigger"
						centered
						disabled={busy}
						label={t("assemblies.v2.withdraw.action")}
						onPress={() => setLeaveOpen(true)}
					/>
				) : null}
				{!assembly.can_manage && isMember ? (
					<QuietButton
						centered
						disabled={busy}
						label={t("assemblies.card.leave")}
						onPress={() => setLeaveOpen(true)}
					/>
				) : null}
				{children}
			</View>

			<SheetModal
				testID="withdraw-confirm-sheet"
				visible={leaveOpen}
				title={t(
					isMember ? "assemblies.card.leave" : "assemblies.v2.withdraw.title",
				)}
				closeLabel={t("assemblies.v2.close")}
				onClose={() => setLeaveOpen(false)}
			>
				<Text
					style={{
						fontFamily: "Inter_400Regular",
						fontSize: 15,
						lineHeight: 22,
						color: colors.textSecondary,
						textAlign: rtl ? "right" : "left",
					}}
				>
					{t(
						isMember
							? "assemblies.v2.leave.body"
							: "assemblies.v2.withdraw.body",
						{ name: assembly.name },
					)}
				</Text>
				<View style={{ gap: 8 }}>
					<PrimaryButton
						testID="withdraw-confirm-button"
						destructive
						disabled={busy}
						label={t(
							isMember
								? "assemblies.v2.leave.confirm"
								: "assemblies.v2.withdraw.confirm",
						)}
						onPress={() => {
							setLeaveOpen(false);
							onMembership("leave");
						}}
					/>
					<QuietButton
						testID="withdraw-cancel-button"
						centered
						disabled={busy}
						label={t("assemblies.v2.withdraw.cancel")}
						onPress={() => setLeaveOpen(false)}
					/>
				</View>
			</SheetModal>
		</View>
	);
}
