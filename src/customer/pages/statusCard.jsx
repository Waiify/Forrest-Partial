import { ChevronRight } from "lucide-react";

export default function StatCard({ label, value, note, icon: Icon, tint, onClick, disabled = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={disabled ? "You don't have permission to open this page." : undefined}
      className={`flex w-full items-center gap-4 rounded-2xl bg-white p-5 text-left shadow-sm transition focus-visible:ring-2 focus-visible:ring-[#0B4A2E] ${
        disabled ? "cursor-not-allowed opacity-50" : "hover:shadow-md"
      }`}
    >
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${tint}`}>
        <Icon className="h-6 w-6 text-[#0B4A2E]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-[#0B4A2E]">{label}</span>
        <span className="block text-2xl font-bold text-[#0B3B2A]">{value}</span>
        <span className="block truncate text-xs text-[#6F8E7F]">{note}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[#6F8E7F]" />
    </button>
  );
}
