import { useEffect, useRef } from 'react';
import styles from './LandingPage.module.css';
import { Database, BarChart3, Zap, ShieldCheck, Mail, ArrowRight } from 'lucide-react';
import heroGraphic from '../../assets/hero_graphic.png';

export default function LandingPage({ onGetStarted }: { onGetStarted: () => void }) {
  const observerRef = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    observerRef.current = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add(styles.visible);
        }
      });
    }, { threshold: 0.1 });

    const elements = document.querySelectorAll(`.${styles.featureCard}`);
    elements.forEach((el) => observerRef.current?.observe(el));

    return () => observerRef.current?.disconnect();
  }, []);

  return (
    <div className={styles.landingPage}>
      {/* Navbar */}
      <nav className={styles.navbar}>
        <div className={styles.logo}>
          <Zap size={28} fill="currentColor" />
          <span>DataAgent AI</span>
        </div>
        <div className={styles.navLinks}>
          <span className={styles.navLink}>Tính năng</span>
          <span className={styles.navLink}>Giải pháp</span>
          <span className={styles.navLink}>Bảng giá</span>
          <span className={styles.navLink}>Tài liệu</span>
        </div>
        <div className={styles.authButtons}>
          <button className={styles.btnOutline} onClick={onGetStarted}>Đăng nhập</button>
          <button className={styles.btnPrimary} onClick={onGetStarted}>Dùng thử miễn phí</button>
        </div>
      </nav>

      {/* Hero Section */}
      <section className={styles.hero}>
        <div className={styles.heroContent}>
          <div className={styles.heroBadge}>✨ Nền tảng phân tích dữ liệu thế hệ mới</div>
          <h1 className={styles.heroTitle}>
            Biến dữ liệu thành <span>Hành động</span> với Sức mạnh AI.
          </h1>
          <p className={styles.heroSubtitle}>
            Hệ thống đại lý dữ liệu thông minh giúp bạn truy vấn, phân tích và trực quan hóa dữ liệu chỉ bằng ngôn ngữ tự nhiên. Hiệu quả hơn, nhanh chóng hơn.
          </p>
          <div className={styles.authButtons}>
            <button className={styles.btnPrimary} style={{ padding: '16px 32px', fontSize: '1.1rem' }} onClick={onGetStarted}>
              Bắt đầu ngay <ArrowRight size={20} style={{ marginLeft: 8, verticalAlign: 'middle' }} />
            </button>
            <button className={styles.btnOutline} style={{ padding: '16px 32px', fontSize: '1.1rem' }}>
              Xem Demo
            </button>
          </div>
        </div>
        <div className={styles.heroVisual}>
          <div className={styles.heroImageWrapper}>
            <img src={heroGraphic} alt="DataAgent AI Hero" className={styles.heroImage} />
            <div className={styles.heroGlow}></div>
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className={styles.stats}>
        <div className={styles.statsGrid}>
          <div className={styles.statItem}>
            <div className={styles.statValue}>100ms</div>
            <div className={styles.statLabel}>Tốc độ truy vấn</div>
          </div>
          <div className={styles.statItem}>
            <div className={styles.statValue}>99.9%</div>
            <div className={styles.statLabel}>Độ chính xác AI</div>
          </div>
          <div className={styles.statItem}>
            <div className={styles.statValue}>500+</div>
            <div className={styles.statLabel}>Doanh nghiệp tin dùng</div>
          </div>
          <div className={styles.statItem}>
            <div className={styles.statValue}>24/7</div>
            <div className={styles.statLabel}>Hỗ trợ thông minh</div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className={styles.features}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Giải pháp Toàn diện</h2>
          <p className={styles.sectionDesc}>Khám phá các tính năng mạnh mẽ giúp doanh nghiệp của bạn tối ưu hóa dòng chảy dữ liệu.</p>
        </div>
        <div className={styles.featureGrid}>
          <div className={styles.featureCard}>
            <div className={styles.featureIcon}><Database size={24} /></div>
            <h3 className={styles.featureTitle}>Kết nối Đa nguồn</h3>
            <p className={styles.featureText}>Tích hợp nhanh chóng với SQL, NoSQL, Excel và các API của bên thứ ba trong vài giây.</p>
          </div>
          <div className={styles.featureCard}>
            <div className={styles.featureIcon}><BarChart3 size={24} /></div>
            <h3 className={styles.featureTitle}>Trực quan hóa Thông minh</h3>
            <p className={styles.featureText}>Tự động tạo biểu đồ và báo cáo dựa trên phân tích ngữ cảnh của AI.</p>
          </div>
          <div className={styles.featureCard}>
            <div className={styles.featureIcon}><Zap size={24} /></div>
            <h3 className={styles.featureTitle}>Xử lý Ngôn ngữ Tự nhiên</h3>
            <p className={styles.featureText}>Chỉ cần đặt câu hỏi như "Doanh thu tháng trước của tôi là bao nhiêu?", AI sẽ trả lời ngay.</p>
          </div>
          <div className={styles.featureCard}>
            <div className={styles.featureIcon}><ShieldCheck size={24} /></div>
            <h3 className={styles.featureTitle}>Bảo mật Tuyệt đối</h3>
            <p className={styles.featureText}>Dữ liệu của bạn được mã hóa đầu cuối và tuân thủ các tiêu chuẩn bảo mật quốc tế cao nhất.</p>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className={styles.ctaSection}>
        <div className={styles.ctaInner}>
          <h2 className={styles.ctaTitle}>Sẵn sàng bứt phá cùng dữ liệu?</h2>
          <p className={styles.ctaDesc}>Tham gia cùng hàng nghìn doanh nghiệp đang thay đổi cách họ làm việc với dữ liệu mỗi ngày.</p>
          <button className={styles.btnPrimary} style={{ background: 'white', color: 'var(--primary)', padding: '16px 40px' }} onClick={onGetStarted}>
            Đăng ký tài khoản miễn phí
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer style={{ padding: '60px 5%', borderTop: '1px solid var(--glass-border)', textAlign: 'center', color: '#94A3B8' }}>
        <div style={{ marginBottom: 20, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, color: 'white', fontWeight: 700 }}>
          <Zap size={24} fill="var(--primary)" color="var(--primary)" /> DataAgent AI
        </div>
        <p>© 2026 DataAgent AI. All rights reserved.</p>
        <div style={{ marginTop: 20, display: 'flex', justifyContent: 'center', gap: 20 }}>
          <span className={styles.navLink}>Chính sách bảo mật</span>
          <span className={styles.navLink}>Điều khoản sử dụng</span>
          <Mail size={20} className={styles.navLink} />
        </div>
      </footer>
    </div>
  );
}
