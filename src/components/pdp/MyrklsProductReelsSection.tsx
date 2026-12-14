import { Instagram } from "lucide-react";

type Post = {
	/** Image URL. Left blank on purpose; fill in per post. */
	src: string;
	/** Accessible label for the link (the tiles are decorative images). */
	label: string;
	/** Link to the Instagram post. */
	href: string;
};

type InstagramSectionProps = {
	handle?: string;
	profileUrl?: string;
	posts?: Post[];
};

// Tile geometry, measured in the reference collage's own coordinate space
// (531 x 327). Positions are converted to percentages when rendered.
const W = 531;
const H = 327;
const TILES = [
	{ x: 0, y: 31, w: 164, h: 130 },
	{ x: 169, y: 0, w: 94, h: 62 },
	{ x: 169, y: 67, w: 94, h: 94 },
	{ x: 269, y: 34, w: 127, h: 127 },
	{ x: 401, y: 67, w: 94, h: 94 },
	{ x: 37, y: 167, w: 93, h: 93 },
	{ x: 136, y: 167, w: 127, h: 127 },
	{ x: 269, y: 167, w: 93, h: 93 },
	{ x: 269, y: 266, w: 93, h: 61 },
	{ x: 368, y: 167, w: 163, h: 130 },
];

const DEFAULT_POSTS: Post[] = [
	{ src: "", label: "Instagram post 1", href: "#" },
	{ src: "", label: "Instagram post 2", href: "#" },
	{ src: "", label: "Instagram post 3", href: "#" },
	{ src: "", label: "Instagram post 4", href: "#" },
	{ src: "", label: "Instagram post 5", href: "#" },
	{ src: "", label: "Instagram post 6", href: "#" },
	{ src: "", label: "Instagram post 7", href: "#" },
	{ src: "", label: "Instagram post 8", href: "#" },
	{ src: "", label: "Instagram post 9", href: "#" },
	{ src: "", label: "Instagram post 10", href: "#" },
];

function TileContent({ post }: { post: Post }) {
	return (
		<>
			{/* No src attribute is rendered while the source is blank */}
			<img
				src={post.src || undefined}
				alt=""
				loading="lazy"
				className="h-full w-full object-cover"
			/>
			<span
				aria-hidden
				className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
			>
				<Instagram className="h-6 w-6" strokeWidth={1.75} />
			</span>
		</>
	);
}

const tileClass =
	"group overflow-hidden bg-[#333] focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2";

export function MyrklsProductReelsSection({
	handle = "myrkls",
	profileUrl = "https://www.instagram.com/",
	posts = DEFAULT_POSTS,
}: InstagramSectionProps) {
	return (
		<section className="font-inter w-full px-6 py-12 sm:px-10 lg:py-16">
			<div className="mx-auto max-w-5xl">
				<header className="mx-auto max-w-xl text-center">
					<h2 className="text-2xl font-bold uppercase leading-[1.1] tracking-[-0.02em] text-[#111111] sm:text-3xl lg:text-4xl">
						Follow along
					</h2>
					<p className="mt-3 text-sm leading-relaxed text-[#6b6b6b] lg:text-base">
						Real routines, real skin. Tag{" "}
						<span className="font-semibold text-[#111111]">
							@{handle}
						</span>{" "}
						to be featured.
					</p>
				</header>

				{/* Desktop: staggered collage */}
				<div
					className="relative mx-auto mt-8 hidden w-full max-w-[820px] md:block"
					style={{ aspectRatio: `${W} / ${H}` }}
				>
					{TILES.map((t, i) => {
						const post = posts[i];
						if (!post) return null;
						return (
							<a
								key={i}
								href={post.href}
								aria-label={post.label}
								className={`${tileClass} absolute`}
								style={{
									left: `${(t.x / W) * 100}%`,
									top: `${(t.y / H) * 100}%`,
									width: `${(t.w / W) * 100}%`,
									height: `${(t.h / H) * 100}%`,
								}}
							>
								<TileContent post={post} />
							</a>
						);
					})}
				</div>

				{/* Mobile: simple two-column grid */}
				<div className="mt-8 grid grid-cols-2 gap-1.5 md:hidden">
					{posts.slice(0, TILES.length).map((post, i) => (
						<a
							key={i}
							href={post.href}
							aria-label={post.label}
							className={`${tileClass} relative aspect-square`}
						>
							<TileContent post={post} />
						</a>
					))}
				</div>

				<div className="mt-8 text-center">
					<a
						href={profileUrl}
						className="inline-flex items-center gap-2.5 bg-[#111111] px-6 py-3 text-sm font-medium uppercase tracking-[0.06em] text-white transition-colors hover:bg-[#2a2a2a] focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
					>
						<Instagram
							className="h-4 w-4"
							strokeWidth={1.75}
						/>
						Follow @{handle}
					</a>
				</div>
			</div>
		</section>
	);
}
