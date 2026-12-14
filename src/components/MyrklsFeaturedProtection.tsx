import { ArrowRight } from "lucide-react";

type FeaturedProtectionProps = {
	/** Optional product image for the right-hand panel. */
	imageSrc?: string;
	imageAlt?: string;
	ctaHref?: string;
};

const GREEN = "#1C2919";
const ORANGE = "#FF5A1F";

export function MyrklsFeaturedProtection({
	imageSrc,
	imageAlt = "",
	ctaHref = "#sentinel",
}: FeaturedProtectionProps) {
	return (
		<section className="px-4 py-6 md:px-[2.5%] md:py-8">
			{/* Framed card */}
			<div className="mx-auto grid w-full max-w-[1400px] grid-cols-1 overflow-hidden rounded-3xl bg-[#FAF9F7] shadow-[0_12px_32px_rgba(28,41,25,0.12)] transition-shadow duration-300 hover:shadow-[0_16px_40px_rgba(28,41,25,0.16)] lg:min-h-[440px] lg:grid-cols-2">
				{/* Left: copy */}
				<div className="flex flex-col items-start justify-center px-5 py-8 text-left sm:px-8 sm:py-10 lg:px-10 lg:py-10 xl:px-14">
					<p
						className="text-[clamp(11px,1vw,15px)] font-semibold uppercase tracking-[0.17em]"
						style={{ color: ORANGE }}
					>
						Featured protection / 02
					</p>

					<h2
						className="mt-[clamp(16px,2vw,28px)] text-[clamp(34px,3.6vw,56px)] font-bold uppercase leading-[1.03] tracking-[-0.02em]"
						style={{ color: GREEN }}
					>
						Defence,
						<br />
						but make it
						<br />
						elegant.
					</h2>

					<p
						className="mt-[clamp(14px,1.8vw,26px)] text-[clamp(15px,1.45vw,22px)] tracking-[-0.01em]"
						style={{ color: GREEN }}
					>
						SENTINEL™ — Advanced Aqua Sunscreen
					</p>
					<p className="mt-2 text-[clamp(13px,1.1vw,16px)] text-[#55575a]">
						Lightweight daily protection with an elegant
						finish.
					</p>

					<hr className="mt-[clamp(14px,1.8vw,24px)] w-full max-w-[420px] border-neutral-300" />

					<ul className="mt-[clamp(12px,1.5vw,20px)] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[clamp(14px,1.25vw,19px)]">
						<li
							className="font-medium"
							style={{ color: ORANGE }}
						>
							SPF 50+
						</li>
						<li
							aria-hidden
							className="text-[0.6em] text-neutral-400"
						>
							•
						</li>
						<li
							className="font-medium"
							style={{ color: ORANGE }}
						>
							UVA / PA++++
						</li>
						<li
							aria-hidden
							className="text-[0.6em] text-neutral-400"
						>
							•
						</li>
						<li className="flex items-baseline gap-1.5">
							<span
								className="font-bold"
								style={{ color: GREEN }}
							>
								0.0%
							</span>
							<span className="text-[0.85em] uppercase text-[#6b6d70]">
								White cast
							</span>
						</li>
					</ul>

					<a
						href={ctaHref}
						className="group mt-[clamp(16px,2vw,28px)] inline-flex items-center gap-3 px-[clamp(20px,2.2vw,32px)] py-[clamp(11px,1.2vw,17px)] text-[clamp(12px,1.15vw,17px)] font-medium uppercase text-white transition-colors hover:bg-[#0f4a38] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2C5446] focus-visible:ring-offset-4 focus-visible:ring-offset-[#FAF6F1]"
						style={{ backgroundColor: GREEN }}
					>
						Discover the Sentinel
						<ArrowRight
							className="h-[1.1em] w-[1.1em] transition-transform duration-200 group-hover:translate-x-1"
							strokeWidth={1.75}
						/>
					</a>
				</div>

				{/* Right: media panel */}
				<div className="relative min-h-[260px] bg-[#D2D4D1] sm:min-h-[320px] lg:min-h-0">
					{imageSrc && (
						<img
							src={imageSrc}
							alt={imageAlt}
							className="absolute inset-0 h-full w-full object-cover"
						/>
					)}
				</div>
			</div>
		</section>
	);
}
