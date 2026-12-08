import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  ScanSearch,
  Heart,
  Search,
  Sparkles,
  ShieldCheck,
  Smartphone,
  KeyRound,
  WalletCards,
  Zap,
} from "lucide-react";
import { categoryIcons } from "@/lib/category-icons";
import { feedOptions, categories } from "@/lib/foundigo";
import { EmptyState, IntegrationNotice, ItemCard, PrivacyStrip, Reveal } from "./shared";

const tickerMessages = [
  "LOST THINGS. FOUND PEOPLE.",
  "A LITTLE KINDNESS. A BIG COMEBACK.",
  "GOOD CAMPUS ENERGY.",
  "HELP SOMEONE FIND THEIR THINGS.",
];

const categoryNotes = [
  "Phones, buds & tech",
  "Everyday carry",
  "The little essentials",
  "Notes & next chapters",
  "Important, kept private",
  "The uniquely yours",
];

export function Home() {
  const {
    data: { items, status },
  } = useSuspenseQuery(feedOptions);
  const lostItems = items.filter((item) => item.type === "lost").slice(0, 2);
  const foundItems = items.filter((item) => item.type === "found").slice(0, 2);

  return (
    <div className="home">
      <section className="hero">
        <motion.div
          className="hero-copy"
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="campus-pill">
            <span className="live-dot" /> YOUR CAMPUS, BUT MORE CONNECTED
            <ArrowUpRight size={13} />
          </div>
          <span className="hero-issue">THE COMEBACK CLUB — EST. FOR EVERY STUDENT</span>
          <h1 aria-label="Your lost things deserve a comeback.">
            Your lost things
            <br />
            deserve a<br />
            <span className="comeback">
              comeback
              <svg viewBox="0 0 450 20" preserveAspectRatio="none" aria-hidden="true">
                <motion.path
                  d="M3 12 Q210 -1 446 10 M16 18 Q210 7 415 16"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.9, delay: 0.55 }}
                />
              </svg>
            </span>
            <span className="hero-period">.</span>
          </h1>
          <p>
            The campus lost & found, with main-character energy. Turn “where did I leave it?” into
            “wait, you found it?”
          </p>
          <div className="hero-buttons">
            <Link to="/report" search={{ type: "lost" }} className="button primary">
              <Search size={18} />I lost something
              <ArrowUpRight size={18} />
            </Link>
            <Link to="/report" search={{ type: "found" }} className="button found-button">
              <ScanSearch size={19} />I found something
              <ArrowUpRight size={18} />
            </Link>
          </div>
          <div className="hero-caption">
            <span className="small-heart">
              <Heart size={14} fill="currentColor" />
            </span>
            <span>Less panic. More people looking out for each other.</span>
          </div>
        </motion.div>

        <motion.div
          className="hero-art"
          initial={{ opacity: 0, scale: 0.94, rotate: 0 }}
          animate={{ opacity: 1, scale: 1, rotate: 1.5 }}
          transition={{ duration: 0.75, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="art-grid" aria-hidden="true" />
          <div className="hero-image-wrap">
            <img
              className="hero-collage"
              src="/campus-collage-fallback.svg"
              alt="A coral backpack, violet headphones, yellow wallet and keys floating together"
              width={1024}
              height={1024}
              fetchPriority="high"
            />
          </div>
          <motion.span
            className="floating-label lost-label"
            animate={{ y: [0, -7, 0], rotate: [-6, -4, -6] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
          >
            <Search size={16} />
            <strong>LOST IT?</strong>
            <span>Start the search.</span>
          </motion.span>
          <motion.span
            className="floating-label found-label"
            animate={{ y: [0, 7, 0], rotate: [5, 3, 5] }}
            transition={{ duration: 5.8, repeat: Infinity, ease: "easeInOut" }}
          >
            <Sparkles size={16} />
            <strong>FOUND IT!</strong>
            <span>Good karma unlocked.</span>
          </motion.span>
          <motion.div
            className="hero-mini-card phone-mini"
            animate={{ y: [0, -9, 0] }}
            transition={{ duration: 4.4, repeat: Infinity, ease: "easeInOut" }}
            aria-hidden="true"
          >
            <Smartphone size={22} />
            <span>PHONE</span>
          </motion.div>
          <motion.div
            className="hero-mini-card key-mini"
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 4.9, repeat: Infinity, ease: "easeInOut" }}
            aria-hidden="true"
          >
            <KeyRound size={20} />
            <WalletCards size={18} />
          </motion.div>
          <span className="art-star star-one" aria-hidden="true">
            ✳
          </span>
          <span className="art-star star-two" aria-hidden="true">
            ✦
          </span>
          <span className="art-sticker">
            YOUR STUFF
            <br />
            HAS A<br />
            COMEBACK ERA
            <ArrowUpRight size={19} />
          </span>
          <span className="art-caption">a little campus detective work →</span>
        </motion.div>
      </section>

      <div
        className="marquee"
        aria-label="Lost things. Found people. A little kindness. A big comeback."
      >
        <div className="ticker-track">
          {[0, 1].map((group) => (
            <div className="ticker-group" key={group} aria-hidden={group === 1}>
              {tickerMessages.map((message) => (
                <span key={`${group}-${message}`}>
                  {message} <Sparkles size={16} />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      <Reveal className="section categories-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">01 / THE USUAL SUSPECTS</span>
            <h2>
              What’s your thing<span className="text-violet">?</span>
            </h2>
            <p>Six categories. Plenty of ways to start the search.</p>
          </div>
          <Link to="/explore" className="text-link">
            Explore everything
            <ArrowUpRight size={17} />
          </Link>
        </div>
        <div className="category-grid">
          {categories.map((category, i) => {
            const Icon = categoryIcons[i] ?? Search;
            return (
              <motion.div
                key={category}
                className={`category-cell category-span-${i}`}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.055 }}
              >
                <Link to="/explore" search={{ category }} className={`category-card category-${i}`}>
                  <span className="category-number">0{i + 1}</span>
                  <span className="category-icon">
                    <Icon size={31} strokeWidth={1.7} />
                  </span>
                  <span className="category-text">
                    <strong>{category}</strong>
                    <small>{categoryNotes[i]}</small>
                  </span>
                  <span className="category-arrow">
                    <ArrowUpRight size={17} />
                  </span>
                  <span className="category-decoration" aria-hidden="true" />
                </Link>
              </motion.div>
            );
          })}
        </div>
      </Reveal>

      <Reveal className="section recent-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">02 / CAMPUS DETECTIVE MODE</span>
            <h2>Somewhere on campus…</h2>
            <p>A missing favourite could be one good person away from its comeback.</p>
          </div>
          <Link to="/explore" className="button outlined">
            Open the feed
            <ArrowUpRight size={16} />
          </Link>
        </div>
        <IntegrationNotice compact status={status} />
        <div className="recent-grid">
          {(
            [
              { type: "lost", title: "Recently lost", items: lostItems },
              { type: "found", title: "Recently found", items: foundItems },
            ] as const
          ).map((panel) => (
            <section className={`recent-panel recent-${panel.type}`} key={panel.type}>
              <div className="recent-panel-heading">
                <span className={`badge ${panel.type}`}>
                  <span />
                  {panel.title}
                </span>
                <Link
                  to="/explore"
                  search={{ type: panel.type }}
                  className="round-link"
                  aria-label={`Explore ${panel.type} items`}
                >
                  <ArrowUpRight size={18} />
                </Link>
              </div>
              {panel.items.length ? (
                <div className="recent-items">
                  {panel.items.map((item) => (
                    <ItemCard
                      key={item.id}
                      item={item}
                      variant={panel.type === "lost" ? "recently-lost" : "recently-found"}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState compact />
              )}
            </section>
          ))}
        </div>
      </Reveal>

      <section className="how-section section">
        <Reveal>
          <div className="section-heading">
            <div>
              <span className="eyebrow">03 / SMALL STEPS. HAPPY ENDINGS.</span>
              <h2>Lost → found → reunited.</h2>
            </div>
            <span className="handwritten">
              That’s the whole idea.
              <ArrowRight size={30} />
            </span>
          </div>
        </Reveal>
        <div className="how-grid">
          {[
            {
              title: "Report it.",
              text: "Lost your favourite thing? Found someone else’s? A few useful details get the story moving.",
              Icon: Search,
              tag: "SPILL THE DETAILS",
            },
            {
              title: "Find your lead.",
              text: "Review real potential matches and public evidence. No made-up scores. No shortcuts.",
              Icon: ScanSearch,
              tag: "CONNECT THE DOTS",
            },
            {
              title: "Make the comeback.",
              text: "Verify ownership privately, plan a safe campus handover, and bring it home.",
              Icon: ShieldCheck,
              tag: "HAPPY ENDING, LOADING",
            },
          ].map((step, i) => (
            <motion.article
              className={`how-card how-${i}`}
              key={step.title}
              initial={{ opacity: 0, y: 30, rotate: i === 1 ? 1 : -1 }}
              whileInView={{ opacity: 1, y: 0, rotate: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ delay: i * 0.1, duration: 0.5 }}
            >
              <div className="how-top">
                <span>0{i + 1}</span>
                <span className="how-icon">
                  <step.Icon size={29} />
                </span>
              </div>
              <span className="micro-label">{step.tag}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
              <span className="how-line" />
            </motion.article>
          ))}
        </div>
      </section>

      <Reveal className="section">
        <PrivacyStrip />
      </Reveal>

      <Reveal className="community-wrap">
        <section className="community-banner">
          <div>
            <span className="eyebrow">04 / IT TAKES A CAMPUS</span>
            <h2>
              Be someone’s favourite
              <br />
              <span>notification.</span>
            </h2>
            <p>Found something? One small report could make someone’s day.</p>
            <Link to="/report" search={{ type: "found" }} className="button found-button">
              I found something
              <ArrowUpRight size={18} />
            </Link>
          </div>
          <div className="community-art" aria-hidden="true">
            <span className="notification-card">
              <span className="notification-icon">
                <Heart size={22} fill="currentColor" />
              </span>
              <span>
                <small>GOOD KARMA CLUB</small>
                <strong>You made someone’s day.</strong>
              </span>
              <Zap size={18} />
            </span>
            <span className="community-star">✦</span>
            <span className="community-pill">KINDNESS LOOKS GOOD ON YOU</span>
          </div>
        </section>
      </Reveal>
    </div>
  );
}
