import type { ProductClient } from "./productClient";
import type { AnswerFeedback, ChatMessage } from "./productContracts";

type FeedbackState = Pick<AnswerFeedback, "rating" | "text"> & {
	status: "closed" | "editing" | "sending" | "failed" | "sent" | "dismissed";
};

type FeedbackAction =
	| { type: "open"; rating: AnswerFeedback["rating"] }
	| { type: "text"; text: string }
	| { type: "cancel" | "sending" | "failed" | "sent" | "dismissed" };

export const initialFeedback: FeedbackState = {
	status: "closed",
	rating: null,
	text: "",
};

export const feedbackConfirmationMs = 2200;

export function scheduleFeedbackDismissal(dispatch: (action: FeedbackAction) => void) {
	const timer = setTimeout(() => dispatch({ type: "dismissed" }), feedbackConfirmationMs);
	return () => clearTimeout(timer);
}

export function canSendFeedback(state: FeedbackState) {
	return (
		(state.status === "editing" || state.status === "failed") &&
		(state.rating !== null || state.text.trim() !== "")
	);
}

export function feedbackReducer(
	state: FeedbackState,
	action: FeedbackAction,
): FeedbackState {
	switch (action.type) {
		case "open":
			return { ...state, status: "editing", rating: state.rating === action.rating ? null : action.rating };
		case "text":
			return { ...state, status: "editing", text: action.text };
		case "cancel":
			return initialFeedback;
		case "sent":
		case "dismissed":
			return { ...initialFeedback, status: action.type };
		case "sending":
		case "failed":
			return { ...state, status: action.type };
	}
}

export async function sendAnswerFeedback(
	client: ProductClient,
	message: ChatMessage,
	state: FeedbackState,
	dispatch: (action: FeedbackAction) => void,
	app: Pick<AnswerFeedback, "locale" | "platform" | "app_version">,
) {
	if (!canSendFeedback(state)) return;
	dispatch({ type: "sending" });
	try {
		await client.request("/answer-feedback", {
			method: "POST",
			body: {
				...app,
				message_id: message.id,
				rating: state.rating,
				text: state.text.trim(),
				prompt_version: message.generation?.prompt_version ?? null,
			} satisfies AnswerFeedback,
		});
		dispatch({ type: "sent" });
	} catch {
		dispatch({ type: "failed" });
	}
}
