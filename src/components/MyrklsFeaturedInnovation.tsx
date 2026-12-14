import { useState } from "react";
import { ArrowRight } from "lucide-react";

type Benefit = {
	num: string;
	label: string;
	result: string;
};

type ProductSpotlightProps = {
	/** Optional product image for the center panel. */
	imageSrc?: string;
	shopHref?: string;
	optionsHref?: string;
	/** Number of slides shown in the vertical pagination. */
	slideCount?: number;
};

const benefits: Benefit[] = [
	{ num: "01", label: "Fine Lines", result: "Smoother look" },
	{ num: "02", label: "Firmness", result: "More refined texture" },
	{ num: "03", label: "Skin Renewal", result: "Visible renewal" },
];

const actives = ["Stabilized Retinal", "Matrixyl® 3000", "Niacinamide"];

export function MyrklsFeaturedInnovation({
	imageSrc,
	shopHref = "#shop",
	optionsHref = "#options",
	slideCount = 4,
}: ProductSpotlightProps) {
	const [active, setActive] = useState(0);

	return (
		<section className="font-sans grid grid-cols-1 bg-[#A3A3A3] lg:min-h-[34rem] lg:grid-cols-[28%_1fr_36%] my-16">

			{/* Left: title panel */}
			<div className="relative z-10 flex min-w-0 bg-[#F8F6F5] px-5 py-8 sm:px-8 lg:px-0 lg:py-8">
				{/* Vertical pagination */}
				<div
					className="hidden flex-col justify-center gap-3 pl-6 lg:flex"
					role="tablist"
					aria-label="Product slides"
				>
					{Array.from({ length: slideCount }).map((_, i) => (
						<button
							key={i}
							type="button"
							role="tab"
							aria-selected={active === i}
							aria-label={`Go to slide ${i + 1}`}
							onClick={() => setActive(i)}
							className={`h-[9px] w-[9px] rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 ${
								active === i
									? "bg-neutral-900"
									: "bg-neutral-300"
							}`}
						/>
					))}
				</div>

				<div className="flex min-w-0 flex-col justify-center lg:pl-8 lg:pr-5">
					<h2 className="max-w-full break-words text-[34px] font-light leading-[1.08] tracking-tight text-neutral-900 sm:text-[42px] md:text-[46px] lg:text-[clamp(1.4rem,2.3vw,2.4rem)]">
						Retinal Skin
						<br />
						Renewal Serum
						<br />
						<span className="font-bold">
							INCARNATION
							<sup className="align-super text-[0.4em] font-medium">
								™
							</sup>
						</span>
					</h2>
					<p className="mt-3 max-w-[280px] text-[15px] leading-[1.4] text-neutral-800 sm:text-base">
						Advanced retinal + peptides for smoother,
						firmer-looking skin.
					</p>
				</div>

				{/* Notch that bleeds over the image panel */}
				<div
					aria-hidden
					className="absolute left-full top-[20%] hidden h-[60%] w-10 bg-[#F8F6F5] lg:block"
				/>
			</div>

			{/* Center: image */}
			<div className="relative min-h-[280px] bg-[#A3A3A3] sm:min-h-[340px] lg:min-h-0">
				{imageSrc && (
					<img
						src={imageSrc}
						alt="Incarnation Retinal Skin Renewal Serum"
						className="absolute inset-0 h-full w-full object-cover"
					/>
				)}
			</div>

			{/* Right: details panel */}
			<div className="flex flex-col justify-start bg-[#1A1A1A] px-5 py-8 text-white sm:px-8 lg:px-8 lg:py-8 xl:px-10">
				<h3 className="text-[32px] font-light leading-none tracking-tight sm:text-[38px]">
					INCARNATION
					<sup className="align-super text-[0.3em] font-normal">
						™
					</sup>
				</h3>
				<p className="mt-2 text-[16px] font-light text-neutral-200">
					Retinal Skin Renewal Serum
				</p>

				<hr className="mt-5 border-neutral-600" />

				<ul className="mt-4 space-y-3">
					{benefits.map((b) => (
						<li
							key={b.num}
							className="flex items-center text-sm sm:text-base"
						>
							<span className="w-10 shrink-0 text-xl font-semibold leading-none sm:w-12 sm:text-2xl">
								{b.num}
							</span>
							<span
								aria-hidden
								className="mr-3 h-7 w-px shrink-0 bg-neutral-500 sm:mr-4"
							/>
							<span className="w-[118px] shrink-0 text-[15px] font-semibold sm:w-[140px] sm:text-base">
								{b.label}
							</span>
							<span
								aria-hidden
								className="mr-2 text-neutral-400"
							>
								—
							</span>
							<span className="text-[13px] font-light text-neutral-100 sm:text-sm">
								{b.result}
							</span>
						</li>
					))}
				</ul>

				<hr className="mt-5 border-neutral-600" />

				<div className="mt-5">
					<p className="text-xs font-semibold uppercase tracking-[0.2em] text-neutral-200">
						Key actives
					</p>
					<ul className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm font-light text-neutral-100">
						{actives.map((a, i) => (
							<li
								key={a}
								className="flex items-center gap-3"
							>
								{i > 0 && (
									<span
										aria-hidden
										className="text-[10px]"
									>
										•
									</span>
								)}
								{a}
							</li>
						))}
					</ul>
				</div>

				<hr className="mt-5 border-neutral-600" />

				<div className="mt-5 flex items-baseline gap-3">
					<span className="text-[34px] font-bold leading-none tracking-tight">
						₹1,499
					</span>
					<s className="text-lg font-medium text-neutral-400">
						₹1,799
					</s>
				</div>

				<div className="mt-5 flex flex-wrap gap-2">
					<a
						href={shopHref}
						className="group flex h-11 items-center gap-2 rounded-[3px] bg-white px-4 text-[11px] font-bold uppercase tracking-[0.1em] text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1A]"
					>
						Shop Incarnation™
						<ArrowRight
							size={18}
							strokeWidth={2.25}
							className="transition-transform duration-200 group-hover:translate-x-0.5"
						/>
					</a>
					<a
						href={optionsHref}
						className="flex h-11 items-center rounded-[3px] border border-neutral-400 px-4 text-[11px] font-bold uppercase tracking-[0.1em] text-white transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1A]"
					>
						Select options
					</a>
				</div>
			</div>
		</section>
	);
}
