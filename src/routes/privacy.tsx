import { createFileRoute, Link } from "@tanstack/react-router";
import {
  LockKeyhole,
  Fingerprint,
  Image,
  Handshake,
  ShieldCheck,
  Monitor,
  ArrowUpRight,
} from "lucide-react";
import { pageHead } from "@/lib/foundigo";
import { PageHeading } from "@/components/foundigo/shared";
export const Route = createFileRoute("/privacy")({
  head: () =>
    pageHead("Safety & privacy", "Keep private details private and make campus handovers safer."),
  component: Privacy,
});
function Privacy() {
  return (
    <div className="page-shell">
      <PageHeading
        eyebrow="GOOD VIBES. SMART BOUNDARIES."
        title="Kindness, with a little caution."
        description="Finding your things shouldn’t mean giving away your privacy."
      />
      <div className="privacy-hero">
        <ShieldCheck size={62} />
        <div>
          <h2>Your details. Your business.</h2>
          <p>
            Use public details to find a lead. Keep the proof of ownership private. Never share more
            than you need to.
          </p>
        </div>
      </div>
      <div className="privacy-grid">
        {[
          {
            Icon: LockKeyhole,
            title: "Private means private.",
            text: "Keep identifying details out of item names and public descriptions. Use private fields for information that can help establish ownership.",
          },
          {
            Icon: Fingerprint,
            title: "Identifiers aren’t clues to publish.",
            text: "Don’t post student ID numbers, serial numbers, passwords, payment card details, or your home address. These do not belong in public match summaries.",
          },
          {
            Icon: Image,
            title: "Give your photo a second look.",
            text: "Before uploading, check for visible IDs, addresses, screens, or documents. Crop or cover sensitive details. Automatic photo redaction is not confirmed.",
          },
          {
            Icon: Handshake,
            title: "Make the handover a safe one.",
            text: "Meet in a public campus space during the day. Verify ownership first. Ask campus staff for help if anything feels uncomfortable.",
          },
          {
            Icon: Monitor,
            title: "Know who can see your activity.",
            text: "Browser-session identity is not connected in this frontend. Report access and session rules must be verified against the existing service before launch.",
          },
          {
            Icon: ShieldCheck,
            title: "A match isn’t proof.",
            text: "Matching finds possible connections, not verified owners. Ownership verification and recovery confirmation need their own supported service steps.",
          },
        ].map(({ Icon, title, text }, i) => (
          <article className={`privacy-card category-${i}`} key={title}>
            <span className="privacy-card-icon">
              <Icon size={25} />
            </span>
            <h3>{title}</h3>
            <p>{text}</p>
          </article>
        ))}
      </div>
      <div className="content-card">
        <h3>A transparent little note</h3>
        <p>
          This frontend does not yet submit reports or collect verification answers. We cannot
          confirm the existing service’s storage, image access, session identity, or security
          protections until its code and API contract are supplied.
        </p>
        <Link to="/report" className="text-link">
          Prepare a report
          <ArrowUpRight size={16} />
        </Link>
      </div>
    </div>
  );
}
