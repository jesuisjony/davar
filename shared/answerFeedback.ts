import type { ProductClient } from "./productClient";
import type { AnswerFeedback } from "./productContracts";

type FeedbackState = Pick<AnswerFeedback, "rating" | "text"> & {
	status: "closed" | "editing" | "sending" | "failed" | "sent";
};

type FeedbackAction =
	| { type: "open"; rating: AnswerFeedback["rating"] }
	| { type: "text"; text: string }
	| { type: "cancel" | "sending" | "failed" | "sent" };

export const initialFeedback: FeedbackState = {
	status: "closed",
	rating: null,
	text: "",
};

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
			return { ...state, status: "editing", rating: action.rating };
		case "text":
			return { ...state, status: "editing", text: action.text };
		case "cancel":
			return initialFeedback;
		case "sent":
			return { ...initialFeedback, status: "sent" };
		case "sending":
		case "failed":
			return { ...state, status: action.type };
	}
}

export function sendAnswerFeedback(client: ProductClient, body: AnswerFeedback) {
	return client.request<{ ok: true }>("/answer-feedback", {
		method: "POST",
		body,
	});
}
