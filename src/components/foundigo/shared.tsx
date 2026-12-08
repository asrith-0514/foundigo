import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import {
  Backpack,
  ArrowUpRight,
  Search,
  Sparkles,
  ShieldCheck,
  MapPin,
  CalendarDays,
  BookOpen,
  Headphones,
  KeyRound,
  FileText,
  Glasses,
  Radio,
  ArrowRight,
  ScanSearch,
  Smartphone,
  WalletCards,
} from "lucide-react";
import type { PublicItem, PublicMatch } from "@/lib/foundigo";

export const categoryIcons = [Headphones, Backpack, KeyRound, BookOpen, FileText, Glasses];

export function getCategoryIcon(category: string) {
  const normalized = category.toLowerCase();
  if (normalized.includes("electronic")) return Headphones;
  if (normalized.includes("bag")) return Backpack;
  if (normalized.includes("accessor")) return KeyRound;
  if (normalized.includes("book")) return BookOpen;
  if (normalized.includes("document")) return FileText;
  if (normalized.includes("phone")) return Smartphone;
  if (normalized.includes("wallet")) return WalletCards;
  return Glasses;
}

export function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function EmptyState({
  kind = "items",
  filtered = false,
  compact = false,
}: {
  kind?: "items" | "reports" | "matches";
  filtered?: boolean;
  compact?: boolean;
}) {
  const Icon = kind === "matches" ? ScanSearch : Search;
  return (
    <div className={`empty-state ${compact ? "empty-compact" : ""}`}>
      <div className="empty-art" aria-hidden="true">
        <span className="empty-orbit" />
        <Icon size={compact ? 25 : 34} strokeWidth={1.7} />
        <Sparkles className="empty-spark" size={compact ? 17 : 22} />
      </div>
      <div className="empty-copy">
        <span className="micro-label">{filtered ? "NO RESULTS" : "READY WHEN YOU ARE"}</span>
        <h3>
          {filtered
            ? "No clues here. Try another angle."
            : kind === "matches"
              ? "Your next reunion starts with a report."
              : kind === "reports"
                ? "Your comeback stories will live here."
                : "The campus feed is ready for real stories."}
        </h3>
        <p>
          {filtered
            ? "Clear a filter or try a broader search. No records have been invented to fill this space."
            : kind === "matches"
              ? "Real potential matches and public evidence will appear after the campus service is connected. A match is a lead, not proof of ownership."
              : kind === "reports"
                ? "Once browser-session access is connected, your real reports and their status will appear here."
                : "No live reports are available yet. Connect the campus service to see real lost and found items here."}
        </p>
      </div>
      <Link to="/report" className="text-link">
        {kind === "matches" ? "Report your missing item" : "Start a report"}
        <ArrowUpRight size={16} />
      </Link>
    </div>
  );
}

export function IntegrationNotice({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`integration-notice ${compact ? "compact" : ""}`} role="status">
      <span className="connection-icon">
        <Radio size={16} />
      </span>
      <span>
        <strong>Campus connection pending.</strong>{" "}
        {compact
          ? "No live student reports are shown."
          : "Real report and match data will appear after the existing FOUNDIGO service is linked. Nothing here is simulated."}
      </span>
      <span className="connection-status">OFFLINE</span>
    </div>
  );
}

export function PageHeading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <motion.div
      className="page-heading"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <div>
        <span className="eyebrow">
          <span />
          {eyebrow}
        </span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children && <div className="page-heading-action">{children}</div>}
    </motion.div>
  );
}

function ItemArtwork({ item, featured = false }: { item: PublicItem; featured?: boolean }) {
  const Icon = getCategoryIcon(item.category);
  return (
    <div className="item-image">
      {item.imageUrl ? (
        <img src={item.imageUrl} alt={item.name} width={640} height={480} loading="lazy" />
      ) : (
        <div className="item-placeholder" aria-label={`${item.category} image unavailable`}>
          <span className="item-placeholder-ring" />
          <Icon size={featured ? 72 : 50} strokeWidth={1.35} />
          <span className="micro-label">IMAGE NOT AVAILABLE</span>
        </div>
      )}
      <span className={`badge ${item.type}`}>
        <span />
        {item.type}
      </span>
    </div>
  );
}

export type ItemCardVariant =
  "standard" | "featured" | "compact" | "recently-lost" | "recently-found" | "potential-match";

export function ItemCard({
  item,
  compact = false,
  variant,
}: {
  item: PublicItem;
  compact?: boolean;
  variant?: ItemCardVariant;
}) {
  const selectedVariant =
    variant ?? (compact ? "compact" : item.type === "lost" ? "recently-lost" : "recently-found");
  const CategoryIcon = getCategoryIcon(item.category);
  return (
    <motion.article
      layout
      className={`item-card item-${selectedVariant}`}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -5 }}
      transition={{ duration: 0.25 }}
    >
      <ItemArtwork item={item} featured={selectedVariant === "featured"} />
      <div className="item-body">
        <span className="item-category">
          <CategoryIcon size={13} />
          {item.category}
        </span>
        <h3>{item.name}</h3>
        <div className="item-meta">
          <p>
            <MapPin size={14} />
            {item.location}
          </p>
          <p>
            <CalendarDays size={14} />
            {item.date}
          </p>
        </div>
        <div className="item-footer">
          <span className="item-status">{item.status}</span>
          <Link
            to="/reports/$id"
            params={{ id: item.id }}
            className="round-link"
            aria-label={`View ${item.name}`}
          >
            <ArrowUpRight size={17} />
          </Link>
        </div>
      </div>
    </motion.article>
  );
}

export function MatchCard({ match, featured = false }: { match: PublicMatch; featured?: boolean }) {
  return (
    <motion.article
      className={`match-card ${featured ? "match-featured" : ""}`}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
    >
      <div className="match-card-top">
        <span className="micro-label">POTENTIAL MATCH</span>
        <span className="badge pending">Needs review</span>
      </div>
      <div className="match-card-comparison">
        {([match.lost, match.found] as const).map((item, index) => (
          <div className="match-item" key={`${match.id}-${item.id}`}>
            <ItemArtwork item={item} />
            <span className={`badge ${index === 0 ? "lost" : "found"}`}>
              {index === 0 ? "Lost report" : "Found report"}
            </span>
            <h3>{item.name}</h3>
            <p>
              <MapPin size={13} /> {item.location}
            </p>
            <p>
              <CalendarDays size={13} /> {item.date}
            </p>
          </div>
        ))}
        <span className="match-connector" aria-hidden="true">
          <Sparkles size={20} />
        </span>
      </div>
      <div className="match-evidence">
        <span className="micro-label">PUBLIC MATCHING EVIDENCE</span>
        {match.evidence.length ? (
          <ul>
            {match.evidence.map((evidence) => (
              <li key={evidence}>{evidence}</li>
            ))}
          </ul>
        ) : (
          <p>No public evidence was supplied for this match.</p>
        )}
      </div>
      <div className="match-card-footer">
        <span>A lead, not proof of ownership.</span>
        <Link to="/matches/$id" params={{ id: match.id }} className="button primary">
          Review match <ArrowRight size={16} />
        </Link>
      </div>
    </motion.article>
  );
}

export function PrivacyStrip() {
  return (
    <section className="privacy-strip">
      <div className="privacy-shield" aria-hidden="true">
        <span />
        <ShieldCheck size={37} />
      </div>
      <div>
        <span className="micro-label">PRIVACY IS PART OF THE PLOT</span>
        <h3>Your details. Your business.</h3>
        <p>Public clues find the lead. Private details help verify the owner.</p>
      </div>
      <Link to="/privacy" className="button outlined">
        Safety & privacy
        <ArrowUpRight size={16} />
      </Link>
    </section>
  );
}
