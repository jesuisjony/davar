import type { ProductClient } from "./productClient";

const messages = {
	en: ["Checking name…", "Name available", "Name already in use", "Couldn’t check this name"],
	es: ["Comprobando el nombre…", "Nombre disponible", "Nombre en uso", "No se pudo comprobar el nombre"],
	fr: ["Vérification du nom…", "Nom disponible", "Nom déjà utilisé", "Impossible de vérifier ce nom"],
	he: ["בודקים את השם…", "השם פנוי", "השם כבר בשימוש", "לא ניתן לבדוק את השם"],
};

export function checkAssemblyName(client: ProductClient, name: string, language: string, publish: (text: string) => void) {
	const copy = messages[language as keyof typeof messages] ?? messages.en;
	const display_name = name.trim();
	if (!display_name) {
		publish("");
		return;
	}
	publish(copy[0]);
	const controller = new AbortController();
	const { signal } = controller;
	const timer = setTimeout(async () => {
		try {
			const result = await client.request<{ available: boolean }>("/account/name-availability", {
				method: "POST", body: { display_name }, signal,
			});
			if (!signal.aborted) publish(copy[result.available ? 1 : 2]);
		} catch {
			if (!signal.aborted) publish(copy[3]);
		}
	}, 400);
	return () => {
		clearTimeout(timer);
		controller.abort();
	};
}
