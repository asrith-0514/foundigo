import { useState, useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import {
  Search,
  ScanSearch,
  ArrowRight,
  ArrowLeft,
  Check,
  UploadCloud,
  X,
  LockKeyhole,
  AlertCircle,
  Eye,
  ImagePlus,
  ShieldCheck,
} from "lucide-react";
import { categoryIcons } from "@/lib/category-icons";
import {
  categories,
  locations,
  emptyDraft,
  getLocalTodayDate,
  validateStep,
  validateImage,
  foundigoService,
  type PublicItem,
  type ReportDraft,
} from "@/lib/foundigo";
import { PageHeading, SignInRequiredNotice } from "./shared";

const steps = ["The situation", "Add a photo", "Item details", "When & where", "Private details"];

export function ReportForm({
  initialType,
  authRequired = false,
}: {
  initialType: string | undefined;
  authRequired?: boolean;
}) {
  const [draft, setDraft] = useState<ReportDraft>({
    ...emptyDraft,
    type: initialType === "lost" || initialType === "found" ? initialType : "",
  });
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [reading, setReading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{ report: PublicItem; matchesCreated: number } | null>(
    null,
  );
  const [review, setReview] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialType === "lost" || initialType === "found") {
      setDraft((previous) => ({ ...previous, type: initialType }));
      setError("");
    }
  }, [initialType]);

  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function update(key: keyof ReportDraft, value: string) {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setError("");
  }

  function chooseFile(nextFile: File | undefined) {
    if (!nextFile) return;
    const problem = validateImage(nextFile);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setReading(true);
    setFile(nextFile);
  }

  function next() {
    const problem = validateStep(step, draft);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setStep((current) => Math.min(4, current + 1));
  }

  async function submit() {
    setSubmitting(true);
    setError("");
    try {
      const result = await foundigoService.submitReport(draft, file);
      setSubmitted(result);
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "Your report has not been saved.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function field(
    label: string,
    key: keyof ReportDraft,
    placeholder: string,
    type = "text",
    required = false,
  ) {
    return (
      <label className="form-label">
        <span className="field-label">
          {label}
          {required && <span className="required-dot"> *</span>}
        </span>
        <input
          type={type}
          value={draft[key]}
          placeholder={placeholder}
          onChange={(event) => update(key, event.target.value)}
          {...(type === "date" ? { max: getLocalTodayDate() } : {})}
        />
      </label>
    );
  }

  return (
    <div className="page-shell report-shell">
      <PageHeading
        eyebrow="A SMALL REPORT. A BIG DIFFERENCE."
        title="Let’s start a comeback."
        description="Five quick steps. One very useful little story. Take your time—we’ll keep the private bits private."
      />
      {authRequired ? (
        <SignInRequiredNotice context="uploading photos or submitting a report" />
      ) : null}
      <div className="form-layout">
        <aside className="form-sidebar">
          <span className="micro-label">YOUR COMEBACK CHECKLIST</span>
          <ol>
            {steps.map((label, index) => (
              <li
                key={label}
                className={step === index ? "current" : step > index ? "complete" : ""}
              >
                <span>
                  {step > index ? <Check size={17} /> : String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <small>STEP {index + 1}</small>
                  <strong>{label}</strong>
                </div>
              </li>
            ))}
          </ol>
          <div className="form-side-note">
            <span className="side-note-icon">
              <LockKeyhole size={23} />
            </span>
            <h3>Private by design.</h3>
            <p>
              Save identifying details for the last step. Public descriptions should never contain
              personal information.
            </p>
            <span className="side-note-tag">
              <ShieldCheck size={14} /> YOUR BUSINESS STAYS YOURS
            </span>
          </div>
        </aside>
        <form
          className="form-card"
          onSubmit={(event) => {
            event.preventDefault();
            if (step < 4) next();
            else {
              const problem = validateStep(4, draft);
              if (problem) {
                setError(problem);
                return;
              }
              setError("");
              setReview(true);
            }
          }}
        >
          <div className="form-progress-label">
            <span>
              STEP {step + 1} OF 5 <strong>— {steps[step]}</strong>
            </span>
            <span>{Math.round(((step + 1) / 5) * 100)}%</span>
          </div>
          <div className="form-progress" aria-label={`Step ${step + 1} of 5`}>
            <motion.span
              animate={{ width: `${(step + 1) * 20}%` }}
              transition={{ duration: 0.35 }}
            />
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              className="form-step"
              key={step}
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -14 }}
              transition={{ duration: 0.24 }}
            >
              {step === 0 && (
                <>
                  <span className="step-kicker">FIRST, THE PLOT</span>
                  <h2>What’s the situation?</h2>
                  <p>Pick your side of the story. You can make it right either way.</p>
                  <div className="type-cards">
                    {[
                      {
                        type: "lost" as const,
                        Icon: Search,
                        title: "I lost something",
                        text: "Let’s retrace the steps and get your favourite thing back.",
                        tag: "START THE SEARCH",
                      },
                      {
                        type: "found" as const,
                        Icon: ScanSearch,
                        title: "I found something",
                        text: "One small report could be someone’s favourite notification.",
                        tag: "UNLOCK GOOD KARMA",
                      },
                    ].map(({ type, Icon, title, text, tag }) => (
                      <motion.button
                        type="button"
                        key={type}
                        aria-pressed={draft.type === type}
                        className={`type-card ${type} ${draft.type === type ? "chosen" : ""}`}
                        onClick={() => update("type", type)}
                        whileTap={{ scale: 0.98 }}
                      >
                        <span className="type-card-icon">
                          <Icon size={31} />
                        </span>
                        <span className="selection-circle">
                          {draft.type === type && <Check size={14} />}
                        </span>
                        <span className="micro-label">{tag}</span>
                        <h3>{title}</h3>
                        <p>{text}</p>
                        <span className="type-card-arrow">
                          <ArrowRight size={21} />
                        </span>
                      </motion.button>
                    ))}
                  </div>
                </>
              )}
              {step === 1 && (
                <>
                  <span className="step-kicker">ADD A VISUAL CLUE</span>
                  <h2>A picture helps tell the story.</h2>
                  <p>Add a photo without personal identifiers. No photo? You can skip this step.</p>
                  <input
                    ref={inputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-label="Upload item image"
                    className="file-input"
                    onChange={(event) => {
                      chooseFile(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                  {preview ? (
                    <motion.div
                      className="upload-preview"
                      initial={{ opacity: 0, scale: 0.97 }}
                      animate={{ opacity: 1, scale: 1 }}
                    >
                      <img
                        src={preview}
                        alt="Your item preview"
                        onLoad={() => setReading(false)}
                        onError={() => {
                          setFile(null);
                          setReading(false);
                          setError(
                            "We couldn’t preview this image file. Please choose another JPG, PNG, or WebP.",
                          );
                        }}
                      />
                      <button
                        type="button"
                        className="remove-image"
                        aria-label="Remove image"
                        onClick={() => {
                          setFile(null);
                          setReading(false);
                          if (inputRef.current) inputRef.current.value = "";
                        }}
                      >
                        <X size={18} />
                      </button>
                      <span>
                        <ImagePlus size={15} /> {file?.name}
                      </span>
                    </motion.div>
                  ) : (
                    <motion.button
                      type="button"
                      className={`upload-zone ${dragging ? "dragging" : ""}`}
                      onClick={() => inputRef.current?.click()}
                      onDragOver={(event) => {
                        event.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(event) => {
                        event.preventDefault();
                        setDragging(false);
                        chooseFile(event.dataTransfer.files[0]);
                      }}
                      whileTap={{ scale: 0.99 }}
                    >
                      <span className="upload-icon">
                        <UploadCloud size={37} />
                      </span>
                      <strong>Drop your photo here</strong>
                      <p>or click to browse your files</p>
                      <small>JPG, PNG OR WEBP · UP TO 5 MB</small>
                    </motion.button>
                  )}
                  {file && (
                    <div className="image-ready" role="status">
                      <Check size={15} />
                      {reading
                        ? "Preparing local preview…"
                        : "Ready for private cloud upload on submit"}
                    </div>
                  )}
                  <div className="soft-notice">
                    <Eye size={18} />
                    Check your photo for addresses, student IDs, private screens, or documents.
                  </div>
                </>
              )}
              {step === 2 && (
                <>
                  <span className="step-kicker">THE PUBLIC DETAILS</span>
                  <h2>It’s all in the little details.</h2>
                  <p>Tell us what someone should look for. These details may be public.</p>
                  {field("Item name", "name", "e.g. Blue over-ear headphones", "text", true)}
                  <fieldset className="category-fieldset">
                    <legend>
                      Category<span className="required-dot"> *</span>
                    </legend>
                    <div className="category-options">
                      {categories.map((category, index) => {
                        const Icon = categoryIcons[index] ?? Search;
                        return (
                          <button
                            type="button"
                            key={category}
                            className={draft.category === category ? "selected" : ""}
                            aria-pressed={draft.category === category}
                            onClick={() => update("category", category)}
                          >
                            <Icon size={17} /> {category}
                            {draft.category === category && <Check size={14} />}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                  <label className="form-label">
                    <span className="field-label">
                      Description<span className="required-dot"> *</span>
                    </span>
                    <textarea
                      value={draft.description}
                      onChange={(event) => update("description", event.target.value)}
                      placeholder="What does it look like? Keep private identifiers out of this description."
                      rows={3}
                    />
                  </label>
                  <div className="form-two-col">
                    {field("Colour", "colour", "e.g. Cobalt blue")}
                    {field("Public characteristics", "characteristics", "e.g. A star sticker")}
                  </div>
                  <small>
                    Don’t include serial numbers, passwords, ID numbers, or personal contact
                    details.
                  </small>
                </>
              )}
              {step === 3 && (
                <>
                  <span className="step-kicker">RETRACE THE STEPS</span>
                  <h2>When? Where? We’re on it.</h2>
                  <p>Share the best details you remember. Approximate is completely okay.</p>
                  <div className="form-two-col">
                    {field("Date", "date", "", "date", true)}
                    {field("Approximate time", "time", "", "time")}
                  </div>
                  <label className="form-label">
                    <span className="field-label">
                      Campus location<span className="required-dot"> *</span>
                    </span>
                    <select
                      value={draft.location}
                      onChange={(event) => update("location", event.target.value)}
                    >
                      <option value="">Choose a campus location</option>
                      {locations.map((location) => (
                        <option key={location}>{location}</option>
                      ))}
                    </select>
                  </label>
                  <div className="soft-notice">
                    <ScanSearch size={20} />A useful location can make all the difference. Choose
                    the closest place you remember.
                  </div>
                </>
              )}
              {step === 4 && (
                <>
                  <span className="step-kicker">FOR THE OWNER’S EYES ONLY</span>
                  <h2>Some details are just for you.</h2>
                  <p>
                    Private identifying details help with ownership verification. They should never
                    appear in public cards or match summaries.
                  </p>
                  <div className="soft-notice">
                    <LockKeyhole size={21} />
                    Private details are stored separately on the server and are never shown in
                    public feeds or match cards.
                  </div>
                  <label className="form-label">
                    <span className="field-label">
                      Private identifying details{" "}
                      {draft.type === "found" ? (
                        <span className="required-dot">*</span>
                      ) : (
                        <span className="optional">(optional)</span>
                      )}
                    </span>
                    <textarea
                      value={draft.privateDetails}
                      onChange={(event) => update("privateDetails", event.target.value)}
                      placeholder="Unique details only the owner would know. Do not include passwords or payment card numbers."
                      rows={4}
                    />
                  </label>
                  {submitted ? (
                    <motion.div
                      className="draft-review"
                      role="status"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      <div className="draft-review-heading">
                        <span className="micro-label">REPORT SAVED</span>
                        <span className="badge found">Submitted</span>
                      </div>
                      <h3>Your report is live.</h3>
                      <p>
                        {submitted.matchesCreated > 0
                          ? `We found ${submitted.matchesCreated} potential candidate match(es) for you to review.`
                          : "We will automatically check for candidate matches as new campus reports arrive."}
                      </p>
                      <div className="hero-buttons">
                        <Link
                          to="/reports/$id"
                          params={{ id: submitted.report.id }}
                          className="button primary"
                        >
                          View report
                          <ArrowRight size={16} />
                        </Link>
                        <Link to="/matches" className="button outlined">
                          Check matches
                          <ArrowRight size={16} />
                        </Link>
                      </div>
                    </motion.div>
                  ) : (
                    review && (
                      <motion.div
                        className="draft-review"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                      >
                        <div className="draft-review-heading">
                          <span className="micro-label">FINAL LOOK</span>
                          <span className="badge pending">Ready to submit</span>
                        </div>
                        <h3>Your draft review</h3>
                        <dl>
                          <dt>Report</dt>
                          <dd>{draft.type === "lost" ? "Lost item" : "Found item"}</dd>
                          <dt>Item</dt>
                          <dd>{draft.name}</dd>
                          <dt>Category</dt>
                          <dd>{draft.category}</dd>
                          <dt>When & where</dt>
                          <dd>
                            {draft.date} · {draft.location}
                          </dd>
                          <dt>Private details</dt>
                          <dd>
                            {draft.privateDetails
                              ? "Included privately · hidden from review"
                              : "Not added"}
                          </dd>
                        </dl>
                        <button
                          type="button"
                          className="button primary"
                          disabled={submitting}
                          onClick={submit}
                        >
                          {submitting ? "Submitting report…" : "Submit report"}
                        </button>
                      </motion.div>
                    )
                  )}
                </>
              )}
              <AnimatePresence>
                {error && (
                  <motion.div
                    role="alert"
                    className="form-error"
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                  >
                    <AlertCircle size={18} />
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </AnimatePresence>
          <div className="form-controls">
            <button
              type="button"
              className="button outlined"
              disabled={step === 0}
              onClick={() => {
                setStep((current) => current - 1);
                setError("");
                setReview(false);
              }}
            >
              <ArrowLeft size={17} />
              Back
            </button>
            <button type="submit" className="button primary">
              {step === 4 ? "Review draft" : "Continue"}
              <ArrowRight size={17} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
