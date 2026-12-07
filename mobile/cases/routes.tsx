import type { ComponentType } from "react";
import RouteAccount from "@/app/account";
import RouteAssemblies from "@/app/(tabs)/assemblies";
import RouteAuthCallback from "@/app/auth/callback";
import RouteBookmarks from "@/app/(tabs)/bookmarks";
import RouteCommentary from "@/app/(tabs)/commentary";
import RouteCommentarySources from "@/app/commentary-sources";
import RouteDonate from "@/app/donate";
import RouteExplore from "@/app/(tabs)/explore";
import RouteFullChapter from "@/app/full-chapter";
import RouteHome from "@/app/(tabs)/home";
import RouteIndex from "@/app/(tabs)/index";
import RouteModal from "@/app/modal";
import RoutePrivacy from "@/app/privacy";
import RouteSearch from "@/app/(tabs)/search";
import RouteSettings from "@/app/(tabs)/settings";
import RouteSources from "@/app/sources";
import RouteSplash from "@/app/splash";
import RouteSupport from "@/app/support";
import RouteTerms from "@/app/terms";
import RouteVerse from "@/app/(tabs)/verse";
import RouteVerseDetail from "@/app/verse-detail";
import RouteWidgets from "@/app/(tabs)/widgets";

const Stack = {
  Screen: (_: { name: string; component: ComponentType }) => null,
};

export function LynkeusRoutes() {
  return (
    <>
      <Stack.Screen name="account" component={RouteAccount} />
      <Stack.Screen name="assemblies" component={RouteAssemblies} />
      <Stack.Screen name="auth/callback" component={RouteAuthCallback} />
      <Stack.Screen name="bookmarks" component={RouteBookmarks} />
      <Stack.Screen name="commentary" component={RouteCommentary} />
      <Stack.Screen name="commentary-sources" component={RouteCommentarySources} />
      <Stack.Screen name="donate" component={RouteDonate} />
      <Stack.Screen name="explore" component={RouteExplore} />
      <Stack.Screen name="full-chapter" component={RouteFullChapter} />
      <Stack.Screen name="home" component={RouteHome} />
      <Stack.Screen name="index" component={RouteIndex} />
      <Stack.Screen name="modal" component={RouteModal} />
      <Stack.Screen name="privacy" component={RoutePrivacy} />
      <Stack.Screen name="search" component={RouteSearch} />
      <Stack.Screen name="settings" component={RouteSettings} />
      <Stack.Screen name="sources" component={RouteSources} />
      <Stack.Screen name="splash" component={RouteSplash} />
      <Stack.Screen name="support" component={RouteSupport} />
      <Stack.Screen name="terms" component={RouteTerms} />
      <Stack.Screen name="verse" component={RouteVerse} />
      <Stack.Screen name="verse-detail" component={RouteVerseDetail} />
      <Stack.Screen name="widgets" component={RouteWidgets} />
    </>
  );
}
