import type { CommentaryContext } from "@davar/shared/productContracts";
import { useCallback, useState } from "react";
import { parseRoutePath, type RouteScreen } from "../../utils/routeState";

export function useScreenNavigation() {
	const [currentScreen, setScreen] = useState<RouteScreen>(() => {
		if (typeof window === "undefined") return "verse";
		const screen =
			parseRoutePath(window.location.pathname)?.screen ?? "notFound";
		return screen === "settings" ? "verse" : screen;
	});
	const [commentaryContext, setCommentaryContext] =
		useState<CommentaryContext | null>(null);
	const setCurrentScreen = useCallback((screen: RouteScreen) => {
		setCommentaryContext(null);
		setScreen(screen);
	}, []);
	const openVerseCommentary = useCallback((context: CommentaryContext) => {
		setSettingsOpen(false);
		setCommentaryContext(context);
		setScreen("commentary");
	}, []);
	const [settingsOpen, setSettingsOpen] = useState(
		() =>
			typeof window !== "undefined" &&
			parseRoutePath(window.location.pathname)?.screen === "settings",
	);
	const handleOpenScreen = useCallback(
		(screen: RouteScreen) => {
			setSettingsOpen(screen === "settings");
			if (screen !== "settings") setCurrentScreen(screen);
		},
		[setCurrentScreen],
	);

	return {
		commentaryContext,
		openVerseCommentary,
		currentScreen,
		setCurrentScreen,
		settingsOpen,
		setSettingsOpen,
		handleOpenScreen,
	};
}
