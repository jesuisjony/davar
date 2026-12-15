import { frenchTitle } from "@davar/shared/frenchReader";
import type { BesorahLanguage } from "@davar/shared/greekBesorah";
import { GREEK_BESORAH_BOOK_NAMES } from "@davar/shared/greekBesorah";
import { formatBookDisplayName } from "./bookNameFormatter";

export const BOOK_LABELS: Record<string, { hebrew: string; spanish: string }> =
	{
		genesis: { hebrew: "בראשית", spanish: "Génesis" },
		exodus: { hebrew: "שמות", spanish: "Éxodo" },
		leviticus: { hebrew: "ויקרא", spanish: "Levítico" },
		numbers: { hebrew: "במדבר", spanish: "Números" },
		deuteronomy: { hebrew: "דברים", spanish: "Deuteronomio" },
		joshua: { hebrew: "יהושע", spanish: "Josué" },
		judges: { hebrew: "שופטים", spanish: "Jueces" },
		samuel1: { hebrew: "שמואל א", spanish: "Samuel 1" },
		samuel2: { hebrew: "שמואל ב", spanish: "Samuel 2" },
		kings1: { hebrew: "מלכים א", spanish: "Reyes 1" },
		kings2: { hebrew: "מלכים ב", spanish: "Reyes 2" },
		isaiah: { hebrew: "ישעיהו", spanish: "Isaías" },
		jeremiah: { hebrew: "ירמיהו", spanish: "Jeremías" },
		ezekiel: { hebrew: "יחזקאל", spanish: "Ezequiel" },
		hosea: { hebrew: "הושע", spanish: "Oseas" },
		joel: { hebrew: "יואל", spanish: "Joel" },
		amos: { hebrew: "עמוס", spanish: "Amós" },
		obadiah: { hebrew: "עובדיה", spanish: "Abdías" },
		jonah: { hebrew: "יונה", spanish: "Jonás" },
		micah: { hebrew: "מיכה", spanish: "Miqueas" },
		nahum: { hebrew: "נחום", spanish: "Nahúm" },
		habakkuk: { hebrew: "חבקוק", spanish: "Habacuc" },
		zephaniah: { hebrew: "צפניה", spanish: "Sofonías" },
		haggai: { hebrew: "חגי", spanish: "Hageo" },
		zechariah: { hebrew: "זכריה", spanish: "Zacarías" },
		malachi: { hebrew: "מלאכי", spanish: "Malaquías" },
		psalms: { hebrew: "תהלים", spanish: "Salmos" },
		proverbs: { hebrew: "משלי", spanish: "Proverbios" },
		job: { hebrew: "איוב", spanish: "Job" },
		songofsolomon: { hebrew: "שיר השירים", spanish: "Cantares" },
		ruth: { hebrew: "רות", spanish: "Rut" },
		lamentations: { hebrew: "איכה", spanish: "Lamentaciones" },
		ecclesiastes: { hebrew: "קהלת", spanish: "Eclesiastés" },
		esther: { hebrew: "אסתר", spanish: "Ester" },
		daniel: { hebrew: "דניאל", spanish: "Daniel" },
		ezra: { hebrew: "עזרא", spanish: "Esdras" },
		nehemiah: { hebrew: "נחמיה", spanish: "Nehemías" },
		chronicles1: { hebrew: "דברי הימים א", spanish: "Crónicas 1" },
		chronicles2: { hebrew: "דברי הימים ב", spanish: "Crónicas 2" },
		matthew: { hebrew: "מתתיהו", spanish: "Mateo" },
		mark: { hebrew: "מרקוס", spanish: "Marcos" },
		luke: { hebrew: "לוקאס", spanish: "Lucas" },
		john: { hebrew: "יוחנן", spanish: "Juan" },
		acts: { hebrew: "מעשי השליחים", spanish: "Hechos" },
		romans: { hebrew: "רומים", spanish: "Romanos" },
		corinthians1: { hebrew: "קורינתים א", spanish: "Corintios 1" },
		corinthians2: { hebrew: "קורינתים ב", spanish: "Corintios 2" },
		galatians: { hebrew: "גלטים", spanish: "Gálatas" },
		ephesians: { hebrew: "אפסים", spanish: "Efesios" },
		philippians: { hebrew: "פיליפים", spanish: "Filipenses" },
		colossians: { hebrew: "קלוסים", spanish: "Colosenses" },
		thessalonians1: { hebrew: "תסלוניקים א", spanish: "Tesalonicenses 1" },
		thessalonians2: { hebrew: "תסלוניקים ב", spanish: "Tesalonicenses 2" },
		timothy1: { hebrew: "טימותי א", spanish: "Timoteo 1" },
		timothy2: { hebrew: "טימותי ב", spanish: "Timoteo 2" },
		titus: { hebrew: "טיטוס", spanish: "Tito" },
		philemon: { hebrew: "פילימון", spanish: "Filemón" },
		hebrews: { hebrew: "עברים", spanish: "Hebreos" },
		james: { hebrew: "יעקב", spanish: "Santiago" },
		peter1: { hebrew: "כפא א", spanish: "Pedro 1" },
		peter2: { hebrew: "כפא ב", spanish: "Pedro 2" },
		john1: { hebrew: "יוחנן א", spanish: "Juan 1" },
		john2: { hebrew: "יוחנן ב", spanish: "Juan 2" },
		john3: { hebrew: "יוחנן ג", spanish: "Juan 3" },
		jude: { hebrew: "יהודה", spanish: "Judas" },
		revelation: { hebrew: "סודות", spanish: "Apocalipsis" },
	};

type LoadedBook = {
	name: string;
	hebrew_name: string;
	spanish_name: string;
};

const findBook = <T extends LoadedBook>(book: string, books: T[]) =>
	books.find((item) => item.name.toLowerCase() === book.toLowerCase());

export function hebrewBookName(
	book: string,
	books: LoadedBook[],
	besorahLanguage: BesorahLanguage,
): string {
	const id = book.toLowerCase();
	if (besorahLanguage === "greek" && GREEK_BESORAH_BOOK_NAMES[id]) {
		return GREEK_BESORAH_BOOK_NAMES[id];
	}
	return findBook(book, books)?.hebrew_name ?? BOOK_LABELS[id]?.hebrew ?? book;
}

export function displayBookName(
	book: string,
	books: LoadedBook[],
	language: "en" | "es" | "he" | "fr",
): string {
	if (language === "fr") return frenchTitle(book);
	if (language !== "es") return formatBookDisplayName(book);
	const spanish =
		findBook(book, books)?.spanish_name ||
		BOOK_LABELS[book.toLowerCase()]?.spanish;
	return formatBookDisplayName(spanish || book);
}
