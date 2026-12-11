import { useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { MapPin, LogOut, X, ExternalLink, MessageSquare, Target, FileText, HeartPulse, Users } from "lucide-react";
import logo from "../../assets/images/stretchnote.png";
import { deleteUserCookie, getUserInfo, hasRole, canAccessAbleCare } from "../../utils/user";
import { logout } from "../../service/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getDeskStaff, DeskStaffMember } from "../../service/clientActions";
import { useDeskMissingRegularsOpenCount } from "../../hooks/useMissingRegulars";
import { useFeatures } from "../../hooks/useFeatures";

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

const adminURL = import.meta.env.VITE_ADMIN_URL || "https://admin.stretchnote.com";
const noteAppURL = import.meta.env.VITE_REDIRECT_URL || "https://stretchnote.com";

const menuItems = [
  {
    title: "Client Actions",
    path: "/",
    icon: Target,
  },
  {
    title: "Schedule & Outreach",
    path: "/missing-regulars",
    icon: Users,
  },
  // {
  //   title: "Opportunities",
  //   path: "/opportunities",
  //   icon: Sparkles,
  // },
  {
    title: "Client Intakes",
    path: "/client-intakes",
    icon: FileText,
  },
  {
    title: "AbleCare",
    path: "/ablecare",
    icon: HeartPulse,
  },
  {
    title: "First Visits",
    path: "/first-visits",
    icon: MapPin,
  },
  // {
  //   title: "Goals",
  //   path: "/goals",
  //   icon: Target,
  // },
  // {
  //   title: "Reviews",
  //   path: "/reviews",
  //   icon: MessageSquare,
  // },

  {
    title: "Review Inbox",
    path: "/review-inbox",
    icon: MessageSquare,
  },
  {
    title: "Rewards",
    path: "/rewards",
    icon: MapPin,
  },
];

export const Sidebar = ({ isOpen, onClose }: SidebarProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const userInfo = getUserInfo();
  const queryClient = useQueryClient();
  const canAccessAdmin = hasRole(userInfo, [1, 2, 4]);
  const canAccessNoteApp = hasRole(userInfo, [3]);
  const showAbleCare = canAccessAbleCare(userInfo);
  const { has: hasFeature } = useFeatures();
  const hasWeekGrid = hasFeature("flexologist_week_grid");
  const hasMissingRegulars = hasFeature("missing_regulars");
  const showScheduleOutreach = hasWeekGrid || hasMissingRegulars;
  const visibleMenuItems = menuItems.filter((item) => {
    if (item.path === "/ablecare" && !showAbleCare) return false;
    if (item.path === "/missing-regulars" && !showScheduleOutreach) return false;
    return true;
  });

  // Fetch Front Desk Staff to resolve logged-in frontdesk name
  const { data: deskStaffResponse } = useQuery({
    queryKey: ["frontdesk-staff"],
    queryFn: () => getDeskStaff(),
    staleTime: 5 * 60 * 1000,
  });

  // Lightweight live open count for Missing Regulars sidebar badge (only when missing_regulars is enabled)
  const { data: missingOpenRes } = useDeskMissingRegularsOpenCount(hasMissingRegulars);
  const missingRegularsOpenCount = hasMissingRegulars
    ? missingOpenRes?.counts?.open ?? 0
    : 0;

  const deskStaffList = deskStaffResponse?.data?.staff || [];
  const defaultStaffId = deskStaffResponse?.data?.default_staff_id;

  const currentStaff = useMemo<DeskStaffMember | null>(() => {
    const loggedInEmail = userInfo?.email?.toLowerCase().trim() || "";
    const loggedInUsername = userInfo?.username?.toLowerCase().trim() || "";

    if (defaultStaffId !== null && defaultStaffId !== undefined) {
      const found = deskStaffList.find((s) => s.id === defaultStaffId);
      if (found) return found;
    }

    if (loggedInEmail || loggedInUsername) {
      const found = deskStaffList.find((s) => {
        const staffEmail = s.email?.toLowerCase().trim();
        const staffName = s.name?.toLowerCase().trim();
        return (
          (loggedInEmail && (staffEmail === loggedInEmail || staffName === loggedInEmail)) ||
          (loggedInUsername && (staffEmail === loggedInUsername || staffName === loggedInUsername))
        );
      });
      if (found) return found;
    }

    return null;
  }, [deskStaffList, defaultStaffId, userInfo]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // Proceed even if network request fails
    } finally {
      deleteUserCookie();
      queryClient.clear();
      navigate("/login");
    }
  };

  const isActive = (path: string) => {
    if (path === "/") {
      return location.pathname === "/" || location.pathname === "/client-actions";
    }
    return location.pathname === path;
  };

  const fallbackDisplayName =
    userInfo?.name ||
    userInfo?.username ||
    userInfo?.clubready_accounts?.[0]?.name ||
    "Front Desk";

  const displayName =
    currentStaff?.name ||
    currentStaff?.email ||
    fallbackDisplayName;

  const userEmail = currentStaff?.email || userInfo?.email || "frontdesk@stretchnote.com";

  const sidebarContent = (
    <aside className="w-72 h-full bg-white border-r border-neutral-tertiary flex flex-col overflow-hidden shadow-2xl md:shadow-none">
      {/* Brand Header */}
      <div className="p-6 flex items-center justify-between border-b border-neutral-tertiary/40">
        <div className="flex items-center gap-2">
          <img src={logo} alt="StretchNote" className="w-32" />
          <span className="text-[10px] font-black uppercase tracking-wider bg-primary-base/10 text-primary-base px-2 py-0.5 rounded-full border border-primary-base/20">
            Desk
          </span>
        </div>
        <button
          onClick={onClose}
          className="md:hidden p-2 text-grey-5 hover:text-dark-1 hover:bg-neutral-quaternary rounded-xl transition-all"
          aria-label="Close menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-4 py-4 space-y-1.5 overflow-y-auto custom-scrollbar">
        {visibleMenuItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.path);

          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={onClose}
              className={`flex items-center justify-between px-4 py-3 rounded-2xl transition-all duration-200 group ${active
                ? "bg-primary-base text-white font-bold shadow-md shadow-primary-base/20"
                : "text-grey-5 hover:bg-neutral-quaternary hover:text-dark-1"
                }`}
            >
              <div className="flex items-center gap-3">
                <Icon
                  className={`w-5 h-5 transition-transform duration-200 group-hover:scale-110 ${active ? "text-white" : "text-grey-2 group-hover:text-primary-base"
                    }`}
                />
                <span className="text-sm tracking-tight">{item.title}</span>
              </div>
              {item.path === "/missing-regulars" && missingRegularsOpenCount > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-primary-base text-white"
                  }`}
                >
                  {missingRegularsOpenCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Portal Switcher on Sidebar */}
      {(canAccessAdmin || canAccessNoteApp) && (
        <div className="px-4 py-3 border-t border-neutral-tertiary/60 space-y-2">
          <p className="text-[10px] font-black uppercase tracking-wider text-grey-5 px-1">
            Switch Views
          </p>

          <div className="flex flex-col gap-1">
            {/* Current App: Front Desk */}
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-primary-base/10 text-primary-base font-bold text-xs border border-primary-base/20">
              <span>Front Desk</span>
              <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary-base text-white">
                Active
              </span>
            </div>

            {/* Switch to Admin / Manager */}
            {canAccessAdmin && (
              <button
                onClick={() => window.open(adminURL, "_self")}
                className="flex items-center justify-between px-3 py-2 rounded-xl text-dark-1 hover:bg-neutral-quaternary font-semibold text-xs transition-colors cursor-pointer w-full text-left"
              >
                <span>{hasRole(userInfo, [1, 2]) ? "Admin" : "Manager"}</span>
                <ExternalLink className="w-3.5 h-3.5 text-grey-2" />
              </button>
            )}

            {/* Switch to Note App */}
            {canAccessNoteApp && (
              <button
                onClick={() => window.open(noteAppURL, "_self")}
                className="flex items-center justify-between px-3 py-2 rounded-xl text-dark-1 hover:bg-neutral-quaternary font-semibold text-xs transition-colors cursor-pointer w-full text-left"
              >
                <span>Note Taking</span>
                <ExternalLink className="w-3.5 h-3.5 text-grey-2" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Footer Profile & Logout */}
      <div className="p-4 border-t border-neutral-tertiary space-y-3">
        <div className="flex items-center gap-3 p-3 bg-neutral-quaternary/40 rounded-2xl border border-neutral-tertiary/60">
          <div className="w-10 h-10 rounded-xl bg-primary-base text-white flex items-center justify-center font-black text-sm uppercase shadow-sm">
            {displayName.charAt(0)}
          </div>
          <div className="flex-1 overflow-hidden">
            <p className="text-xs font-bold text-dark-1 truncate capitalize">{displayName}</p>
            <p className="text-[10px] text-grey-5 truncate font-mono">{userEmail}</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-red-600 hover:bg-red-50 border border-red-100 transition-all font-bold text-xs cursor-pointer group"
        >
          <LogOut className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          Logout Account
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <div className="hidden md:flex h-screen sticky top-0 shrink-0 z-30">
        {sidebarContent}
      </div>

      {/* Mobile Sidebar Overlay */}
      {isOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            onClick={onClose}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
          />
          <div className="relative z-10">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
