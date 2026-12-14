import { ArrowRight } from "lucide-react";

type PhilosophyItem = {
	num: string;
	title: string;
	desc: string;
};

type FormulationPhilosophyProps = {
	/** Optional image for the right-hand media panel. */
	imageSrc?: string;
	/** Destination of the "Explore our science" button. */
	ctaHref?: string;
};

const items: PhilosophyItem[] = [
	{
		num: "01",
		title: "Active Intelligence",
		desc: "Globally sourced technologies, selected for a reason.",
	},
	{
		num: "02",
		title: "Precision Chemistry",
		desc: "Multiple actives. Thoughtfully combined.",
	},
	{
		num: "03",
		title: "Skin Longevity",
		desc: "Science-led care for renewal, recovery and protection.",
	},
];

export function MyrklsScienceSection({
	imageSrc,
	ctaHref = "#science",
}: FormulationPhilosophyProps) {
	return (
		<section className="font-sans px-4 py-6 md:px-[2.5%] md:py-8">

			<div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-3 lg:grid-cols-2">
				{/* Left column */}
				<div className="flex flex-col gap-3">
					{/* Headline card */}
					<div className="rounded-3xl bg-[#FAF9F7] p-5 shadow-[0_12px_32px_rgba(28,41,25,0.12)] transition-shadow duration-300 hover:shadow-[0_16px_40px_rgba(28,41,25,0.16)] md:px-6 md:py-6">
						<p className="text-[15px] font-semibold uppercase tracking-tight text-[#1C2919]">
							Our formulation philosophy
						</p>
						<h2 className="font-sans mt-2 text-[clamp(34px,3.6vw,56px)] font-bold uppercase leading-[1.03] tracking-[-0.02em] text-[#1C2919]">
							Not magic.
							<br />
							Just molecules.
						</h2>
						<p className="mt-3 text-[14px] text-[#495447] sm:text-[15px]">
							Advanced chemistry. Global innovation.
							Formulated with purpose.
						</p>
					</div>

					{/* List card */}
					<ul className="rounded-3xl bg-[#FAF9F7] px-5 py-4 shadow-[0_12px_32px_rgba(28,41,25,0.12)] transition-shadow duration-300 hover:shadow-[0_16px_40px_rgba(28,41,25,0.16)] md:px-6">
						{items.map((item, i) => (
							<li
								key={item.num}
								className={`flex gap-4 py-3 ${
									i !== items.length - 1
										? "border-b border-[#DFE0DA]"
										: ""
								} ${i === 0 ? "pt-2" : ""} ${
									i === items.length - 1
										? "pb-2"
										: ""
								}`}
							>
								<span className="font-sans w-8 shrink-0 text-[27px] leading-none text-[#5B6546]">
									{item.num}
								</span>
								<div>
									<p className="font-sans text-[14px] uppercase leading-none text-[#7C846B]">
										/ Science
									</p>
									<h3 className="mt-1 text-[16px] font-bold uppercase leading-tight tracking-tight text-[#1C2919]">
										{item.title}
									</h3>
									<p className="mt-0.5 text-[13px] text-[#495447]">
										{item.desc}
									</p>
								</div>
							</li>
						))}
					</ul>
				</div>

				{/* Right media panel */}
				<div className="relative min-h-[300px] overflow-hidden rounded-3xl bg-[#D2D4D1] shadow-[0_12px_32px_rgba(28,41,25,0.12)] transition-shadow duration-300 hover:shadow-[0_16px_40px_rgba(28,41,25,0.16)] sm:min-h-[340px] lg:min-h-0">
					{imageSrc && (
						<img
							src={imageSrc}
							alt=""
							className="absolute inset-0 h-full w-full object-cover"
						/>
					)}

					<a
						href={ctaHref}
						className="group absolute bottom-3 right-3 flex items-center gap-4 rounded-xl bg-[#F4F0E5] p-1 pl-4 text-[13px] font-semibold uppercase tracking-tight text-[#1C2919] shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F] focus-visible:ring-offset-2 sm:bottom-4 sm:right-4"
					>
						Explore our science
						<span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1C2919] text-white transition-all duration-200 group-hover:translate-x-0.5 group-hover:bg-[#FF5A1F]">
							<ArrowRight size={18} strokeWidth={2.5} />
						</span>
					</a>
				</div>
			</div>
		</section>
	);
}
