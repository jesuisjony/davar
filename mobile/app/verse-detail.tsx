import { Stack } from "expo-router";
import { VerseDetailContent } from "@/src/screens/VerseDetailContent";

export default function VerseDetailScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "" }} />
      <VerseDetailContent />
    </>
  );
}
