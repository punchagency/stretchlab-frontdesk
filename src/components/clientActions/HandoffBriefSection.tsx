import React, { useEffect, useState } from "react";
import {
  Activity,
  Briefcase,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  History,
  ShieldAlert,
} from "lucide-react";
import type { HandoffBrief, HandoffBriefStatus } from "../../service/clientActions";

interface HandoffBriefSectionProps {
  brief?: HandoffBrief | null;
  status?: HandoffBriefStatus | null;
  isFirstVisit?: boolean | null;
  compact?: boolean;
}

const formatShortDate = (stamp?: string | null): string => {
  if (!stamp) return "";
  try {
    const d = new Date(stamp);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  } catch {
    return "";
  }
};

export const HandoffBriefSection: React.FC<HandoffBriefSectionProps> = ({
  brief,
  status,
  isFirstVisit = false,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState<boolean>(Boolean(isFirstVisit));

  useEffect(() => {
    setExpanded(Boolean(isFirstVisit));
  }, [isFirstVisit, brief?.submission_id]);

  if (!status || status === "off" || status === "no_intake" || status === "unavailable") {
    return null;
  }

  if (status === "pending") {
    return (
      <div className="mt-2.5 pt-2 border-t border-neutral-tertiary/60 flex items-center gap-1.5 text-[11px] font-semibold text-grey-5">
        <Clock className="w-3.5 h-3.5 text-primary-base shrink-0" />
        <span>Handoff brief preparing from intake form...</span>
      </div>
    );
  }

  if (status !== "ready" || !brief || brief.empty) {
    return null;
  }

  const fields = [
    brief.physical_needs
      ? {
          key: "physical_needs",
          label: "Physical Needs",
          value: brief.physical_needs,
          icon: Activity,
          boxClass: "bg-white border-neutral-tertiary/80",
          labelClass: "text-primary-base",
          valueClass: "text-dark-1",
        }
      : null,
    brief.reason
      ? {
          key: "reason",
          label: "Reason",
          value: brief.reason,
          icon: Briefcase,
          boxClass: "bg-white border-neutral-tertiary/80",
          labelClass: "text-indigo-700",
          valueClass: "text-dark-1",
        }
      : null,
    brief.restrictions
      ? {
          key: "restrictions",
          label: "Restrictions",
          value: brief.restrictions,
          icon: ShieldAlert,
          boxClass: "bg-rose-50/80 border-rose-200",
          labelClass: "text-rose-700",
          valueClass: "text-rose-950 font-bold",
        }
      : null,
    brief.tried_before
      ? {
          key: "tried_before",
          label: "Tried Before",
          value: brief.tried_before,
          icon: History,
          boxClass: "bg-white border-neutral-tertiary/80",
          labelClass: "text-amber-700",
          valueClass: "text-dark-1",
        }
      : null,
  ].filter(Boolean) as Array<{
    key: string;
    label: string;
    value: string;
    icon: React.ComponentType<{ className?: string }>;
    boxClass: string;
    labelClass: string;
    valueClass: string;
  }>;

  if (fields.length === 0) return null;

  const submittedLabel = formatShortDate(brief.submitted_at);
  const hasRestrictions = Boolean(brief.restrictions);

  return (
    <div className="mt-2.5 pt-2.5 border-t border-neutral-tertiary/60">
      <div className="rounded-xl border border-primary-base/20 bg-primary-base/[0.04] overflow-hidden">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((prev) => !prev);
          }}
          className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-primary-base/[0.07] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <ClipboardList className="w-3.5 h-3.5 text-primary-base shrink-0" />
            <span className="text-[11px] font-black uppercase tracking-wider text-primary-base">
              Flexologist Handoff Brief
            </span>
            {hasRestrictions && !expanded && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-extrabold">
                <ShieldAlert className="w-2.5 h-2.5" />
                Restrictions
              </span>
            )}
            {submittedLabel && (
              <span className="text-[10px] font-semibold text-grey-5">
                · Intake {submittedLabel}
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-grey-5 shrink-0">
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <>
                <span>{fields.length} {fields.length === 1 ? "note" : "notes"}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </>
            )}
          </span>
        </button>

        {expanded && (
          <div
            className={`px-3 pb-3 pt-1 grid gap-2 ${
              compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
            }`}
          >
            {fields.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.key}
                  className={`rounded-lg border px-2.5 py-2 space-y-0.5 ${item.boxClass}`}
                >
                  <div
                    className={`flex items-center gap-1 text-[10px] font-black uppercase tracking-wider ${item.labelClass}`}
                  >
                    <Icon className="w-3 h-3 shrink-0" />
                    <span>{item.label}</span>
                  </div>
                  <p className={`text-xs leading-snug font-medium ${item.valueClass}`}>
                    {item.value}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
