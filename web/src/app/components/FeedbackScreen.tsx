import { telegram } from "@davar/shared/telegram";
import { supportUrl } from "@davar/shared/settingsResources";
import { useTranslation } from "../hooks/useTranslation";

interface FeedbackScreenProps {
	language: "en" | "es" | "he" | "fr";
	onBack: () => void;
}

export function FeedbackScreen({ language, onBack }: FeedbackScreenProps) {
	const { t } = useTranslation(language);

	return (
		<div className="legal-page">
			<div className="legal-hero">
				<div className="legal-hero-inner">
					<button className="legal-back" onClick={onBack} type="button">
						{t("navigation.backToApp")}
					</button>
					<h1 className="legal-title">{t("home.aboutItems.feedback")}</h1>
				</div>
			</div>

			<div className="legal-content feedback-content">
				<div className="legal-prose">
					{telegram.enabled ? <p>{t("feedback.telegramReminder")}</p> : null}
					<p>
						<a href={supportUrl()} target="_blank" rel="noopener noreferrer">
							{t(
								telegram.enabled
									? "feedback.telegramLink"
									: "support.emailAction",
							)}
						</a>
					</p>
				</div>
			</div>
		</div>
	);
}
