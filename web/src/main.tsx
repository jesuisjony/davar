import { createRoot } from "react-dom/client";
import App from "./app/App";
import { ErrorBoundary } from "./app/components/ErrorBoundary";
import { mountAfterFonts } from "./readerFonts";
import "./styles/index.css";

const rootElement = document.getElementById("root");

if (!rootElement) {
	throw new Error("Root element #root not found");
}

const ready = (
	globalThis as typeof globalThis & {
		__davarReaderFonts?: Promise<void>;
	}
).__davarReaderFonts;

mountAfterFonts(ready, () => {
	createRoot(rootElement).render(
		<ErrorBoundary>
			<App />
		</ErrorBoundary>,
	);
});
