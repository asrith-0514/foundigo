import { queryOptions } from "@tanstack/react-query";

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
// Presentation models only; these are NOT an assumed external API contract.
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
}
export type FeedState = {
  status: "unavailable";
  items: PublicItem[];
  matches: PublicMatch[];
  message: string;
};
const integrationMessage =
  "Your campus feed is not connected yet. Real reports will appear here once the existing FOUNDIGO service is linked.";
export function getApiBaseUrl(): string {
  return (import.meta.env["VITE_FOUNDIGO_API_BASE_URL"] ?? "").replace(/\/$/, "");
}
export const foundigoService = {
  async getFeed(): Promise<FeedState> {
    // Fail closed until the actual request/response and privacy contract is supplied.
    // Never guess schemas, call invented endpoints, or silently substitute sample records.
    return { status: "unavailable", items: [], matches: [], message: integrationMessage };
  },
  async submitReport(): Promise<never> {
    throw new Error("Report submission is awaiting integration. Your report has not been saved.");
  },
};
export const feedOptions = queryOptions({
  queryKey: ["foundigo", "feed"],
  queryFn: foundigoService.getFeed,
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
export function validateStep(step: number, draft: ReportDraft): string | null {
  if (step === 0 && !draft.type) return "Choose whether you lost or found an item.";
  if (step === 2 && (!draft.name.trim() || !draft.category || !draft.description.trim()))
    return "Add an item name, category, and description to continue.";
  if (step === 3 && (!draft.date || !draft.location))
    return "Add the date and campus location to continue.";
  if (step === 3 && draft.date > new Date().toISOString().slice(0, 10))
    return "The item date cannot be in the future.";
  return null;
}
export function validateImage(file: { type: string; size: number }): string | null {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    return "Please choose a JPG, PNG, or WebP image.";
  if (file.size > 5 * 1024 * 1024) return "Your image must be smaller than 5 MB.";
  return null;
}
