import React, { useEffect, useRef, useState } from "react";
import { Plus, Star, Check, ArrowRight } from "lucide-react";
import { useCart } from "../context/MyrklsCartContext";

import { ALL_MYRKLS_PRODUCTS } from "../data/products";
import { readShopifyConfig } from "../shopify/config";
import {
	formatCompareAtPrice,
	formatProductPrice,
	getProductImage,
	getShopifyImageSrcSet,
	getShopifyImageUrl,
} from "../shopify/presentation";
import { getProducts } from "../shopify/services/products";
import { useShopifyQuery } from "../shopify/use-shopify-query";
import type { ShopifyProduct } from "../shopify/types";
import { ShopifyQueryNotice } from "./ShopifyQueryNotice";
import { productPath } from "../routing/routes";
import { useAnalyticsConsent } from "../analytics/ConsentProvider";
import { trackEcommerceEvent } from "../analytics/analytics";
import { toAnalyticsItem } from "../analytics/events";

interface Product {
	id: string;
	name: string;
	fullName: string;
	category: string;
	discount: string;
	rating: number;
	reviews: number;
	price: string;
	originalPrice: string;
	image: string | null;
	href: string;
	routeId?: string;
	isShopifyProduct?: boolean;
	availableForSale?: boolean;
	merchandiseId?: string;
	shopifyProduct?: ShopifyProduct;
}

const PRODUCT_NAMES: Record<string, string> = {
	vision: "Pigment Correct Serum",
	incarnation: "Skin Renewal Serum",
	rebirth: "Korean Recovery Serum",
	eternity: "Advance Longevity Cream",
	restoration: "Pigment Repair Cream",
	awakening: "Performance Gel Cleanser",
	sentinel: "Advanced Aqua Sunscreen",
};

const products: Product[] = ALL_MYRKLS_PRODUCTS.slice(0, 4).map((p) => ({
	id: p.id,
	name: p.name.replace("™", ""),
	fullName: PRODUCT_NAMES[p.id] || p.categoryTitle,
	category: p.category,
	discount: p.discount,
	rating: p.rating,
	reviews: p.reviews,
	price: p.price,
	originalPrice: p.originalPrice,
	image: p.image,
	href: "#all-products",
}));

interface MyrklsProductGridProps {
	onNavigateViewAll?: () => void;
	onSelectProduct?: (productId: string) => void;
}

export const MyrklsProductGrid: React.FC<MyrklsProductGridProps> = ({
	onNavigateViewAll,
	onSelectProduct,
}) => {
	const [addedId, setAddedId] = useState<string | null>(null);
	const { addToCart, addShopifyVariant, isCartAdding } = useCart();
	const { consent } = useAnalyticsConsent();
	const viewedListRef = useRef("");
	const shopifyConfig = readShopifyConfig();
	const shopifyMode =
		shopifyConfig.config !== null || shopifyConfig.error !== null;
	const shopifyProducts = useShopifyQuery(
		"homepage-featured-products",
		(signal) => getProducts({ first: 4, signal }),
		shopifyConfig.config !== null,
	);
	const displayedProducts: Product[] =
		shopifyProducts.state.status === "success"
			? shopifyProducts.state.data.nodes.map(
					(product: ShopifyProduct) => ({
						id: product.id,
						routeId: product.handle,
						name: product.title,
						fullName: product.productType || product.title,
						category: product.productType,
						discount: "",
						rating: 0,
						reviews: 0,
						price: formatProductPrice(product),
						originalPrice:
							formatCompareAtPrice(product) || "",
						image: getProductImage(product)?.url || null,
						href: productPath(product.handle),
						isShopifyProduct: true,
						availableForSale: product.availableForSale,
						merchandiseId:
							product.variants.length === 1 &&
							product.variants[0].availableForSale
								? product.variants[0].id
								: undefined,
						shopifyProduct: product,
					}),
				)
			: shopifyMode
				? []
				: products;

	useEffect(() => {
		if (shopifyProducts.state.status !== "success") return;
		const shopifyItems = shopifyProducts.state.data.nodes;
		if (shopifyItems.length === 0) return;
		const listKey = shopifyItems.map((product) => product.id).join("|");
		if (viewedListRef.current === listKey) return;
		const items = shopifyItems.map((product) => toAnalyticsItem(product));
		const sent = trackEcommerceEvent("view_item_list", {
			item_list_id: "homepage_featured_products",
			item_list_name: "Homepage featured products",
			items,
		});
		if (sent) viewedListRef.current = listKey;
	}, [consent?.analytics, consent?.marketing, shopifyProducts.state]);

	const handleAddToCart = (id: string, e: React.MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		setAddedId(id);
		addToCart(id);
		setTimeout(() => {
			setAddedId((curr) => (curr === id ? null : curr));
		}, 2000);
	};

	return (
		<section
			id="clinical-serums"
			aria-label="Most Popular MYRKLS Products"
			className="mx-auto w-full max-w-[1440px] select-none bg-[#FAF9F7] px-4 pb-6 pt-0 sm:px-6 sm:pb-8 sm:pt-2 lg:px-8"
		>
			{/* Top Header Bar: Title on Left, View All Button on Right */}
			<div className="mb-4 flex items-end justify-between sm:mb-5">
				<h2 className="font-sans text-xl font-medium tracking-tight text-[#1C2919] sm:text-2xl">
					Most Popular
				</h2>

				<button
					type="button"
					onClick={() => {
						if (onNavigateViewAll) {
							onNavigateViewAll();
						} else {
							window.location.hash = "#all-products";
						}
					}}
					className="inline-flex items-center gap-1 text-xs text-gray-500 underline-offset-4 transition-colors hover:text-[#1C2919] hover:underline focus:outline-none focus:ring-2 focus:ring-[#FF5A2A] focus:ring-offset-2"
				>
					View all <ArrowRight size={12} />
				</button>
			</div>

			{/* Product data and mutations continue to come from Shopify when configured. */}
			{shopifyMode && shopifyProducts.state.status !== "success" ? (
				<ShopifyQueryNotice
					compact
					status={
						shopifyProducts.state.status === "error"
							? "error"
							: "loading"
					}
					message={
						shopifyProducts.state.status === "error"
							? shopifyProducts.state.message
							: undefined
					}
					onRetry={
						shopifyProducts.state.status === "error"
							? shopifyProducts.retry
							: undefined
					}
				/>
			) : shopifyMode && displayedProducts.length === 0 ? (
				<ShopifyQueryNotice
					compact
					status="empty"
					message="No published Shopify products are available."
				/>
			) : (
				<div className="grid w-full grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4">
					{displayedProducts.map((product) => {
						const isAdded = addedId === product.id;
						const routeId = product.routeId || product.id;
						const shopifyImage = product.shopifyProduct
							? getProductImage(product.shopifyProduct)
							: null;
						const trackSelection = () => {
							if (!product.shopifyProduct) return;
							const item = toAnalyticsItem(
								product.shopifyProduct,
							);
							trackEcommerceEvent("select_item", {
								item_list_id:
									"homepage_featured_products",
								item_list_name:
									"Homepage featured products",
								items: [item],
							});
						};

						return (
							<article
								key={product.id}
								className="group flex flex-col rounded-2xl bg-[#F9F4F0] p-2 transition-shadow hover:shadow-md sm:p-3"
							>
								<div className="mb-2 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-[#F4F0E5] sm:mb-3">
									<a
										href={product.href}
										onClick={(event) => {
											if (onSelectProduct) {
												event.preventDefault();
												trackSelection();
												onSelectProduct(
													routeId,
												);
											}
										}}
										className="block h-full w-full cursor-pointer p-1 sm:p-2"
									>
										{product.image ? (
											<img
												src={
													shopifyImage
														? getShopifyImageUrl(
																shopifyImage.url,
																720,
															) ||
															product.image ||
															""
														: product.image ||
															""
												}
												srcSet={
													shopifyImage
														? getShopifyImageSrcSet(
																shopifyImage.url,
																[
																	360,
																	720,
																	1080,
																],
															)
														: undefined
												}
												sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
												alt={
													product.fullName
												}
												className="h-full w-full select-none object-contain transition-transform duration-500 ease-out group-hover:scale-[1.04]"
												loading="lazy"
												decoding="async"
												width={
													shopifyImage?.width ||
													undefined
												}
												height={
													shopifyImage?.height ||
													undefined
												}
											/>
										) : (
											<span className="flex h-full items-center justify-center px-3 text-center font-sans text-sm font-bold uppercase text-[#1C2919] sm:text-lg">
												{product.name}
											</span>
										)}
									</a>
								</div>

								<div className="mt-auto">
									<p className="text-[10px] text-gray-500">
										{product.shopifyProduct
											?.vendor || "MYRKLS"}
									</p>
									<a
										href={product.href}
										onClick={(event) => {
											if (onSelectProduct) {
												event.preventDefault();
												trackSelection();
												onSelectProduct(
													routeId,
												);
											}
										}}
										className="block cursor-pointer text-gray-900 transition-opacity hover:opacity-70"
									>
										<h3 className="line-clamp-2 text-[13px] leading-snug sm:text-sm">
											{product.name}
										</h3>
									</a>
									{product.fullName !==
										product.name && (
										<p className="mt-0.5 line-clamp-1 text-[10px] text-gray-500 sm:text-[11px]">
											{product.fullName}
										</p>
									)}

									<div className="mt-1 flex items-center justify-between gap-1.5">
										<div className="flex min-w-0 flex-wrap items-baseline gap-x-1 gap-y-0.5">
											<span className="text-[13px] font-semibold text-gray-900 sm:text-sm">
												{product.price}
											</span>
											{product.originalPrice && (
												<span className="text-[10px] font-normal text-gray-400 line-through">
													{
														product.originalPrice
													}
												</span>
											)}
										</div>
										<button
											type="button"
											onClick={(event) => {
												event.preventDefault();
												event.stopPropagation();
												if (
													product.isShopifyProduct
												) {
													if (
														!product.availableForSale
													)
														return;
													if (
														product.merchandiseId
													) {
														void addShopifyVariant(
															product.merchandiseId,
														);
													} else {
														trackSelection();
														onSelectProduct?.(
															routeId,
														);
													}
												} else {
													handleAddToCart(
														product.id,
														event,
													);
												}
											}}
											disabled={
												product.isShopifyProduct &&
												(!product.availableForSale ||
													isCartAdding)
											}
											aria-label={
												product.isShopifyProduct &&
												!product.merchandiseId
													? "Choose options for " +
														product.name
													: "Add " +
														product.name +
														" to cart"
											}
											title={
												product.isShopifyProduct &&
												!product.merchandiseId
													? "Choose options"
													: "Add to cart"
											}
											className={
												"flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-neutral-900 shadow-sm ring-1 ring-neutral-200 transition-colors hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-[#FF5A2A] disabled:cursor-not-allowed disabled:opacity-40 " +
												(isAdded
													? "text-[#43624C]"
													: "")
											}
										>
											{isAdded ? (
												<Check
														size={13}
													strokeWidth={
														2.5
													}
												/>
											) : (
												<Plus size={13} />
											)}
										</button>
									</div>

									{!product.isShopifyProduct ? (
										<div className="mt-1 flex items-center gap-1">
											<div
												className="flex items-center gap-px"
												aria-label={
													product.rating +
													" out of 5 stars"
												}
											>
												{Array.from({
													length: 5,
												}).map(
													(_, index) => (
														<Star
															key={
																index
															}
															className={
																"h-3 w-3 " +
																(index <
																product.rating
																	? "fill-gray-700 text-gray-700"
																	: "fill-gray-200 text-gray-200")
															}
														/>
													),
												)}
											</div>
											<span className="text-[10px] text-gray-400">
												{product.reviews}{" "}
												reviews
											</span>
										</div>
									) : (
										<span
											className={
												"mt-1 block text-[9px] font-semibold uppercase tracking-wider " +
												(product.availableForSale
													? "text-[#43624C]"
													: "text-[#9B4A3F]")
											}
										>
											{product.availableForSale
												? "Available"
												: "Currently unavailable"}
										</span>
									)}
								</div>
							</article>
						);
					})}
				</div>
			)}
		</section>
	);
};
