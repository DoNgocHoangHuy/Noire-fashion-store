import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, ArrowUpRight, Calendar, Clock, MapPin, Scissors } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useStore } from '../context/StoreContext'

const FABRICS = [
  {
    id: 'wool',
    name: 'Len Virgin Biella Super 130s – 150s',
    origin: 'Biella, Piedmont · Ý',
    weight: '280 – 320 gsm',
    image: '/images/knit-black.jpg',
    categorySlug: 'suits',
    categoryCta: 'Xem dòng Suit & Quần âu',
    summary:
      'Sợi len nguyên sinh chải kỹ với nguồn nước mềm vùng chân núi Alps mang lại độ rủ tự nhiên, đàn hồi chống nhăn cao và đứng phom vai sắc nét suốt ngày dài.',
    metrics: [
      { label: 'Độ thoáng khí 4 mùa', value: 90 },
      { label: 'Độ đứng phom & hồi nhăn', value: 95 },
      { label: 'Độ mịn bề mặt sợi', value: 92 },
    ],
  },
  {
    id: 'cashmere',
    name: 'Cashmere 2-Ply Nguyên Bản',
    origin: 'Alashan & dệt tại Ý',
    weight: '480 – 520 gsm',
    image: '/images/prod-knit.jpg',
    categorySlug: 'outerwear',
    categoryCta: 'Xem Áo khoác & Len Cashmere',
    summary:
      'Tuyển chọn từ lớp lông tơ mảnh dưới 15.5 micron, xoắn đôi 2-ply giúp áo măng tô và áo len cổ lọ giữ ấm vượt trội nhưng nhẹ tênh trên vai.',
    metrics: [
      { label: 'Độ mềm mượt tiếp xúc da', value: 98 },
      { label: 'Khả năng giữ ấm tự nhiên', value: 96 },
      { label: 'Trọng lượng siêu nhẹ', value: 91 },
    ],
  },
  {
    id: 'giza',
    name: 'Cotton Ai Cập Giza 87 2-Ply',
    origin: 'Châu thổ sông Nile · Dệt Albini',
    weight: '120/2 Poplin',
    image: '/images/atelier-craft.jpg',
    categorySlug: 'long-sleeve',
    categoryCta: 'Xem dòng Sơ mi & Áo tay dài',
    summary:
      'Dòng bông sợi siêu dài hiếm có với ánh bóng lụa tự nhiên không phai sau nhiều lần giặt, lý tưởng cho áo sơ mi công sở và sơ mi dạ tiệc.',
    metrics: [
      { label: 'Độ thoáng mát khí hậu nóng', value: 96 },
      { label: 'Độ bền sợi qua nhiều lần giặt', value: 94 },
      { label: 'Ánh mịn sang trọng tự nhiên', value: 93 },
    ],
  },
  {
    id: 'supima',
    name: 'Supima Cotton & Linen Bỉ',
    origin: 'California & Flanders',
    weight: '220 – 260 gsm',
    image: '/images/ss-white.jpg',
    categorySlug: 'short-sleeve',
    categoryCta: 'Xem Áo tay ngắn & Quần đùi',
    summary:
      'Xử lý mercerized chống xù lông kết hợp dệt dày đứng phom cho áo thun, polo dệt kim và quần đùi tây — mặc tối giản nhưng vẫn giữ khí chất chỉn chu.',
    metrics: [
      { label: 'Độ thấm hút & thoáng nhẹ', value: 95 },
      { label: 'Giữ cổ áo không bai giãn', value: 90 },
      { label: 'Cảm giác thoải mái hàng ngày', value: 97 },
    ],
  },
] as const

const CRAFT_STEPS = [
  {
    num: 'I',
    title: 'Đo 24 thông số hình thể',
    duration: '30 phút tại Boutique',
    summary:
      'Không chỉ đo ngực, eo, vai — thợ may ghi nhận độ xuôi vai, tư thế đứng và tỷ lệ lưng để phom áo ôm trọn dáng tự nhiên.',
    detail: 'Mọi thông số được lưu vào hồ sơ thành viên NOIRÉ để bạn đặt lại mẫu mới mà không cần đo lại từ đầu.',
  },
  {
    num: 'II',
    title: 'Cắt rập tay từng thân áo',
    duration: 'Canh sợi thủ công',
    summary:
      'Từng mảnh vải được canh sợi dọc thủ công, đảm bảo đường kẻ caro hoặc vân dệt khớp đều ở ve áo, vai và miệng túi.',
    detail: 'Chừa sẵn biên vải 3cm bên trong giúp dễ dàng nới hoặc bóp phom miễn phí khi cần chỉnh sửa.',
  },
  {
    num: 'III',
    title: 'Dựng phom Half-Canvas',
    duration: 'Cấu trúc vai mềm',
    summary:
      'Lớp dựng ngực tự nhiên khâu lược bên trong thay vì ép keo cứng, giúp áo ôm theo thân người càng mặc càng mềm mại.',
    detail: 'Cấu trúc vai mềm giải phóng chuyển động cánh tay mà vẫn giữ đường vai sắc nét.',
  },
  {
    num: 'IV',
    title: 'Thử phom & Hoàn thiện khuy',
    duration: 'Kiểm định 3 bước',
    summary:
      'Thùa khuyết tỉ mỉ, đính khuy sừng tự nhiên và hấp tạo dáng hơi nước trước khi bàn giao trong hộp cứng chữ ký.',
    detail: 'Bao gồm hỗ trợ chỉnh sửa phom dáng miễn phí trong 30 ngày tại cửa hàng 128 Quang Trung.',
  },
] as const

export function About() {
  const { products } = useStore()
  const reduceMotion = useReducedMotion()
  const [activeFabricId, setActiveFabricId] = useState<(typeof FABRICS)[number]['id']>('wool')
  const [activeStepIdx, setActiveStepIdx] = useState(0)

  const fabric = FABRICS.find((f) => f.id === activeFabricId) ?? FABRICS[0]
  const activeStep = CRAFT_STEPS[activeStepIdx]
  const catalogCount = products.length > 0 ? products.length : 64

  return (
    <div className="ed-page-paper">
      {/* 1. Studio Paper Architectural Split Hero */}
      <section className="ed-ab-hero">
        <div className="container ed-ab-hero-grid">
          <motion.div
            className="ed-ab-hero-copy"
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="orv-dot-label">
              <i aria-hidden="true" /> (MAISON NOIRÉ · TP. QUẢNG NGÃI)
            </span>
            <h1 className="ed-ab-title">
              KHÔNG CHẠY THEO
              <br />
              MÙA MỐT.<sup className="orv-year-sup">(&rsquo;26)</sup>
            </h1>
            <p className="ed-ab-lead">
              NOIRÉ — Men&apos;s Atelier ra đời từ niềm tin giản dị: một chiếc áo khoác tốt hay bộ suit chuẩn tỷ lệ có thể đồng hành cùng người đàn ông qua nhiều năm tháng mà không cần chi tiết phô trương.
            </p>
            <div className="orv-cta-group" style={{ marginTop: 10 }}>
              <Link to="/contact" className="orv-btn-solid">
                <span>Đặt lịch thử đồ riêng</span>
                <span className="orv-btn-disc" aria-hidden="true">
                  <Calendar size={14} />
                </span>
              </Link>
              <Link to="/collections" className="orv-btn-ghost">
                <span>Xem bộ sưu tập 2026</span>
                <ArrowUpRight size={14} />
              </Link>
            </div>

            {/* Verified Factual Atelier Standards Strip */}
            <div className="ed-ab-metrics">
              <div>
                <strong className="num">100%</strong>
                <span>Chất liệu sợi tự nhiên</span>
              </div>
              <div>
                <strong className="num">{catalogCount}</strong>
                <span>Thiết kế quần áo nam</span>
              </div>
              <div>
                <strong className="num">30 Ngày</strong>
                <span>Chỉnh phom &amp; đổi trả</span>
              </div>
            </div>
          </motion.div>

          <motion.div
            className="ed-ab-hero-frame"
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
          >
            <img src="/images/blazer-black.jpg" alt="NOIRÉ Men's Atelier — May đo đương đại" />
            <div className="ed-ab-frame-plate">
              <span>ATELIER FLAGSHIP</span>
              <strong>128 QUANG TRUNG · QUẢNG NGÃI</strong>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Obsidian Architectural Bar */}
      <div className="orv-bar">
        <div className="container orv-bar-inner">
          <span className="orv-bar-left">
            TRIẾT LÝ <em>ATELIER</em>
          </span>
          <a href="#atelier-fabrics" className="orv-bar-center">
            <span>THƯ VIỆN CHẤT LIỆU</span>
            <span className="orv-bar-circle" aria-hidden="true">
              <ArrowDown size={13} />
            </span>
          </a>
          <span className="orv-bar-right">LEN Ý · CASHMERE 2-PLY · GIZA 87</span>
        </div>
      </div>

      {/* 3. Pure Obsidian Manifesto + Duo Editorial Spread */}
      <section className="ed-ab-dark-band">
        <div className="container">
          <div className="ed-ab-manifesto-grid">
            <div>
              <span className="ed-index ed-index--light">[ 01 ] · TRIẾT LÝ XƯỞNG MAY</span>
              <h2 className="section-title" style={{ color: '#F5F2EC' }}>
                Tỷ lệ chuẩn mực cho dáng người hiện đại
              </h2>
              <blockquote className="ed-ab-quote">
                &ldquo;Sự sang trọng thật sự không nằm ở logo lớn — nó hiện diện ở đường vai thả tự nhiên, độ rủ của ống quần và cảm giác nhẹ bẫng khi bạn bước đi.&rdquo;
              </blockquote>
              <p className="ed-ab-dark-copy">
                Mỗi thiết kế tại NOIRÉ — từ áo thun Supima 260gsm mặc hàng ngày, sơ mi poplin Giza 87 cho đến bộ tuxedo dạ tiệc — đều được tinh chỉnh rập riêng cho tỷ lệ hình thể nam giới Việt.
              </p>
              <p className="ed-ab-dark-copy">
                Chúng tôi tập trung 100% vào quần áo nam may đo và trang phục cốt lõi, loại bỏ chi tiết thừa để ưu tiên chất lượng sợi vải, khuy sừng tự nhiên và lớp lót thoáng khí.
              </p>
              <Link to="/shop" className="orv-btn-ivory" style={{ marginTop: 12 }}>
                <span>Khám phá {catalogCount} thiết kế</span>
                <span className="orv-btn-disc-dark" aria-hidden="true">
                  <ArrowUpRight size={14} />
                </span>
              </Link>
            </div>

            <div className="ed-ab-duo">
              <div className="ed-ab-duo-tall">
                <img src="/images/cand-knit-black.jpg" alt="Cấu trúc phom dáng và chất liệu len NOIRÉ" loading="lazy" />
              </div>
              <div className="ed-ab-duo-short">
                <img src="/images/atelier-craft.jpg" alt="Sơ mi cotton Ai Cập Giza 87 may đo" loading="lazy" />
              </div>
            </div>
          </div>

          {/* 4. Bordered Interactive Fabric Archive (Orvante Panel Style) */}
          <div className="ed-ab-fabric-panel" id="atelier-fabrics">
            <div className="section-head" style={{ marginBottom: 32 }}>
              <div>
                <span className="ed-index ed-index--light">[ 02 ] · THƯ VIỆN CHẤT LIỆU</span>
                <h2 className="section-title" style={{ color: '#F5F2EC' }}>
                  Bốn dòng sợi làm nên chất liệu NOIRÉ
                </h2>
              </div>
              <span style={{ fontSize: 13, color: 'rgba(245,242,236,0.68)' }}>
                Chọn từng dòng vải để xem đặc tính &amp; ứng dụng
              </span>
            </div>

            <div className="fabric-archive">
              <div className="fabric-tabs" role="tablist" aria-label="Chọn chất liệu vải">
                {FABRICS.map((f, idx) => (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={activeFabricId === f.id}
                    className={`fabric-tab-btn ed-fabric-tab${activeFabricId === f.id ? ' active' : ''}`}
                    onClick={() => setActiveFabricId(f.id)}
                  >
                    <div>
                      <div style={{ fontSize: 11.5, color: 'var(--champagne)', letterSpacing: '0.12em', marginBottom: 4 }}>
                        0{idx + 1} · {f.origin}
                      </div>
                      <strong className="serif" style={{ fontSize: 17.5, fontWeight: 500 }}>
                        {f.name}
                      </strong>
                    </div>
                    <ArrowUpRight size={17} style={{ flexShrink: 0 }} />
                  </button>
                ))}
              </div>

              <div className="fabric-stage ed-fabric-stage">
                <div className="fabric-stage-img">
                  <img key={fabric.image} src={fabric.image} alt={fabric.name} />
                </div>
                <div className="fabric-stage-body">
                  <div>
                    <span className="ed-index ed-index--light">
                      {fabric.origin} · {fabric.weight}
                    </span>
                    <h3 className="serif" style={{ fontSize: 24, margin: '6px 0 12px', color: '#F5F2EC', fontWeight: 500 }}>
                      {fabric.name}
                    </h3>
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.75, color: 'rgba(245,242,236,0.78)' }}>
                      {fabric.summary}
                    </p>
                  </div>

                  <div style={{ display: 'grid', gap: 12 }}>
                    {fabric.metrics.map((m) => (
                      <div className="fabric-meter-row" key={m.label}>
                        <div className="fabric-meter-head">
                          <span>{m.label}</span>
                          <strong className="num" style={{ color: '#F5F2EC' }}>
                            {m.value}%
                          </strong>
                        </div>
                        <div className="fabric-meter-track">
                          <div className="fabric-meter-fill" style={{ width: `${m.value}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>

                  <Link to={`/shop?category=${fabric.categorySlug}`} className="orv-btn-ivory" style={{ alignSelf: 'flex-start' }}>
                    <span>{fabric.categoryCta}</span>
                    <span className="orv-btn-disc-dark" aria-hidden="true">
                      <ArrowUpRight size={14} />
                    </span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Sculpted Alabaster Sheet — Craft Process + Single Flagship */}
      <div className="orv-store-sheet">
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="ed-index">[ 03 ] · QUY TRÌNH CHẾ TÁC</span>
                <h2 className="section-title">Từ thước vải thô đến phom dáng hoàn chỉnh</h2>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, color: 'var(--stone)' }}>
                <Scissors size={16} color="#0e0e0e" /> Chọn từng công đoạn để xem chi tiết
              </div>
            </div>

            <div className="craft-steps-grid">
              {CRAFT_STEPS.map((step, idx) => (
                <button
                  key={step.num}
                  type="button"
                  className={`craft-step-card${activeStepIdx === idx ? ' active' : ''}`}
                  onClick={() => setActiveStepIdx(idx)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', width: '100%' }}>
                    <span className="craft-step-num">{step.num}</span>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {step.duration}
                    </span>
                  </div>
                  <strong className="serif" style={{ fontSize: 18, lineHeight: 1.25 }}>
                    {step.title}
                  </strong>
                  <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65 }}>
                    {step.summary}
                  </p>
                </button>
              ))}
            </div>

            <div className="ed-step-callout">
              <div style={{ maxWidth: 740, fontSize: 14, lineHeight: 1.7 }}>
                <strong>
                  Giai đoạn {activeStep.num} · {activeStep.title}:
                </strong>{' '}
                <span className="muted">{activeStep.detail}</span>
              </div>
              <Link to="/contact" className="orv-btn-solid">
                <span>Đặt lịch trải nghiệm</span>
                <span className="orv-btn-disc" aria-hidden="true">
                  <ArrowUpRight size={14} />
                </span>
              </Link>
            </div>
          </div>
        </section>

        {/* Single Storefront in Quảng Ngãi */}
        <section className="section section-white">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="ed-index">[ 04 ] · CỬA HÀNG DUY NHẤT</span>
                <h2 className="section-title">Không gian NOIRÉ tại TP. Quảng Ngãi</h2>
              </div>
              <Link to="/contact" className="section-link">
                Đặt lịch ghé cửa hàng <ArrowRight size={14} />
              </Link>
            </div>

            <article className="ed-flagship-card">
              <div className="ed-flagship-media">
                <img src="/images/prod-knit.jpg" alt="NOIRÉ Chi nhánh TP. Quảng Ngãi" loading="lazy" />
              </div>
              <div className="ed-flagship-body">
                <div>
                  <span className="orv-dot-label">
                    <i aria-hidden="true" /> QUẢNG NGÃI · CHI NHÁNH DUY NHẤT
                  </span>
                  <h3 className="serif" style={{ fontSize: 28, margin: '10px 0 14px', letterSpacing: '-0.03em' }}>
                    NOIRÉ — 128 Quang Trung
                  </h3>
                  <div style={{ display: 'grid', gap: 9, fontSize: 14, color: 'var(--stone)' }}>
                    <span style={{ display: 'flex', gap: 9, alignItems: 'center' }}>
                      <MapPin size={15} color="#0e0e0e" /> 128 Quang Trung, P. Lê Hồng Phong, TP. Quảng Ngãi
                    </span>
                    <span style={{ display: 'flex', gap: 9, alignItems: 'center' }}>
                      <Clock size={15} color="#0e0e0e" /> 08:30 – 21:00 tất cả các ngày trong tuần
                    </span>
                  </div>
                </div>
                <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.75 }}>
                  Không gian thử đồ yên tĩnh với trọn bộ {catalogCount} thiết kế quần áo nam, khu xem chất liệu trực tiếp và hỗ trợ chỉnh phom miễn phí trong 30 ngày.
                </p>
                <Link to="/contact" className="orv-btn-solid" style={{ alignSelf: 'flex-start' }}>
                  <span>Xem chỉ đường &amp; Đặt lịch</span>
                  <span className="orv-btn-disc" aria-hidden="true">
                    <ArrowUpRight size={14} />
                  </span>
                </Link>
              </div>
            </article>
          </div>
        </section>
      </div>
    </div>
  )
}
