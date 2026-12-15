import { bymCredit, bymUrl } from "@davar/shared/bym";
import { Linking, Text, type StyleProp, type TextStyle } from "react-native";

export function BymAttribution({ style }: { style: StyleProp<TextStyle> }) {
  return (
    <Text accessibilityRole="link" style={style} onPress={() => void Linking.openURL(bymUrl)}>
      {bymCredit}
    </Text>
  );
}
