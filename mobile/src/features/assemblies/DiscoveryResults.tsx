import { telegram } from "@davar/shared/telegram";
import { Text, View } from "react-native";
import {
	Globe,
	MessageCircle,
	UserRound,
	Users,
} from "lucide-react-native";
import { assemblyDistanceBand } from "@davar/shared/assembliesPresentation";
import type { Assembly, AssemblyPerson } from "@davar/shared/productContracts";
import { useTranslation } from "@/src/i18n/useTranslation";
import { Card, useProductStyle } from "../product/ui";
import { ListRow, QuietButton } from "./v2Ui";

export function DiscoveryResults({
	assemblies,
	people,
	kind,
	searched,
	busy,
	onOpen,
	onContact,
	onChangeArea,
	onRefresh,
}: {
	assemblies: Assembly[];
	people: AssemblyPerson[];
	kind: "in_person" | "online";
	searched: boolean;
	busy: boolean;
	onOpen: (assembly: Assembly) => void;
	onContact: (url: string) => void;
	onChangeArea?: () => void;
	onRefresh?: () => void;
}) {
	const { colors, rtl } = useProductStyle();
	const { t } = useTranslation();

	return (
		<View style={{ gap: 16 }}>
			{assemblies.length > 0 ? (
				<View style={{ gap: 12 }}>
					{assemblies.map((assembly) => {
						const parts = [assembly.city || t("assemblies.kind.online")];
						if (assembly.distance_km !== null) {
							parts.push(t(assemblyDistanceBand(assembly.distance_km)));
						}
						if (assembly.can_manage) {
							parts.push(t("assemblies.discovery.yourQahal"));
						}
						return (
							<ListRow
								key={assembly.id}
								card
								testID={`assembly-row-${assembly.id}`}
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
								meta={parts.join(" · ")}
								onPress={() => onOpen(assembly)}
							/>
						);
					})}
				</View>
			) : null}

			{searched && !assemblies.length ? (
				<Card>
					<Text
						style={{
							fontFamily: "Inter_600SemiBold",
							fontSize: 16,
							color: colors.textPrimary,
							textAlign: rtl ? "right" : "left",
						}}
					>
						{kind === "online"
							? t("assemblies.v2.noOnlineTitle")
							: t("assemblies.v2.tryWiderArea")}
					</Text>
					<Text
						style={{
							fontFamily: "Inter_400Regular",
							fontSize: 14,
							lineHeight: 20,
							color: colors.textSecondary,
							textAlign: rtl ? "right" : "left",
						}}
					>
						{kind === "online"
							? t("assemblies.v2.noOnlineSubtitle")
							: t("assemblies.v2.noneInRadius")}
					</Text>
					{kind === "online" && onRefresh ? (
						<QuietButton
							label={t("assemblies.discovery.refresh")}
							disabled={busy}
							onPress={onRefresh}
						/>
					) : onChangeArea ? (
						<QuietButton
							label={t("assemblies.v2.changeArea")}
							disabled={busy}
							onPress={onChangeArea}
						/>
					) : null}
				</Card>
			) : null}

			{people.length > 0 ? (
				<View style={{ gap: 12 }}>
					<Text
						style={{
							fontFamily: "Inter_600SemiBold",
							fontSize: 13,
							color: colors.textSecondary,
							textAlign: rtl ? "right" : "left",
						}}
					>
						{t("assemblies.v2.peopleNearby")}
					</Text>
					{people.map((person) => (
						<ListRow
							key={person.id}
							card
							leading={
								<UserRound
									size={22}
									color={colors.primaryDeep}
									strokeWidth={1.7}
								/>
							}
							title={person.name}
							meta={person.area}
							trailing={
								telegram.enabled && person.contact_url ? (
									<MessageCircle
										size={18}
										color={colors.primaryDeep}
										strokeWidth={1.7}
									/>
								) : null
							}
							onPress={
								telegram.enabled && person.contact_url && !busy
									? () => onContact(person.contact_url!)
									: undefined
							}
						/>
					))}
				</View>
			) : null}
		</View>
	);
}
