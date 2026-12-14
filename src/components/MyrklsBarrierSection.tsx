import React from "react";

export const MyrklsBarrierSection: React.FC = () => (
	<section
		aria-label="Healthy-looking skin begins with a supported skin barrier"
		className="relative w-full overflow-hidden bg-[#F8F6F4]"
		style={{
			backgroundImage:
				"repeating-linear-gradient(90deg, transparent 0 111px, rgba(0,0,0,0.035) 111px 112px)",
		}}
	>
		<div className="mx-auto grid max-w-6xl grid-cols-1 items-center md:min-h-[26rem] md:grid-cols-[1fr_1.05fr] lg:min-h-[30rem]">
			<div className="order-1 px-5 pb-2 pt-8 sm:px-8 md:order-2 md:px-8 md:py-10 lg:pl-4 lg:pr-12">
				<p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#43624C]">
					Barrier first. Always.
				</p>
				<h2 className="font-sans text-[2.55rem] leading-[1.02] tracking-[-0.035em] text-[#1C2919] sm:text-5xl lg:text-[4rem]">
					Before the <span className="relative inline-block italic">glow,
						<svg
							aria-hidden="true"
							viewBox="0 0 260 140"
							fill="none"
							className="pointer-events-none absolute -left-[14%] -top-[28%] h-[150%] w-[128%]"
						>
							<path d="M196 14 C110 2 18 34 14 86 C10 136 170 142 236 104 C276 80 258 24 170 16 C130 13 100 20 78 30" stroke="#FF5A1F" strokeWidth="4" strokeLinecap="round" />
						</svg>
					</span>
					<br />
					<span className="italic">the barrier.</span>
				</h2>

				<svg
					aria-hidden="true"
					viewBox="0 0 130 120"
					fill="none"
					className="ml-[8%] mt-2 h-12 w-14 sm:h-14 sm:w-16"
				>
					<path d="M8 6 C2 42 30 72 70 74 C96 75 94 50 80 54 C66 58 78 88 112 101" stroke="#FF5A1F" strokeWidth="2.5" strokeLinecap="round" />
					<path d="M100 82 L113 102 L90 107" stroke="#FF5A1F" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
				</svg>

				<p className="mt-1 max-w-sm text-[15px] leading-relaxed text-[#495447] sm:text-base md:ml-[8%]">
					Healthy-looking skin begins with a well-supported skin barrier.
				</p>
			</div>

			<div className="order-2 flex h-[230px] items-center justify-center overflow-hidden px-4 pb-5 md:order-1 md:h-full md:min-h-[26rem] md:items-end md:px-0 md:pb-0 lg:min-h-[30rem]">
				<img
					src="/girl.png"
					alt="Woman applying moisturiser to her cheek"
					loading="lazy"
					decoding="async"
					className="h-[230px] w-auto max-w-full object-contain object-bottom md:h-[400px] lg:h-[460px]"
				/>
			</div>
		</div>
	</section>
);

export default MyrklsBarrierSection;
