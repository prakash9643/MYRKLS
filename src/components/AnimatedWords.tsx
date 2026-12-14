// AnimatedWords.jsx — word-by-word reveal on scroll (React + Tailwind)
//
// Each word slides up out of a clipping mask and fades in, staggered, the first
// time the element scrolls into view. Respects prefers-reduced-motion.
//
// Props
//   as         Element to render: "span" (default), "h2", "p", ...
//   parts      [{ text, className? }]  Text segments; a part's className is
//              applied to each of its words (e.g. to colour one segment).
//   className  Classes for the wrapper element.
//   ariaLabel  Accessible text for screen readers (defaults to joined parts).
//   delay      Extra delay before the first word, in ms (default 0).
//   stagger    Delay between words, in ms (default 60).
//   duration   Per-word animation time, in ms (default 700).
//   once       Animate only the first time it enters view (default true).
import { createElement, useEffect, useMemo, useRef, useState } from "react";
import type { ElementType } from "react";

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

interface AnimatedWordPart {
	text: string;
	className?: string;
}

interface AnimatedWordsProps {
	as?: ElementType;
	parts?: AnimatedWordPart[];
	className?: string;
	ariaLabel?: string;
	delay?: number;
	stagger?: number;
	duration?: number;
	once?: boolean;
}

interface AnimatedWordToken {
	key: string;
	text: string;
	isSpace: boolean;
	className: string;
	index: number;
}

export default function AnimatedWords({
	as = "span",
	parts = [],
	className = "",
	ariaLabel,
	delay = 0,
	stagger = 60,
	duration = 700,
	once = true,
}: AnimatedWordsProps) {
	const Tag = as;
	const ref = useRef<HTMLElement | null>(null);
	const [visible, setVisible] = useState(false);

	useEffect(() => {
		const el = ref.current;
		if (!el) return;

		const reduceMotion =
			typeof window.matchMedia === "function" &&
			window.matchMedia("(prefers-reduced-motion: reduce)").matches;

		if (reduceMotion || typeof IntersectionObserver === "undefined") {
			setVisible(true);
			return;
		}

		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting) {
					setVisible(true);
					if (once) observer.disconnect();
				} else if (!once) {
					setVisible(false);
				}
			},
			{ threshold: 0.2 },
		);

		observer.observe(el);
		return () => observer.disconnect();
	}, [once]);

	// Split every part into word and whitespace tokens, numbering the words
	// across parts so the stagger runs continuously through the whole string.
	const tokens = useMemo<AnimatedWordToken[]>(() => {
		let wordIndex = 0;
		return parts.flatMap((part, p) =>
			part.text
				.split(/(\s+)/)
				.filter((t) => t !== "")
				.map((t, i) => {
					const isSpace = /^\s+$/.test(t);
					return {
						key: `${p}-${i}`,
						text: t,
						isSpace,
						className: part.className || "",
						index: isSpace ? -1 : wordIndex++,
					};
				}),
		);
	}, [parts]);

	const label = ariaLabel ?? parts.map((p) => p.text).join("");

	return createElement(
		Tag,
		{ ref, className },
		<>
			<span className="sr-only">{label}</span>
			<span aria-hidden="true">
				{tokens.map((t) =>
					t.isSpace ? (
						<span key={t.key}> </span>
					) : (
						// Outer span is the clipping mask; padding keeps descenders visible
						<span
							key={t.key}
							className="-mb-[0.14em] inline-block overflow-hidden pb-[0.14em] align-bottom"
						>
							<span
								className={`inline-block will-change-transform ${t.className}`}
								style={{
									transform: visible
										? "translateY(0)"
										: "translateY(110%)",
									opacity: visible ? 1 : 0,
									transition: `transform ${duration}ms ${EASE}, opacity ${duration}ms ${EASE}`,
									transitionDelay: `${delay + t.index * stagger}ms`,
								}}
							>
								{t.text}
							</span>
						</span>
					),
				)}
			</span>
		</>,
	);
}
