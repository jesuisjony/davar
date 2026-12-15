import {
	type BymBook,
	bymBooks,
	bymChapter,
	bymCredit,
	bymUrl,
} from "@davar/shared/bym";
import { useEffect, useState } from "react";
import { fetchJson } from "../services/staticDataFetch";

export function BymReader() {
	const [index, select] = useState(-1);
	const [number, setNumber] = useState(1);
	const [book, setBook] = useState<BymBook | null>(null);
	const [failed, setFailed] = useState(false);
	const selected = bymBooks[index];
	useEffect(() => {
		if (!selected) return;
		let current = true;
		fetchJson<BymBook>(`/data/bym/${selected.book_id}.json`).then(
			(data) => {
				if (current) setBook(data);
			},
			() => {
				if (current) setFailed(true);
			},
		);
		return () => {
			current = false;
		};
	}, [selected]);
	const chapter = selected && bymChapter(book, selected.book_id, number);
	return (
		<section lang="fr" dir="ltr" className="py-3">
			<label className="flex items-center justify-between gap-2">
				Français · BYM
				<select
					className="max-w-[55%] bg-transparent"
					value={index}
					onChange={(event) => {
						setFailed(false);
						select(Number(event.target.value));
						setNumber(1);
					}}
				>
					<option value={-1}>Choisir un livre</option>
					{bymBooks.map((item, i) => (
						<option key={item.book_id} value={i}>
							{item.bym_name}
						</option>
					))}
				</select>
			</label>
			{selected && (
				<>
					<label className="my-3 flex justify-between">
						Chapitre
						<select
							className="bg-transparent"
							value={number}
							onChange={(event) => setNumber(Number(event.target.value))}
						>
							{Array.from(
								{ length: selected.total_chapters },
								(_, i) => i + 1,
							).map((chapterNumber) => (
								<option key={chapterNumber}>{chapterNumber}</option>
							))}
						</select>
					</label>
					<a href={bymUrl} className="text-sm underline">
						{bymCredit}
					</a>
					{chapter ? (
						<article
							key={`${selected.book_id}-${number}`}
							className="mt-3 max-h-[55vh] overflow-y-auto leading-8"
						>
							{chapter.verses.map((v) => (
								<p key={v.verse}>
									<sup>{v.verse}</sup> {v.bym}
								</p>
							))}
						</article>
					) : (
						<p role="status">
							{failed ? "Lecture indisponible" : "Chargement…"}
						</p>
					)}
				</>
			)}
		</section>
	);
}
