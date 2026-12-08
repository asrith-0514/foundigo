import { Link } from "@tanstack/react-router";
import { ShieldCheck, Handshake, LockKeyhole, CheckCircle2, Clock3 } from "lucide-react";
import { PageHeading, IntegrationNotice } from "./shared";
export function StatusPage({ recovery = false }: { recovery?: boolean }) {
  const Icon = recovery ? Handshake : ShieldCheck;
  return (
    <div className="page-shell status-shell">
      <PageHeading
        eyebrow={recovery ? "THE HAPPY ENDING" : "LET’S MAKE SURE IT’S YOURS"}
        title={recovery ? "Bring it home. Safely." : "Your thing. Your proof."}
        description={
          recovery
            ? "A safe handover and a confirmed recovery. That’s the goal."
            : "A familiar item is a promising lead. Private ownership verification is the next step."
        }
      />
      <IntegrationNotice />
      <div className="status-card">
        <span className="status-main-icon">
          <Icon size={46} />
        </span>
        <span className="badge pending">
          <Clock3 size={14} />
          Awaiting integration
        </span>
        <h2>{recovery ? "Recovery is not confirmed." : "Verification is not available yet."}</h2>
        <p>
          {recovery
            ? "No item details, handover information, or recovery status have been received from the service. An item is only marked recovered after backend confirmation."
            : "Private questions and answers must be handled by the existing verification service. We won’t collect sensitive answers or claim successful verification without it."}
        </p>
        {!recovery && (
          <div className="disabled-question">
            <label htmlFor="private-answer">Private ownership question</label>
            <p>Questions will appear here when the service is connected.</p>
            <input
              id="private-answer"
              disabled
              placeholder="Private answers are not being collected"
            />
          </div>
        )}
        <button className="button primary" disabled>
          {recovery ? <CheckCircle2 size={18} /> : <LockKeyhole size={18} />}{" "}
          {recovery ? "Confirm recovery" : "Submit for verification"}
        </button>
        <small>
          {recovery
            ? "Confirmation requires a supported recovery endpoint."
            : "Answers should never appear in public cards or match summaries."}
        </small>
      </div>
      <div className="content-card">
        <h3>{recovery ? "A few good handover habits" : "How private verification should work"}</h3>
        <ol className="number-list">
          {(recovery
            ? [
                "Meet in a busy campus location during the day.",
                "Avoid sharing home addresses or sensitive contact details.",
                "Verify ownership before handing over an item.",
                "Wait for both parties and the service to confirm recovery.",
              ]
            : [
                "Review the actual matching evidence.",
                "Answer identifying questions privately, not in public descriptions.",
                "Wait for the verification service to establish ownership.",
                "Arrange a safe campus handover only after verification.",
              ]
          ).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </div>
      <Link to={recovery ? "/reports" : "/matches"} className="text-link">
        Back to {recovery ? "my reports" : "my matches"}
      </Link>
    </div>
  );
}
