import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Sparkles } from 'lucide-react';
import { getHomepageHeroBanners } from '../shopify/content/services';
import type { HomepageHeroBanner } from '../shopify/content/types';
import { readShopifyConfig } from '../shopify/config';
import { useShopifyQuery } from '../shopify/use-shopify-query';

interface SlideData {
  id: string;
  image: string;
  imageWidth?: number | null;
  imageHeight?: number | null;
  mobileImage?: string | null;
  imageAlt: string;
  eyebrow: string;
  headline: React.ReactNode;
  supporting: string;
  ctaText: string | null;
  ctaLink: string;
  textColor?: string | null;
  overlayColor?: string | null;
  overlayOpacity?: number | null;
}

const slides: SlideData[] = [
  {
    id: 'awakening',
    image: '/myrkls-hero-awakening-sphere.webp',
    imageAlt: 'MYRKLS skincare presented in a softly lit scientific setting',
    eyebrow: 'ADVANCED GLOBAL SKIN SCIENCE',
    headline: (
      <>
        THE WORLD'S SCIENCE.<br />
        YOUR SKIN'S FUTURE.
      </>
    ),
    supporting: 'Advanced active technologies. Precision formulation.',
    ctaText: 'Explore MYRKLS',
    ctaLink: '#clinical-serums',
  },
  {
    id: 'incarnation-spheres',
    image: '/myrkls-hero-incarnation-sphere.webp',
    imageAlt: 'Encapsulated skincare active spheres',
    eyebrow: 'MOLECULAR BIO-ACTIVE SUSPENSION',
    headline: (
      <>
        SKIN RENEWAL.<br />
        REDEFINED.
      </>
    ),
    supporting: 'Encapsulated cellular actives suspended in micro bio-spheres.',
    ctaText: 'Experience Incarnation',
    ctaLink: '#product/incarnation',
  },
];

const SLIDE_DURATION = 5000; // 5s cinematic loop

const colorWithOpacity = (color: string, opacity: number): string => {
  const rawHex = color.slice(1);
  const hex = rawHex.length === 3 ? rawHex.replace(/./g, (digit) => digit + digit) : rawHex;
  const alpha = Math.round((Math.min(100, Math.max(0, opacity)) / 100) * 255)
    .toString(16)
    .padStart(2, '0');
  return `#${hex}${alpha}`;
};

const mapContentSlide = (banner: HomepageHeroBanner): SlideData => ({
  id: banner.handle,
  image: banner.desktopImage.url,
  imageWidth: banner.desktopImage.width,
  imageHeight: banner.desktopImage.height,
  mobileImage: banner.mobileImage?.url,
  imageAlt: banner.mobileImage ? banner.mobileAlt || banner.desktopAlt : banner.desktopAlt,
  eyebrow: banner.eyebrow,
  headline: banner.heading,
  supporting: banner.supportingText,
  ctaText: banner.primaryCtaLabel || null,
  ctaLink: banner.primaryCtaUrl,
  textColor: banner.textColor,
  overlayColor: banner.overlayColor,
  overlayOpacity: banner.overlayOpacity,
});

interface MyrklsHeroProps {
  onNavigateViewAll?: () => void;
  onNavigateProduct?: (productId: string) => void;
}

export const MyrklsHero: React.FC<MyrklsHeroProps> = ({
  onNavigateViewAll,
  onNavigateProduct,
}) => {
  const shopifyConfig = readShopifyConfig();
  const cmsResult = useShopifyQuery(
    'homepage-hero-banners',
    (signal) => getHomepageHeroBanners(signal),
    shopifyConfig.config !== null
  );
  const contentSlides = cmsResult.state.status === 'success'
    ? cmsResult.state.data.map(mapContentSlide)
    : [];
  const activeSlides = contentSlides.length > 0 ? contentSlides : slides;
  const [currentSlide, setCurrentSlide] = useState(0);
  const totalSlides = activeSlides.length;
  const safeSlideIndex = Math.min(currentSlide, totalSlides - 1);

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  // Cinematic Auto-Slide: continuous loop every 5 seconds
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % totalSlides);
    }, SLIDE_DURATION);

    return () => clearInterval(timer);
  }, [totalSlides, currentSlide]);

  // Keyboard navigation support
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        prevSlide();
      } else if (e.key === 'ArrowRight') {
        nextSlide();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [nextSlide, prevSlide]);

  const slide = activeSlides[safeSlideIndex];

  // Touch swipe support for mobile
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchStartX - touchEndX;
    if (diff > 45) {
      nextSlide();
    } else if (diff < -45) {
      prevSlide();
    }
    setTouchStartX(null);
  };

  return (
    <section
      aria-label="Hero Section"
      className="w-full select-none px-4 pb-6 pt-5 sm:px-6 sm:pt-8 lg:px-8"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {cmsResult.state.status === 'error' && (
        <p role="status" className="sr-only">
          Shopify hero content could not be loaded. The approved existing hero content is shown instead.
        </p>
      )}
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-[2rem] bg-[#1C2919] shadow-sm sm:aspect-[16/11] lg:aspect-[21/9]">
        <AnimatePresence initial={false}>
          <motion.div
            key={slide.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 1.15, ease: [0.25, 0.1, 0.25, 1.0] } }}
            exit={{ opacity: 0, transition: { duration: 0.9, ease: [0.25, 0.1, 0.25, 1.0] } }}
            className="pointer-events-none absolute inset-0 h-full w-full transform-gpu overflow-hidden"
            style={{ willChange: 'opacity' }}
          >
            <picture>
              {slide.mobileImage && <source media="(max-width: 639px)" srcSet={slide.mobileImage} />}
              <img
                src={slide.image}
                alt={slide.imageAlt}
                className="h-full w-full select-none object-cover object-center"
                draggable={false}
                loading={safeSlideIndex === 0 ? 'eager' : 'lazy'}
                decoding="async"
                width={slide.imageWidth || undefined}
                height={slide.imageHeight || undefined}
              />
            </picture>
          </motion.div>
        </AnimatePresence>

        <div
          className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden w-[min(58%,640px)] lg:block"
          style={{
            background: slide.overlayColor
              ? 'linear-gradient(to right, ' + colorWithOpacity(slide.overlayColor, slide.overlayOpacity ?? 75) + ' 0%, transparent 100%)'
              : 'linear-gradient(to right, rgba(6, 14, 10, 0.86) 0%, rgba(6, 14, 10, 0.38) 68%, transparent 100%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 z-10 lg:hidden"
          style={{
            background: slide.overlayColor
              ? 'linear-gradient(to top, ' + colorWithOpacity(slide.overlayColor, slide.overlayOpacity ?? 75) + ' 0%, transparent 100%)'
              : 'linear-gradient(to top, rgba(6, 14, 10, 0.92) 0%, rgba(6, 14, 10, 0.48) 58%, rgba(6, 14, 10, 0.12) 100%)',
          }}
        />

        <div className="absolute right-4 top-4 z-20 sm:right-6 sm:top-6">
          <span className="flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-medium text-gray-800 shadow-sm backdrop-blur-sm sm:px-3 sm:text-[11px]">
            Skin science <Sparkles className="h-3 w-3" strokeWidth={1.5} />
          </span>
        </div>

        <div className="absolute inset-x-0 bottom-0 z-20 p-5 sm:p-8 lg:p-10">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-xl">
              <AnimatePresence mode="wait">
                <motion.div
                  key={slide.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                >
                  <p className="mb-2 text-[9px] font-medium uppercase tracking-[0.16em] text-[#D2E2D6] drop-shadow-sm sm:mb-3 sm:text-[10px]">
                    {slide.eyebrow}
                  </p>
                  <h1
                    style={slide.textColor ? { color: slide.textColor } : undefined}
                    className="mb-2 max-w-[620px] whitespace-pre-line font-sans text-[25px] font-medium leading-[1.1] tracking-[-0.035em] text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)] sm:mb-3 sm:text-[30px] md:text-4xl lg:text-[42px]"
                  >
                    {slide.headline}
                  </h1>
                  <p
                    style={slide.textColor ? { color: slide.textColor } : undefined}
                    className="mb-4 max-w-[420px] text-xs leading-relaxed text-white/85 drop-shadow-sm sm:mb-5 sm:text-sm"
                  >
                    {slide.supporting}
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {slide.ctaText && slide.ctaLink && (
                      <a
                        href={slide.ctaLink}
                        className="group relative inline-flex items-center gap-1.5 rounded-full bg-gray-900 py-1.5 pl-1.5 pr-4 text-xs font-medium text-white shadow-md transition-transform hover:scale-[1.02] sm:pr-5 sm:text-[13px]"
                      >
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-gray-900 sm:h-8 sm:w-8">
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
                        </span>
                        {slide.ctaText}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (onNavigateViewAll) {
                          onNavigateViewAll();
                        } else {
                          window.location.hash = '#all-products';
                        }
                      }}
                      className="rounded-full bg-white px-5 py-2.5 text-xs font-medium text-gray-900 shadow-md transition-transform hover:scale-[1.02] sm:px-6 sm:py-2.5 sm:text-[13px]"
                    >
                      Shop all
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="hidden flex-col gap-3 lg:flex lg:w-64 lg:shrink-0">
              <div className="rounded-2xl bg-white/25 p-3.5 text-white shadow-md backdrop-blur-sm sm:p-4">
                <p className="font-sans text-base font-medium sm:text-lg">Made for your ritual</p>
                <p className="mt-1 text-[11px] leading-snug text-white/80 sm:text-xs">
                  Precision formulation, considered for everyday skin care.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (onNavigateProduct) {
                    onNavigateProduct('incarnation');
                  } else {
                    window.location.hash = '#product/incarnation';
                  }
                }}
                className="group overflow-hidden rounded-2xl bg-white text-left shadow-md transition-transform hover:scale-[1.01]"
              >
                <div className="relative aspect-[5/3] w-full bg-[#E8EDE2]">
                  <img
                    src="/myrkls-prod-incarnation-dew.webp"
                    alt="MYRKLS Incarnation skin renewal serum"
                    className="absolute inset-0 h-full w-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 p-2.5 sm:p-3">
                  <span>
                    <span className="block text-[8px] font-semibold uppercase tracking-[0.16em] text-gray-400">Featured formulation</span>
                    <span className="mt-0.5 block text-xs font-medium text-gray-900">Incarnation</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-gray-500 transition-transform group-hover:translate-x-1" />
                </div>
              </button>
            </div>
          </div>
        </div>

        <div className="pointer-events-none absolute bottom-5 right-5 z-20 hidden items-center gap-2 select-none sm:flex lg:bottom-8 lg:right-10">
          {activeSlides.map((_, index) => (
            <div
              key={index}
              className={'h-[2px] rounded-full transition-all duration-500 ' + (
                safeSlideIndex === index ? 'w-7 bg-white' : 'w-2.5 bg-white/40'
              )}
            />
          ))}
          <span className="ml-1.5 text-[11px] font-semibold tracking-wider text-white/75">
            0{safeSlideIndex + 1} / 0{totalSlides}
          </span>
        </div>
      </div>
    </section>
  );
};
