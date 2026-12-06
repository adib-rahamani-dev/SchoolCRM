import type { ChatMessageColor } from "@/types/crm";

export const CHAT_COLOR_OPTIONS: {
  key: ChatMessageColor;
  label: string;
  dotClass: string;
  bubbleClass: string;
  senderClass: string;
}[] = [
  {
    key: "default",
    label: "عادی",
    dotClass: "bg-slate-400",
    bubbleClass: "bg-[#F8F9FB] border-[#E8EAEF]",
    senderClass: "text-[#111827]",
  },
  {
    key: "emerald",
    label: "سبز",
    dotClass: "bg-emerald-500",
    bubbleClass: "bg-emerald-500/10 border-emerald-500/30",
    senderClass: "text-emerald-700 dark:text-emerald-300",
  },
  {
    key: "blue",
    label: "آبی",
    dotClass: "bg-blue-500",
    bubbleClass: "bg-blue-500/10 border-blue-500/30",
    senderClass: "text-blue-700 dark:text-blue-300",
  },
  {
    key: "amber",
    label: "طلایی",
    dotClass: "bg-amber-500",
    bubbleClass: "bg-amber-500/10 border-amber-500/30",
    senderClass: "text-amber-700 dark:text-amber-300",
  },
  {
    key: "purple",
    label: "بنفش",
    dotClass: "bg-purple-500",
    bubbleClass: "bg-purple-500/10 border-purple-500/30",
    senderClass: "text-purple-700 dark:text-purple-300",
  },
  {
    key: "rose",
    label: "مهم",
    dotClass: "bg-rose-500",
    bubbleClass: "bg-rose-500/10 border-rose-500/30",
    senderClass: "text-rose-700 dark:text-rose-300",
  },
];

export function getChatColorStyle(color?: ChatMessageColor) {
  return (
    CHAT_COLOR_OPTIONS.find((c) => c.key === color) || CHAT_COLOR_OPTIONS[0]
  );
}
