import {
  Backpack,
  BookOpen,
  FileText,
  Glasses,
  Headphones,
  KeyRound,
  Smartphone,
  WalletCards,
} from "lucide-react";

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
