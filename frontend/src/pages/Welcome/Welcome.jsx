import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import PublicNavbar from '../../components/PublicNavbar/PublicNavbar';
import pageBgImg from '../../assets/bg.png';
import heroImg1 from '../../assets/welcome-hero.png';
import heroImg2 from '../../assets/welcome-hero-2.png';
import heroImg3 from '../../assets/welcome-hero-3.png';
import './Welcome.css';

const HERO_SLIDES = [
  {
    id: 'roastery',
    eyebrow: 'ROASTERY & DAPUR PRODUKSI',
    title: 'Kontrol stok biji kopi dan bahan baku lebih presisi.',
    subtitle: 'Pantau takaran resep, batch sangrai, dan ketersediaan inventaris dapur secara real-time.',
    image: heroImg1,
    alt: 'Biji kopi sangrai dan persiapan dapur roastery MokaPro',
    badge: 'Dapur & Roastery'
  },
  {
    id: 'barista',
    eyebrow: 'RACIKAN BARISTA & KDS',
    title: 'Antrean pesanan tersinkron langsung ke meja bar.',
    subtitle: 'Dari kasir langsung tampil di layar barista tanpa kertas struk yang tercecer.',
    image: heroImg2,
    alt: 'Racikan kopi dan operasional barista MokaPro',
    badge: 'Barista & KDS'
  },
  {
    id: 'cafe',
    eyebrow: 'PENGALAMAN PELANGGAN KAFE',
    title: 'Lebih mudah melayani, lebih nyaman bekerja.',
    subtitle: 'Transaksi cepat dengan tunai maupun QRIS untuk menjaga alur layanan kafe tetap lancar.',
    image: heroImg3,
    alt: 'Suasana operasional kafe MokaPro',
    badge: 'Operasional Kafe'
  }
];

/**
 * Welcome Page Component
 * Route: /
 * Halaman pembuka aplikasi POS & Roastery OS MokaPro
 */
export default function Welcome() {
  const navigate = useNavigate();
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Auto-slide setiap 2 detik (berhenti sementara saat kursor diarahkan ke kartu)
  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 8000);

    return () => clearInterval(timer);
  }, [isPaused]);

  const currentSlide = HERO_SLIDES[activeSlide];

  return (
    <div
      className="welcome-page"
      style={{ '--welcome-bg-image': `url(${pageBgImg})` }}
    >
      {/* Public Navbar Reusable Component */}
      <PublicNavbar />

      {/* Main Content Area */}
      <main className="welcome-main">
        <div className="welcome-container">
          <div className="welcome-hero-grid">
            {/* Left Column: Heading, description, CTA, feature badges */}
            <section className="welcome-left-col">
              <p className="welcome-eyebrow">MokaPro • POS &amp; Roastery OS</p>

              <h1 className="welcome-heading">
                Selamat datang
                <br />
                di <span className="welcome-brand-highlight">MokaPro.</span>
              </h1>

              <p className="welcome-description">
                Transaksi kasir, antrean dapur barista, stok bahan baku, dan laporan
                operasional kafe terhubung dalam satu sistem terpadu.
              </p>

              <button
                type="button"
                className="welcome-cta-btn"
                onClick={() => navigate('/select-user')}
              >
                <span>Mulai Operasional</span>
                <svg
                  className="welcome-cta-arrow"
                  viewBox="0 0 24 24"
                  width="17"
                  height="17"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>

              <div className="welcome-badges-row">
                <div className="welcome-badge">
                  <svg
                    className="badge-check-icon"
                    viewBox="0 0 24 24"
                    width="13"
                    height="13"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>POS Terintegrasi</span>
                </div>

                <div className="welcome-badge">
                  <svg
                    className="badge-check-icon"
                    viewBox="0 0 24 24"
                    width="13"
                    height="13"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>Kitchen Display</span>
                </div>

                <div className="welcome-badge">
                  <svg
                    className="badge-check-icon"
                    viewBox="0 0 24 24"
                    width="13"
                    height="13"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>Monitoring Inventaris</span>
                </div>
              </div>
            </section>

            {/* Right Column: Auto-Sliding Preview Card */}
            <aside
              className="welcome-right-col"
              aria-label="Ringkasan platform MokaPro"
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
            >
              <div className="welcome-card-outer">
                <div className="welcome-card-inner">
                  {/* Card top status bar */}
                  <div className="card-header-bar">
                    <div className="card-header-brand">
                      <span className="card-live-dot" aria-hidden="true"></span>
                      <span className="card-header-title">Sistem Siap Operasional</span>
                    </div>
                    <span className="card-header-tagline">{currentSlide.badge}</span>
                  </div>

                  {/* Card inner body content */}
                  <div className="card-body">
                    <div key={currentSlide.id} className="card-text-fade">
                      <span className="card-eyebrow">{currentSlide.eyebrow}</span>
                      <h2 className="card-title">{currentSlide.title}</h2>
                      <p className="card-subtitle">{currentSlide.subtitle}</p>
                    </div>

                    {/* Image Carousel Track */}
                    <div className="card-image-wrap">
                      <div
                        className="card-carousel-track"
                        style={{ transform: `translateX(-${activeSlide * 100}%)` }}
                      >
                        {HERO_SLIDES.map((slide) => (
                          <div className="card-carousel-slide" key={slide.id}>
                            <img
                              src={slide.image}
                              alt={slide.alt}
                              className="card-image"
                            />
                          </div>
                        ))}
                      </div>

                      {/* Slide Dots Indicator */}
                      <div className="card-carousel-dots" role="tablist" aria-label="Pilih slide">
                        {HERO_SLIDES.map((slide, index) => (
                          <button
                            key={slide.id}
                            type="button"
                            role="tab"
                            aria-selected={activeSlide === index}
                            aria-label={`Slide ${index + 1}: ${slide.badge}`}
                            className={`carousel-dot ${activeSlide === index ? 'active' : ''}`}
                            onClick={() => setActiveSlide(index)}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="card-metrics-row">
                      <div className="card-metric-item">
                        <span className="metric-label">Alur Pesanan</span>
                        <span className="metric-value">Kasir → Barista</span>
                      </div>
                      <div className="card-metric-divider" aria-hidden="true"></div>
                      <div className="card-metric-item">
                        <span className="metric-label">Pembayaran</span>
                        <span className="metric-value">Tunai &amp; QRIS</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </main>

      {/* Footer bar */}
      <footer className="welcome-footer">
        <div className="welcome-footer-container">
          <p className="welcome-footer-copy">
            © 2026 MokaPro POS &amp; Roastery OS. Dirancang untuk operasional kopi spesialitas.
          </p>

          <div className="welcome-footer-status">
            <div className="status-indicator">
              <span className="status-dot" aria-hidden="true"></span>
              <span className="status-text">Cloud Tersinkronisasi</span>
            </div>
            <span className="status-separator" aria-hidden="true">•</span>
            <span className="terminal-id">Terminal #01</span>
          </div>
        </div>
      </footer>
    </div>
  );
}