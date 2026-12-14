// GlobalScience.jsx — MYRKLS "Global Science Network" section (React + Tailwind)

import AnimatedWords from "./AnimatedWords";
import type { CSSProperties } from "react";

// Uses the `font-inter` utility from your Tailwind theme (--font-inter).

const BLUE = "#1a9ae2";
const BLUE_SOFT = "#6bb8ee";

// Geometry is drawn in the reference image's own 1600 x 842 coordinate space.
// Three flat-top hexagons: A (left), C (lower middle), B (upper right).
const HEX_A = [
	[549, 514],
	[598, 425],
	[710, 425],
	[762, 514],
	[710, 605],
	[598, 605],
];
const HEX_C = [
	[710, 605],
	[762, 514],
	[873, 514],
	[925, 605],
	[873, 697],
	[762, 697],
];
const HEX_B = [
	[873, 514],
	[925, 425],
	[1027, 425],
	[1077, 514],
	[1027, 605],
	[925, 605],
];

// Heavier, solid bonds
const SOLID = [
	[
		[549, 514],
		[598, 425],
	],
	[
		[762, 514],
		[710, 605],
	],
];

// Dashed bonds (hexagon edges that aren't solid, de-duplicated)
const DASHED = [
	// A
	[
		[598, 425],
		[710, 425],
	],
	[
		[710, 425],
		[762, 514],
	],
	[
		[710, 605],
		[598, 605],
	],
	[
		[598, 605],
		[549, 514],
	],
	// C
	[
		[762, 514],
		[873, 514],
	],
	[
		[873, 514],
		[925, 605],
	],
	[
		[925, 605],
		[873, 697],
	],
	[
		[873, 697],
		[762, 697],
	],
	[
		[762, 697],
		[710, 605],
	],
	// B
	[
		[873, 514],
		[925, 425],
	],
	[
		[925, 425],
		[1027, 425],
	],
	[
		[1027, 425],
		[1077, 514],
	],
	[
		[1077, 514],
		[1027, 605],
	],
	[
		[1027, 605],
		[925, 605],
	],
	// Branches
	[
		[549, 514],
		[457, 514],
	], // France
	[
		[925, 425],
		[873, 334],
	], // Germany
	[
		[1027, 425],
		[1083, 318],
	], // Switzerland
	[
		[1077, 514],
		[1169, 514],
	], // India
	[
		[873, 697],
		[928, 794],
	], // Spain
];

// Filled nodes at the open ends of the branches
const END_NODES = [
	[457, 514],
	[873, 334],
	[1169, 514],
	[928, 794],
];

// Hollow rings: hexagon centres + Switzerland's branch end
const RINGS = [
	{ cx: 656, cy: 514, r: 12, stroke: BLUE_SOFT },
	{ cx: 819, cy: 605, r: 12, stroke: BLUE_SOFT },
	{ cx: 1083, cy: 318, r: 11, stroke: BLUE },
];

// x / y = top-left of the label (the little square marker) in artboard space
const LABELS = [
	{
		id: "de",
		title: "GERMANY",
		subtitle: "Pigment Science",
		chip: "SymWhite® 377 · Ectoin®",
		x: 556,
		y: 217,
	},
	{
		id: "ch",
		title: "SWITZERLAND",
		subtitle: "Longevity Technology",
		chip: "Neodermyl®",
		x: 1121,
		y: 217,
	},
	{
		id: "fr",
		title: "FRANCE",
		subtitle: "Peptide Innovation",
		chip: "Matrixyl® · AQUAXYL™",
		x: 151,
		y: 450,
	},
	{
		id: "in",
		title: "INDIA",
		subtitle: "Botanical Intelligence",
		chip: "Standardized Haritaki",
		x: 1198,
		y: 445,
	},
	{
		id: "kr",
		title: "SOUTH KOREA",
		subtitle: "Nanovesicles",
		chip: "Nanovesicles",
		x: 297,
		y: 665,
	},
	{
		id: "es",
		title: "SPAIN",
		subtitle: "Peptide Science",
		chip: "Juveleven™",
		x: 1022,
		y: 660,
	},
];

// Desktop frame (crops the empty margins of the artboard)
const FRAME = { x: 130, y: 205, w: 1380, h: 620 };

function Molecule({ viewBox }: { viewBox: string }) {
	const nodes = new Map<string, [number, number]>();
	[HEX_A, HEX_B, HEX_C].forEach((hex) =>
		hex.forEach(([x, y]) => nodes.set(`${x},${y}`, [x, y])),
	);
	END_NODES.forEach(([x, y]) => nodes.set(`${x},${y}`, [x, y]));

	return (
		<svg
			viewBox={viewBox}
			className="block h-auto w-full"
			role="img"
			aria-label="Molecule linking France, Germany, Switzerland, India, Spain and South Korea"
		>
			<g fill="none" stroke={BLUE} strokeLinejoin="round">
				<g strokeWidth="3.5" strokeDasharray="12 8">
					{DASHED.map(([a, b], i) => (
						<line
							key={i}
							x1={a[0]}
							y1={a[1]}
							x2={b[0]}
							y2={b[1]}
						/>
					))}
					{/* South Korea tail */}
					<polyline points="762,697 730,755 690,755" />
				</g>
				<g strokeWidth="4.5" strokeLinecap="round">
					{SOLID.map(([a, b], i) => (
						<line
							key={i}
							x1={a[0]}
							y1={a[1]}
							x2={b[0]}
							y2={b[1]}
						/>
					))}
				</g>
			</g>

			<g fill={BLUE}>
				{[...nodes.values()].map(([x, y]) => (
					<circle key={`${x}-${y}`} cx={x} cy={y} r="8.5" />
				))}
			</g>

			<g fill="#f4f8fc" strokeWidth="3.5">
				{RINGS.map((r) => (
					<circle
						key={`${r.cx}-${r.cy}`}
						cx={r.cx}
						cy={r.cy}
						r={r.r}
						stroke={r.stroke}
					/>
				))}
			</g>
		</svg>
	);
}

interface LabelProps {
	title: string;
	subtitle: string;
	chip: string;
	className?: string;
	style?: CSSProperties;
}

function Label({ title, subtitle, chip, className = "", style }: LabelProps) {
	return (
		<div className={className} style={style}>
			<div className="flex items-center gap-[0.55em]">
				<span
					className="inline-block h-[0.47em] w-[0.47em] shrink-0"
					style={{ background: BLUE }}
				/>
				<AnimatedWords
					ariaLabel={title}
					className="font-medium uppercase leading-none tracking-[-0.01em] text-[#0c1a30]"
					parts={[{ text: title }]}
				/>
			</div>

			<div className="mt-[0.1em] pl-[1.05em] text-[max(0.75em,10px)] font-normal leading-[1.1] text-[#1a8fea]">
				<AnimatedWords
					as="span"
					ariaLabel={subtitle}
					className="block"
					parts={[{ text: subtitle }]}
				/>
			</div>

			<div className="mt-[0.25em] pl-[0.85em]">
				<span className="inline-block rounded-[0.3em] bg-[#e2ecf6] px-[0.55em] py-[0.25em] text-[max(0.68em,9px)] font-normal leading-[1.2] text-[#0c1a30] shadow-[0_2px_8px_rgba(30,90,160,0.06)]">
					<AnimatedWords
						as="span"
						ariaLabel={chip}
						className="whitespace-nowrap"
						parts={[{ text: chip }]}
					/>
				</span>
			</div>
		</div>
	);
}

export function MyrklsGlobalScienceNetwork() {
	return (
		<section className="font-inter w-full px-4 py-7 sm:px-6 sm:py-8 lg:py-9">
			<div className="mx-auto max-w-5xl">
				<header className="mx-auto max-w-3xl text-center">
					<AnimatedWords
						as="h2"
						ariaLabel="Global Science Network"
						className="text-xl font-medium uppercase leading-[1.1] tracking-[-0.02em] text-[#111111] sm:text-2xl lg:text-4xl"
						parts={[
							{ text: "Global Science " },
							{
								text: "Network",
								className: "text-[#1A9AE2]",
							},
						]}
					/>
					<p className="mt-1.5 mb-6 text-[11px] leading-relaxed text-[#6b6b6b] sm:mb-7 sm:text-xs lg:mb-8 lg:text-sm">
						<AnimatedWords
							as="span"
							ariaLabel="From European peptide technology to Korean biotech and Indian botanicals."
							className="block"
							parts={[
								{
									text: "From European peptide technology to Korean biotech and Indian botanicals.",
								},
							]}
						/>
						<AnimatedWords
							as="span"
							ariaLabel="Different origins. One formulation philosophy."
							className="block"
							parts={[
								{
									text: "Different origins. One formulation philosophy.",
								},
							]}
						/>
					</p>
				</header>

				{/* Desktop: full diagram with labels placed on the artboard */}
				<div
					className="relative mx-auto mt-5 hidden xl:block"
					style={{ containerType: "inline-size" }}
				>
					<Molecule
						viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.w} ${FRAME.h}`}
					/>
					{LABELS.map((l) => (
						<Label
							key={l.id}
							{...l}
							className="absolute"
							style={{
								left: `${((l.x - FRAME.x) / FRAME.w) * 100}%`,
								top: `${((l.y - FRAME.y) / FRAME.h) * 100}%`,
								fontSize: "1.8cqw",
							}}
						/>
					))}
				</div>

				{/* Mobile & tablet: molecule on its own, labels in a grid below */}
				<div className="mt-5 xl:hidden">
					<div className="mx-auto max-w-[320px]">
						<Molecule viewBox="430 295 770 520" />
					</div>
					<div className="mx-auto mt-4 grid max-w-xl grid-cols-2 gap-x-3 gap-y-3 text-xs sm:grid-cols-3 sm:gap-x-5 sm:gap-y-4">
						{LABELS.map((l) => (
							<Label key={l.id} {...l} />
						))}
					</div>
				</div>
			</div>
		</section>
	);
}
