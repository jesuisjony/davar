import { useEffect, useState } from "react";
import { Linking, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { bymBooks, bymChapter, bymCredit, bymUrl, type BymBook } from "@davar/shared/bym";
import { staticDataRequest } from "@/src/services/api";
import { getColors } from "@/src/theme";
import { useAppStore } from "@/src/store/useAppStore";

export function BymReader({ color }: { color: string }) {
  const colors = getColors(useAppStore((state) => state.themeMode));
  const [open, setOpen] = useState(false);
  const [index, select] = useState(-1);
  const [number, setNumber] = useState(0);
  const [book, setBook] = useState<BymBook | null>(null);
  const [failed, setFailed] = useState(false);
  const selected = bymBooks[index];
  useEffect(() => {
    if (!selected) return;
    let current = true;
    staticDataRequest<BymBook>(`bym/${selected.book_id}.json`).then(
      (data) => { if (current) setBook(data); },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [selected]);
  const back = () => {
    if (number) setNumber(0);
    else if (selected) select(-1);
    else setOpen(false);
  };
  const chapter = selected && bymChapter(book, selected.book_id, number);
  const action = (label: string, press: () => void) => (
    <Pressable key={label} accessibilityRole="button" onPress={press}
      style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 6 }}>
      <Text style={{ color, fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
  return (
    <>
      {action("Français · BYM", () => setOpen(true))}
      {open && (
        <Modal visible onRequestClose={back}>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background, paddingHorizontal: 20 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              {selected && action("Retour", back)}
              {action("Fermer", () => setOpen(false))}
            </View>
            <Text accessibilityRole="header" style={{ color, fontSize: 22 }}>
              {selected?.bym_name ?? "Choisir un livre"} {number || ""}
            </Text>
            <Text accessibilityRole="link" onPress={() => void Linking.openURL(bymUrl)}
              style={{ color: colors.primaryDeep, textDecorationLine: "underline", paddingVertical: 14 }}>
              {bymCredit}
            </Text>
            <ScrollView key={index + ":" + number}>
              {!selected ? bymBooks.map((item, i) => action(item.bym_name, () => { setFailed(false); select(i); })) :
                !number ? Array.from({ length: selected.total_chapters }, (_, i) =>
                  action(`Chapitre ${i + 1}`, () => setNumber(i + 1))) :
                chapter ? chapter.verses.map((v) => (
                  <Text key={v.verse} selectable style={{ color, fontSize: 18, lineHeight: 30, writingDirection: "ltr" }}>
                    {v.verse} {v.bym}
                  </Text>
                )) : <Text style={{ color }}>{failed ? "Lecture indisponible" : "Chargement…"}</Text>}
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}
