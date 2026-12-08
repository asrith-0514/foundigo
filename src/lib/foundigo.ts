import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { signInWithGoogleForIdToken, signOutFirebaseClient } from "./firebase-client";

export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} · FOUNDIGO` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} · FOUNDIGO` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}

export const categories = [
  "Electronics",
  "Bags",
  "Accessories",
  "Books",
  "Documents",
  "Personal items",
];

export const locations = [
  "Library",
  "Student center",
  "Cafeteria",
  "Sports complex",
  "Lecture halls",
  "Other",
];

export type ReportType = "lost" | "found";

export interface PublicItem {
  id: string;
  name: string;
  category: string;
  type: ReportType;
  date: string;
  location: string;
  imageUrl?: string;
  status: string;
}

export interface PublicMatch {
  id: string;
  lost: PublicItem;
  found: PublicItem;
  evidence: string[];
  status?: string;
  attemptsLeft?: number;
  viewerRole?: "claimant" | "finder";
  claimantConfirmed?: boolean;
  finderConfirmed?: boolean;
}

export interface AuthUser {
  email: string | null;
  displayName: string | null;
}

export interface AuthSessionState {
  status: "ready" | "unavailable";
  authenticated: boolean;
  user: AuthUser | null;
  message: string;
}

export type FeedState = {
  status: "ready" | "unavailable";
  items: PublicItem[];
  matches: PublicMatch[];
  matchesAuthRequired?: boolean;
  message: string;
};

export interface MyReportsState {
  status: "ready" | "unauthenticated" | "unavailable";
  items: PublicItem[];
  message: string;
}

export interface ReportDetailState {
  status: "ready" | "unavailable" | "not_found";
  item: PublicItem | null;
  isOwner: boolean;
  relatedMatchId: string | null;
  message: string;
}

export interface VerificationState {
  status: "ready" | "unauthenticated" | "unavailable" | "not_found";
  matchStatus: string;
  attemptsLeft: number;
  viewerRole: "claimant" | "finder";
  claimantConfirmed: boolean;
  finderConfirmed: boolean;
  prompt: string;
  message: string;
}

const integrationMessage =
  "Your campus feed is not connected yet. Real reports will appear here once the FOUNDIGO backend is configured.";

export function getApiBaseUrl(): string {
  return (import.meta.env["VITE_FOUNDIGO_API_BASE_URL"] ?? "").replace(/\/$/, "");
}

function resolveApiUrl(path: string): string | null {
  const base = getApiBaseUrl();
  if (base) return `${base}${path}`;
  if (typeof window === "undefined") return null;
  const origin = window.location?.origin;
  return origin && origin !== "null" ? `${origin}${path}` : path;
}

async function safeFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new Error("Could not reach the FOUNDIGO service. Your report has not been saved.");
  }
}

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: { message?: string; fields?: Record<string, string> };
    };
    const msg = body.error?.message;
    const firstField = body.error?.fields ? Object.values(body.error.fields)[0] : undefined;
    if (firstField && msg) return `${msg} (${firstField})`;
    if (msg) return msg;
  } catch {
    /* ignore parse errors */
  }
  return fallback;
}

export const foundigoService = {
  async getAuthSession(): Promise<AuthSessionState> {
    const url = resolveApiUrl("/api/auth/session");
    if (!url) {
      return {
        status: "unavailable",
        authenticated: false,
        user: null,
        message: integrationMessage,
      };
    }
    try {
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) {
        return {
          status: "unavailable",
          authenticated: false,
          user: null,
          message: await parseErrorMessage(res, integrationMessage),
        };
      }
      const data = (await res.json()) as {
        authenticated?: boolean;
        user?: AuthUser | null;
      };
      return {
        status: "ready",
        authenticated: Boolean(data.authenticated),
        user: data.user ?? null,
        message: "",
      };
    } catch {
      return {
        status: "unavailable",
        authenticated: false,
        user: null,
        message: integrationMessage,
      };
    }
  },

  async signInWithGoogle(): Promise<AuthSessionState> {
    const sessionUrl = resolveApiUrl("/api/auth/session");
    if (!sessionUrl) {
      throw new Error("Authentication service is unavailable.");
    }

    const idToken = await signInWithGoogleForIdToken();
    const res = await safeFetch(sessionUrl, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });

    if (!res.ok) {
      await signOutFirebaseClient();
      throw new Error(await parseErrorMessage(res, "Google Sign-In verification failed."));
    }

    const data = (await res.json()) as { authenticated?: boolean; user?: AuthUser | null };
    return {
      status: "ready",
      authenticated: Boolean(data.authenticated),
      user: data.user ?? null,
      message: "",
    };
  },

  async signOut(): Promise<void> {
    await signOutFirebaseClient();
    const logoutUrl = resolveApiUrl("/api/auth/logout");
    if (!logoutUrl) return;
    await fetch(logoutUrl, {
      method: "POST",
      credentials: "include",
    }).catch(() => {});
  },

  async getFeed(): Promise<FeedState> {
    const reportsUrl = resolveApiUrl("/api/reports?scope=public");
    const matchesUrl = resolveApiUrl("/api/matches");
    if (!reportsUrl || !matchesUrl) {
      return { status: "unavailable", items: [], matches: [], message: integrationMessage };
    }

    try {
      const [reportsRes, matchesRes] = await Promise.all([
        fetch(reportsUrl, { credentials: "include" }),
        fetch(matchesUrl, { credentials: "include" }),
      ]);

      if (!reportsRes.ok) {
        const message = await parseErrorMessage(reportsRes, integrationMessage);
        return { status: "unavailable", items: [], matches: [], message };
      }

      const reportsJson = (await reportsRes.json()) as { reports?: PublicItem[] };
      const matchesAuthRequired = matchesRes.status === 401;
      const matchesJson = matchesRes.ok
        ? ((await matchesRes.json()) as { matches?: PublicMatch[] })
        : { matches: [] };

      return {
        status: "ready",
        items: reportsJson.reports ?? [],
        matches: matchesJson.matches ?? [],
        ...(matchesAuthRequired ? { matchesAuthRequired: true } : {}),
        message: "",
      };
    } catch {
      return { status: "unavailable", items: [], matches: [], message: integrationMessage };
    }
  },

  async getMyReports(): Promise<MyReportsState> {
    const url = resolveApiUrl("/api/reports?scope=mine");
    if (!url) {
      return { status: "unavailable", items: [], message: integrationMessage };
    }
    try {
      const res = await fetch(url, { credentials: "include" });
      if (res.status === 401) {
        return {
          status: "unauthenticated",
          items: [],
          message: "Sign in with Google to view your submitted reports.",
        };
      }
      if (!res.ok) {
        return {
          status: "unavailable",
          items: [],
          message: await parseErrorMessage(res, integrationMessage),
        };
      }
      const data = (await res.json()) as { reports?: PublicItem[] };
      return { status: "ready", items: data.reports ?? [], message: "" };
    } catch {
      return { status: "unavailable", items: [], message: integrationMessage };
    }
  },

  async getReportById(id: string): Promise<ReportDetailState> {
    const url = resolveApiUrl(`/api/reports/${encodeURIComponent(id)}`);
    if (!url) {
      return {
        status: "unavailable",
        item: null,
        isOwner: false,
        relatedMatchId: null,
        message: integrationMessage,
      };
    }
    try {
      const res = await fetch(url, { credentials: "include" });
      if (res.status === 404) {
        return {
          status: "not_found",
          item: null,
          isOwner: false,
          relatedMatchId: null,
          message: "Report not found.",
        };
      }
      if (!res.ok) {
        return {
          status: "unavailable",
          item: null,
          isOwner: false,
          relatedMatchId: null,
          message: await parseErrorMessage(res, integrationMessage),
        };
      }
      const data = (await res.json()) as {
        report?: PublicItem;
        isOwner?: boolean;
        relatedMatchId?: string | null;
      };
      return {
        status: "ready",
        item: data.report ?? null,
        isOwner: Boolean(data.isOwner),
        relatedMatchId: data.relatedMatchId ?? null,
        message: "",
      };
    } catch {
      return {
        status: "unavailable",
        item: null,
        isOwner: false,
        relatedMatchId: null,
        message: integrationMessage,
      };
    }
  },

  async submitReport(
    draft?: ReportDraft,
    file?: File | null,
  ): Promise<{ report: PublicItem; matchesCreated: number }> {
    if (!draft) {
      throw new Error("Report submission is awaiting integration. Your report has not been saved.");
    }

    const reportUrl = resolveApiUrl("/api/reports");
    if (!reportUrl) {
      throw new Error("Report submission is awaiting integration. Your report has not been saved.");
    }

    let imageObjectPath: string | undefined;
    let imageMime: string | undefined;
    let imageBytes: number | undefined;

    if (file) {
      const uploadMetaUrl = resolveApiUrl("/api/reports/upload-url");
      if (!uploadMetaUrl) {
        throw new Error("Image upload service is unavailable.");
      }

      const signRes = await safeFetch(uploadMetaUrl, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          contentType: file.type,
          sizeBytes: file.size,
        }),
      });

      if (!signRes.ok) {
        throw new Error(
          await parseErrorMessage(signRes, "Could not prepare private image upload."),
        );
      }

      const signed = (await signRes.json()) as {
        uploadUrl: string;
        objectPath: string;
        requiredHeaders?: Record<string, string>;
      };

      const putRes = await safeFetch(signed.uploadUrl, {
        method: "PUT",
        headers: {
          ...(signed.requiredHeaders ?? {}),
          "Content-Type": file.type,
        },
        body: file,
      });

      if (!putRes.ok) {
        throw new Error("Image upload to private cloud storage failed. Your report was not saved.");
      }

      imageObjectPath = signed.objectPath;
      imageMime = file.type;
      imageBytes = file.size;
    }

    const res = await safeFetch(reportUrl, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...draft,
        ...(imageObjectPath ? { imageObjectPath, imageMime, imageBytes } : {}),
      }),
    });

    if (!res.ok) {
      throw new Error(
        await parseErrorMessage(res, "Report submission failed. Your report has not been saved."),
      );
    }

    const result = (await res.json()) as {
      report: PublicItem;
      matchesCreated?: number;
    };
    return {
      report: result.report,
      matchesCreated: result.matchesCreated ?? 0,
    };
  },

  async getVerificationState(matchId: string): Promise<VerificationState> {
    const url = resolveApiUrl(`/api/matches/${encodeURIComponent(matchId)}/verification`);
    if (!url) {
      return {
        status: "unavailable",
        matchStatus: "potential",
        attemptsLeft: 0,
        viewerRole: "claimant",
        claimantConfirmed: false,
        finderConfirmed: false,
        prompt: "",
        message: integrationMessage,
      };
    }
    try {
      const res = await fetch(url, { credentials: "include" });
      if (res.status === 401) {
        return {
          status: "unauthenticated",
          matchStatus: "potential",
          attemptsLeft: 0,
          viewerRole: "claimant",
          claimantConfirmed: false,
          finderConfirmed: false,
          prompt: "",
          message: "Sign in with Google to verify ownership or confirm recovery.",
        };
      }
      if (res.status === 404) {
        return {
          status: "not_found",
          matchStatus: "unknown",
          attemptsLeft: 0,
          viewerRole: "claimant",
          claimantConfirmed: false,
          finderConfirmed: false,
          prompt: "",
          message: "Match not found for your account.",
        };
      }
      if (!res.ok) {
        return {
          status: "unavailable",
          matchStatus: "potential",
          attemptsLeft: 0,
          viewerRole: "claimant",
          claimantConfirmed: false,
          finderConfirmed: false,
          prompt: "",
          message: await parseErrorMessage(res, integrationMessage),
        };
      }
      const data = (await res.json()) as {
        status: string;
        attemptsLeft: number;
        viewerRole: "claimant" | "finder";
        claimantConfirmed?: boolean;
        finderConfirmed?: boolean;
        prompt: string;
      };
      return {
        status: "ready",
        matchStatus: data.status,
        attemptsLeft: data.attemptsLeft,
        viewerRole: data.viewerRole,
        claimantConfirmed: Boolean(data.claimantConfirmed),
        finderConfirmed: Boolean(data.finderConfirmed),
        prompt: data.prompt,
        message: "",
      };
    } catch {
      return {
        status: "unavailable",
        matchStatus: "potential",
        attemptsLeft: 0,
        viewerRole: "claimant",
        claimantConfirmed: false,
        finderConfirmed: false,
        prompt: "",
        message: integrationMessage,
      };
    }
  },

  async submitVerificationAnswer(
    matchId: string,
    answer: string,
  ): Promise<{ matched: boolean; status: string; attemptsLeft: number; message: string }> {
    const url = resolveApiUrl(`/api/matches/${encodeURIComponent(matchId)}/verification`);
    if (!url) {
      throw new Error("Verification service is unavailable.");
    }
    const res = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, "Verification check failed."));
    }
    return (await res.json()) as {
      matched: boolean;
      status: string;
      attemptsLeft: number;
      message: string;
    };
  },

  async confirmRecovery(
    matchId: string,
    note?: string,
  ): Promise<{
    status: string;
    claimantConfirmed: boolean;
    finderConfirmed: boolean;
    message: string;
  }> {
    const url = resolveApiUrl(`/api/matches/${encodeURIComponent(matchId)}/recovery`);
    if (!url) {
      throw new Error("Recovery service is unavailable.");
    }
    const res = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(note ? { note } : {}),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, "Recovery confirmation failed."));
    }
    return (await res.json()) as {
      status: string;
      claimantConfirmed: boolean;
      finderConfirmed: boolean;
      message: string;
    };
  },
};

export const authSessionOptions = queryOptions({
  queryKey: ["foundigo", "auth-session"],
  queryFn: () => foundigoService.getAuthSession(),
  refetchOnMount: (query) => query.state.data?.status === "unavailable",
});

export async function clearFoundigoQueriesOnAuthChange(queryClient: QueryClient): Promise<void> {
  queryClient.removeQueries({ queryKey: ["foundigo"] });
  await queryClient.invalidateQueries({ queryKey: ["foundigo"] });
}

export const feedOptions = queryOptions({
  queryKey: ["foundigo", "feed"],
  queryFn: foundigoService.getFeed,
  refetchOnMount: (query) => query.state.data?.status === "unavailable",
});

export const myReportsOptions = queryOptions({
  queryKey: ["foundigo", "my-reports"],
  queryFn: foundigoService.getMyReports,
  refetchOnMount: (query) => query.state.data?.status === "unavailable",
});

export const reportDetailOptions = (id: string) =>
  queryOptions({
    queryKey: ["foundigo", "report", id],
    queryFn: () => foundigoService.getReportById(id),
    refetchOnMount: (query) => query.state.data?.status === "unavailable",
  });

export const verificationOptions = (id: string) =>
  queryOptions({
    queryKey: ["foundigo", "verification", id],
    queryFn: () => foundigoService.getVerificationState(id),
    refetchOnMount: (query) => query.state.data?.status === "unavailable",
  });

export interface ReportDraft {
  type: ReportType | "";
  name: string;
  category: string;
  description: string;
  colour: string;
  characteristics: string;
  date: string;
  time: string;
  location: string;
  privateDetails: string;
}

export const emptyDraft: ReportDraft = {
  type: "",
  name: "",
  category: "",
  description: "",
  colour: "",
  characteristics: "",
  date: "",
  time: "",
  location: "",
  privateDetails: "",
};

export function getLocalTodayDate(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function validateStep(step: number, draft: ReportDraft): string | null {
  if (step === 0 && !draft.type) return "Choose whether you lost or found an item.";
  if (step === 2 && (!draft.name.trim() || !draft.category || !draft.description.trim()))
    return "Add an item name, category, and description to continue.";
  if (step === 3 && (!draft.date || !draft.location))
    return "Add the date and campus location to continue.";
  if (step === 3 && draft.date > getLocalTodayDate())
    return "The item date cannot be in the future.";
  if (step === 4 && draft.type === "found" && draft.privateDetails.trim().length < 5)
    return "Found reports require private identifying details (at least 5 characters) to verify the real owner.";
  return null;
}

export function validateImage(file: { type: string; size: number }): string | null {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    return "Please choose a JPG, PNG, or WebP image.";
  if (file.size > 5 * 1024 * 1024) return "Your image must be smaller than 5 MB.";
  return null;
}
