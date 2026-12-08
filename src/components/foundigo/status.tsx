import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck,
  Handshake,
  LockKeyhole,
  CheckCircle2,
  Clock3,
  AlertCircle,
  ArrowRight,
} from "lucide-react";
import { foundigoService, verificationOptions } from "@/lib/foundigo";
import { PageHeading, IntegrationNotice, SignInRequiredNotice } from "./shared";

export function StatusPage({
  recovery = false,
  matchId,
}: {
  recovery?: boolean;
  matchId?: string;
}) {
  const Icon = recovery ? Handshake : ShieldCheck;
  const queryClient = useQueryClient();
  const { data } = useQuery({
    ...verificationOptions(matchId ?? ""),
    enabled: Boolean(matchId),
  });

  const [answer, setAnswer] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const isReady = data?.status === "ready";
  const matchStatus = data?.matchStatus ?? "unavailable";
  const alreadyConfirmedByMe =
    Boolean(isReady) &&
    ((data?.viewerRole === "claimant" && data.claimantConfirmed) ||
      (data?.viewerRole === "finder" && data.finderConfirmed));
  const canSubmitVerification =
    !recovery &&
    isReady &&
    data?.viewerRole === "claimant" &&
    matchStatus === "potential" &&
    (data?.attemptsLeft ?? 0) > 0;
  const canConfirmRecovery =
    recovery && isReady && matchStatus === "verified" && !alreadyConfirmedByMe;

  async function handleVerify() {
    if (!matchId || !answer.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await foundigoService.submitVerificationAnswer(matchId, answer);
      setFeedback({
        kind: result.matched ? "ok" : "error",
        text: `${result.message}${result.matched ? "" : ` (${result.attemptsLeft} attempt(s) left)`}`,
      });
      await queryClient.invalidateQueries({ queryKey: ["foundigo"] });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Verification check failed.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmRecovery() {
    if (!matchId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await foundigoService.confirmRecovery(matchId, note.trim() || undefined);
      setFeedback({ kind: "ok", text: result.message });
      await queryClient.invalidateQueries({ queryKey: ["foundigo"] });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Recovery confirmation failed.",
      });
    } finally {
      setSubmitting(false);
    }
  }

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
      <IntegrationNotice
        status={
          data?.status === "ready" || data?.status === "unauthenticated" ? "ready" : "unavailable"
        }
      />
      {data?.status === "unauthenticated" ? (
        <SignInRequiredNotice
          context={recovery ? "confirming item recovery" : "submitting private ownership proof"}
        />
      ) : null}
      <div className="status-card">
        <span className="status-main-icon">
          <Icon size={46} />
        </span>
        <span
          className={`badge ${matchStatus === "verified" || matchStatus === "recovered" ? "found" : "pending"}`}
        >
          <Clock3 size={14} />
          {!isReady
            ? "Awaiting integration"
            : matchStatus === "recovered"
              ? "Recovered"
              : matchStatus === "verified"
                ? "Verified"
                : matchStatus === "locked"
                  ? "Locked"
                  : `${data?.attemptsLeft ?? 0} attempt(s) left`}
        </span>
        <h2>
          {recovery
            ? matchStatus === "recovered"
              ? "Recovery confirmed."
              : matchStatus === "verified"
                ? "Ready for safe campus handover."
                : "Recovery is not confirmed."
            : !isReady
              ? "Verification is not available yet."
              : matchStatus === "verified" || matchStatus === "recovered"
                ? "Ownership verified."
                : matchStatus === "locked"
                  ? "Verification locked."
                  : "Verify ownership privately."}
        </h2>
        <p>
          {recovery
            ? matchStatus === "recovered"
              ? "Both reports have been marked recovered."
              : matchStatus === "verified"
                ? alreadyConfirmedByMe
                  ? "Your confirmation is recorded. Waiting for the other party to confirm handover before marking recovered."
                  : "Ownership has been verified. Both claimant and finder confirm recovery once handover is complete."
                : data?.message ||
                  "No item details, handover information, or recovery status have been received from the service. An item is only marked recovered after backend confirmation."
            : !isReady
              ? data?.message ||
                "Private questions and answers must be handled by the verification service. We won’t collect sensitive answers or claim successful verification without it."
              : data?.prompt}
        </p>

        {!recovery && (
          <div className="disabled-question">
            <label htmlFor="private-answer">Private ownership question</label>
            <p>
              {isReady
                ? data?.viewerRole === "finder"
                  ? "Only the lost-item claimant can submit verification answers."
                  : "Your answer is evaluated privately on the server and never shown publicly."
                : "Questions will appear here when the service is connected."}
            </p>
            <input
              id="private-answer"
              disabled={!canSubmitVerification || submitting}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder={
                canSubmitVerification
                  ? "Enter a specific detail only the owner would know…"
                  : "Private answers are not being collected"
              }
            />
          </div>
        )}

        {recovery && canConfirmRecovery && (
          <div className="disabled-question">
            <label htmlFor="recovery-note">Handover note (optional)</label>
            <input
              id="recovery-note"
              disabled={submitting}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Met at Central Library desk"
            />
          </div>
        )}

        {feedback && (
          <div className={feedback.kind === "error" ? "form-error" : "image-ready"} role="alert">
            {feedback.kind === "error" ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
            {feedback.text}
          </div>
        )}

        {recovery ? (
          <button
            className="button primary"
            disabled={!canConfirmRecovery || submitting}
            onClick={handleConfirmRecovery}
          >
            <CheckCircle2 size={18} />{" "}
            {alreadyConfirmedByMe
              ? "Waiting for other party"
              : submitting
                ? "Confirming…"
                : "Confirm recovery"}
          </button>
        ) : matchStatus === "verified" && matchId ? (
          <Link to="/recovery/$id" params={{ id: matchId }} className="button primary">
            Proceed to recovery <ArrowRight size={18} />
          </Link>
        ) : (
          <button
            className="button primary"
            disabled={!canSubmitVerification || submitting || !answer.trim()}
            onClick={handleVerify}
          >
            <LockKeyhole size={18} /> {submitting ? "Checking answer…" : "Submit for verification"}
          </button>
        )}

        <small>
          {recovery
            ? "Confirmation requires verified ownership and backend authorization."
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
