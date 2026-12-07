export function qahalQuestionKey(id: string) {
	return `assemblies.qahal.questions.${id}`;
}

const STARTING_QUESTIONS = ["1", "3"] as const;
const EXPERIENCED_QUESTIONS = ["1", "2", "3", "4", "5", "6", "7"] as const;
export function qahalQuestionIds(
	experience: string | undefined,
): readonly string[] {
	return experience === "starting" ? STARTING_QUESTIONS : EXPERIENCED_QUESTIONS;
}

export function qahalOnboardingStep(account: {
	profile: {
		experience?: string;
		answers?: Record<string, boolean>;
		gender?: string;
		city?: string;
	};
	onboarding_complete: boolean;
}) {
	const profile = account.profile;
	if (!profile.experience) return "experience";
	if (
		qahalQuestionIds(profile.experience).some(
			(key) => profile.answers?.[key] === undefined,
		)
	)
		return "questions";
	if (!profile.gender) return "name";
	if (!profile.city) return "city";
	return account.onboarding_complete ? null : "visibility";
}
