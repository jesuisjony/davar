import books from "../data/bym/books.json";

export const bymBooks = books;
export const bymCredit = "Bible de Yéhoshoua ha Mashiah, ANJC Production";
export const bymUrl = "https://bym.bible";

export type BymBook = {
  book_info: { book_id: string };
  chapters: { chapter: number; verses: { verse: number; bym: string }[] }[];
};

export function bymChapter(book: BymBook | null, id: string, chapter: number) {
  if (book?.book_info.book_id !== id) return null;
  return book.chapters.find((item) => item.chapter === chapter) ?? null;
}
