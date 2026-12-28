import { jest } from "@jest/globals";
import { installDefaultMocks } from "lynkeus-headless/mocks";

jest.mock("lucide-react-native", () =>
  jest.requireActual(
    require("path").resolve(
      __dirname,
      "../node_modules/lucide-react-native/dist/cjs/lucide-react-native.js",
    ),
  ),
);

installDefaultMocks({ network: "real", animations: "sync" });

process.env.EXPO_ROUTER_IMPORT_MODE = "sync";
const {
  getMockContext,
} = require("expo-router/build/testing-library/mock-config");
const React = require("react");
const viewModule = require("react-native/Libraries/Components/View/View");
const { Dimensions, Linking } = require("react-native");
const openURL = Linking.openURL.bind(Linking);
Linking.openURL = (url: string) =>
  url === "https://meeting.example.test/unavailable"
    ? Promise.reject(new Error("Cannot open meeting link"))
    : openURL(url);
const NativeView = viewModule.default;
viewModule.default = React.forwardRef(
  (props: { onLayout?: (event: unknown) => void }, ref: unknown) => {
    const { onLayout } = props;
    React.useLayoutEffect(() => {
      const { width, height } = Dimensions.get("window");
      onLayout?.({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
    }, []);
    return React.createElement(NativeView, { ...props, ref });
  },
);
const { ExpoRoot } = require("expo-router");
const routes = getMockContext(require("path").resolve(__dirname, "../app"));
require("lynkeus-agent/auto").auto({ token: process.env.LYNKEUS_TOKEN });
const App = () => React.createElement(ExpoRoot, { context: routes });

export { App };
