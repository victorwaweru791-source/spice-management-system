import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  LogIn,
  Phone,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';

interface ShowcaseSpice {
  name: string;
  origin: string;
  category: string;
  price: string;
  image: string;
  note: string;
}

const SHOWCASE_SPICES: ShowcaseSpice[] = [
  {
    name: 'Paprika',
    origin: '12g · 18g · 30g · 65g',
    category: 'Ground Spice',
    price: 'From KSh 20',
    image: '/images/spices/smoked-paprika.jpg',
    note: 'Used in marinades, fries & stews. Rich in Vitamin A & antioxidants for healthy vision and immunity.',
  },
  {
    name: 'Mchuzi Mix',
    origin: '12g · 18g · 30g · 65g',
    category: 'Signature Blend',
    price: 'From KSh 20',
    image: '/images/spices/mchuzi-mix.jpg',
    note: 'Stirred into beef, chicken & bean stews. Aids digestion, reduces bloating & adds anti-inflammatory warmth.',
  },
  {
    name: 'Turmeric',
    origin: '12g · 18g · 30g · 65g',
    category: 'Ground Spice',
    price: 'From KSh 20',
    image: '/images/spices/turmeric.jpg',
    note: 'Added to curries, rice & warm milk/tea. Curcumin supports joint comfort, liver detox & immunity.',
  },
  {
    name: 'Hibiscus Powder',
    origin: '14g · 18g · 35g · 70g',
    category: 'Herb & Leaf',
    price: 'From KSh 20',
    image: '/images/spices/hibiscus-powder.jpg',
    note: 'Brewed as tangy tea or blended in smoothies. High in Vitamin C to support heart health & blood pressure.',
  },
  {
    name: 'Chia & Flax Seeds',
    origin: '10g · 20g · 40g · 80g',
    category: 'Cereal & Grain',
    price: 'From KSh 20',
    image: '/images/spices/chia-seeds.jpg',
    note: 'Soaked in porridge, yogurt & smoothies. Rich in fiber & omega-3 for gut regularity and heart health.',
  },
  {
    name: 'Pilau Masala',
    origin: '10g · 15g · 20g · 40g · 50g',
    category: 'Signature Blend',
    price: 'From KSh 20',
    image: '/images/spices/garam-masala.jpg',
    note: 'Fried with onions & meat for fragrant pilau. Stimulates digestive enzymes & warms the stomach.',
  },
  {
    name: 'Mint & Rosemary',
    origin: 'Mint 20g–160g · Rosemary 10g–50g',
    category: 'Herb & Leaf',
    price: 'Mint from KSh 70',
    image: '/images/spices/rosemary.jpg',
    note: 'Steeped as tea or rubbed on roasts. Mint soothes digestion; Rosemary supports memory & focus.',
  },
  {
    name: 'Star Anise & Cinnamon',
    origin: 'Star Anise 50g–100g · Cinnamon 10g–50g',
    category: 'Whole & Seed',
    price: 'Anise KSh 150',
    image: '/images/spices/star-anise.jpg',
    note: 'Simmered in chai & broths. Eases coughs/throats and supports healthy blood sugar balance.',
  },
];

export function LandingPage({
  onSignIn,
  onCreateAccount,
}: {
  onSignIn: () => void;
  onCreateAccount: () => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SHOWCASE_SPICES.length);
    }, 3200);
    return () => clearInterval(timer);
  }, [paused]);

  const prevSlide = () =>
    setActiveIndex((prev) => (prev - 1 + SHOWCASE_SPICES.length) % SHOWCASE_SPICES.length);
  const nextSlide = () => setActiveIndex((prev) => (prev + 1) % SHOWCASE_SPICES.length);

  return (
    <div
      className="min-h-screen flex flex-col text-stone-900 bg-cover bg-center bg-fixed relative"
      style={{ backgroundImage: "url('/images/spice-jars-bg.jpg')" }}
    >
      {/* Subtle dark warm overlay for readability while keeping spice jars visible */}
      <div className="fixed inset-0 bg-stone-950/50 pointer-events-none z-0" />

      {/* Top Navbar with Sign In Button */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-stone-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div>
              <div className="text-xl font-extrabold tracking-tight text-stone-900 leading-none">
                Sun <span className="text-saffron-600">Organics</span>
              </div>
              <div className="text-[11px] font-medium text-stone-500 mt-0.5">
                Herbs, Spices, Cereals &amp; Packaging
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="tel:0113440576"
              className="hidden md:inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-saffron-600"
            >
              <Phone className="w-3.5 h-3.5 text-saffron-600" />
              0113 440 576
            </a>
            <button
              onClick={onCreateAccount}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 hover:border-saffron-500 bg-white text-xs font-semibold text-stone-800 transition"
            >
              <UserPlus className="w-3.5 h-3.5 text-saffron-600" />
              Register
            </button>
            <button
              onClick={onSignIn}
              className="px-5 py-2.5 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm transition"
            >
              <LogIn className="w-4 h-4" />
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero with Animated Swiping Spice Carousel */}
      <main className="flex-1 relative z-10">
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Copy & Sign In CTA (transparent over spice jar background) */}
          <div className="lg:col-span-6 space-y-6 bg-transparent p-2 sm:p-4">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-saffron-600/90 border border-saffron-400/40 text-white text-xs font-semibold shadow-sm">
              <Sparkles className="w-3.5 h-3.5" />
              Healthy Traditions, Wholesome Living
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight drop-shadow-md">
              Pure Spices, Fresh Herbs &amp; Wholesome Blends
            </h1>

            <p className="text-stone-100 text-base sm:text-lg leading-relaxed max-w-xl drop-shadow-sm">
              Season your life with nature&apos;s purest gifts- where rich spices, fresh herbs, and
              wholesome living come together.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={onSignIn}
                className="px-6 py-3.5 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white font-bold text-sm inline-flex items-center gap-2 shadow-lg transition"
              >
                Sign In to Access System
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={onCreateAccount}
                className="px-5 py-3.5 rounded-xl bg-white/90 hover:bg-white border border-white/80 text-stone-900 font-semibold text-sm inline-flex items-center gap-2 shadow-md transition"
              >
                <UserPlus className="w-4 h-4 text-saffron-600" />
                New Client? Create Login
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-2 text-xs text-stone-200 drop-shadow-sm">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                KEBS &amp; HACCP Quality Tested
              </span>
              <span>•</span>
              <span>Wholesale &amp; Retail in Kenyan Shillings (KSh)</span>
            </div>
          </div>

          {/* Right: Animated Swiping Spice Carousel */}
          <div
            className="lg:col-span-6"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            <div className="relative bg-white rounded-3xl border border-stone-200 shadow-xl overflow-hidden">
              {/* Sliding Track */}
              <div
                className="flex transition-transform duration-700 ease-out"
                style={{ transform: `translateX(-${activeIndex * 100}%)` }}
              >
                {SHOWCASE_SPICES.map((spice) => (
                  <div key={spice.name} className="w-full shrink-0">
                    <div className="relative h-72 sm:h-88 bg-[#FAF7F2] overflow-hidden">
                      <img
                        src={spice.image}
                        alt={spice.name}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-4 left-4 px-3 py-1 rounded-full bg-saffron-600 text-white text-xs font-bold shadow">
                        {spice.category}
                      </span>
                      <span className="absolute top-4 right-4 px-3 py-1 rounded-full bg-white/95 text-stone-900 text-xs font-extrabold shadow tabular-nums">
                        {spice.price}
                      </span>
                    </div>
                    <div className="p-6 bg-white">
                      <div className="text-xs font-semibold uppercase tracking-wider text-saffron-600">
                        {spice.origin}
                      </div>
                      <h3 className="text-xl font-bold text-stone-900 mt-1">{spice.name}</h3>
                      <p className="text-sm text-stone-500 mt-1">{spice.note}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Left / Right Swipe Arrows */}
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous spice"
                className="absolute left-3 top-36 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white border border-stone-200 shadow-md flex items-center justify-center text-stone-800 transition"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next spice"
                className="absolute right-3 top-36 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white border border-stone-200 shadow-md flex items-center justify-center text-stone-800 transition"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              {/* Progress / Swipe Dots */}
              <div className="px-6 pb-5 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  {SHOWCASE_SPICES.map((sp, i) => (
                    <button
                      key={sp.name}
                      type="button"
                      onClick={() => setActiveIndex(i)}
                      aria-label={`Show ${sp.name}`}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        i === activeIndex ? 'w-7 bg-saffron-500' : 'w-2 bg-stone-300 hover:bg-stone-400'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[11px] font-mono text-stone-400">
                  {activeIndex + 1} / {SHOWCASE_SPICES.length}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Continuous Animated Swiping Spice Strip */}
        <section className="border-y border-stone-200 bg-white/92 backdrop-blur-md py-6 overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-4 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-widest text-saffron-700">
              Explore Our Spices &amp; House Blends
            </h2>
            <button
              onClick={onSignIn}
              className="text-xs font-semibold text-saffron-600 hover:underline inline-flex items-center gap-1"
            >
              Sign in to order <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-hidden">
            <div className="animate-spice-marquee gap-4 px-4">
              {[...SHOWCASE_SPICES, ...SHOWCASE_SPICES].map((sp, idx) => (
                <div
                  key={`${sp.name}-${idx}`}
                  onClick={onSignIn}
                  className="w-56 shrink-0 rounded-2xl border border-stone-200 bg-[#FAF7F2] overflow-hidden cursor-pointer hover:border-saffron-500 hover:shadow-md transition"
                >
                  <img src={sp.image} alt={sp.name} className="w-full h-32 object-cover" />
                  <div className="p-3">
                    <div className="text-xs font-bold text-stone-900 truncate">{sp.name}</div>
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-[11px] text-stone-500">{sp.category}</span>
                      <span className="text-xs font-extrabold text-saffron-700 tabular-nums">
                        {sp.price}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 bg-[#0B0B0B]/95 text-stone-400 py-5 px-4 sm:px-6 text-xs">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <strong className="text-white">Sun Organics</strong> — Healthy Traditions, Wholesome Living
          </div>
          <div>Herbs, Spices, Cereals &amp; Packaging · Tel: 0113 440 576</div>
        </div>
      </footer>
    </div>
  );
}
