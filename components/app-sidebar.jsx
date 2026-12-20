"use client";

import {
  HouseIcon,
  ReadCvLogoIcon,
  PenIcon,
  StackIcon,
  BinocularsIcon,
  MagnifyingGlassIcon,
  KanbanIcon,
  LightningIcon,
  DotsNineIcon,
  SlidersHorizontalIcon,
  RobotIcon,
  SignOutIcon,
  UserIcon,
  CaretUpDownIcon,
  CrownIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import BrandLogo from "@/components/BrandLogo";
import LanguagePicker from "@/components/LanguagePicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const menuGroups = [
  {
    labelKey: "overview",
    items: [{ title: "home", url: "/dashboard", icon: HouseIcon }],
  },
  {
    labelKey: "cv",
    items: [
      { title: "resume", url: "/dashboard/resume", icon: ReadCvLogoIcon },
      { title: "tailor", url: "/dashboard/tailor", icon: PenIcon },
      { title: "tailored", url: "/dashboard/tailored", icon: StackIcon },
      { title: "agent", url: "/dashboard/agent", icon: RobotIcon },
    ],
  },
  {
    labelKey: "jobs",
    items: [
      { title: "findJobs", url: "/dashboard/jobs", icon: MagnifyingGlassIcon },
      { title: "autopilot", url: "/dashboard/autopilot", icon: LightningIcon },
      { title: "applications", url: "/dashboard/applications", icon: KanbanIcon },
      { title: "companyResearch", url: "/dashboard/company-research", icon: BinocularsIcon },
    ],
  },
  {
    labelKey: "more",
    items: [
      { title: "tools", url: "/dashboard/tools", icon: DotsNineIcon },
      { title: "preferences", url: "/dashboard/preferences", icon: SlidersHorizontalIcon },
    ],
  },
];

const SHELL_TITLE_KEYS = {
  "/dashboard": "home",
  "/dashboard/resume": "resume",
  "/dashboard/tailor": "tailor",
  "/dashboard/tailored": "tailored",
  "/dashboard/profile": "profile",
  "/dashboard/upgrade": "upgrade",
  "/dashboard/company-research": "companyResearch",
  "/dashboard/applications": "applications",
  "/dashboard/story-bank": "storyBank",
  "/dashboard/compare": "compare",
  "/dashboard/saved": "saved",
  "/dashboard/jobs": "jobs",
  "/dashboard/autopilot": "autopilot",
  "/dashboard/preferences": "preferences",
  "/dashboard/agent": "agent",
  "/dashboard/tools": "tools",
};

const matches = (pathname, url) =>
  pathname === url || (url !== "/dashboard" && pathname.startsWith(`${url}/`));

/** Top-bar title for flat routes; detail pages use the breadcrumb store in the shell. */
export function getDashboardTitleKey(pathname = "") {
  const exact = SHELL_TITLE_KEYS[pathname];
  if (exact) return exact;
  const prefix = Object.keys(SHELL_TITLE_KEYS)
    .filter((p) => p !== "/dashboard")
    .sort((a, b) => b.length - a.length)
    .find((p) => pathname.startsWith(`${p}/`));
  return prefix ? SHELL_TITLE_KEYS[prefix] : null;
}

export function AppSidebar({ ...props }) {
  const t = useTranslations("dashboard.sidebar");
  const pathname = usePathname() || "";
  const { data: session } = useSession();
  const user = session?.user;
  const { isMobile, setOpenMobile, state } = useSidebar();
  const iconRail = state === "collapsed";
  const [loggingOut, setLoggingOut] = useState(false);

  const isActive = (url) => matches(pathname, url);

  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await signOut({ redirectTo: "/" });
    } catch {
      toast.error(t("logoutFailed"));
    } finally {
      setLoggingOut(false);
    }
  };

  const initials = (user?.name || user?.email || "U")
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const planLabel = user?.isPremium ? t("proPlan") : t("freePlan");

  const renderGroup = (labelKey, items) =>
    items.length > 0 && (
      <SidebarGroup key={labelKey} className="px-3 py-1.5">
        <SidebarGroupLabel>{t(`groups.${labelKey}`)}</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu className="gap-0.5">
            {items.map((item) => {
              const active = isActive(item.url);
              const Icon = item.icon;
              return (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild isActive={active} tooltip={t(`items.${item.title}`)}>
                    <Link
                      href={item.url}
                      onClick={closeOnMobile}
                      aria-current={active ? "page" : undefined}
                    >
                      <Icon weight={active ? "fill" : "regular"} className="size-4" aria-hidden />
                      <span>{t(`items.${item.title}`)}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    );

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="h-14 justify-center border-b border-line px-5 group-data-[collapsible=icon]:px-0">
        <Link
          href="/dashboard"
          aria-label="FitMyCV"
          className="flex w-fit min-w-0 group-data-[collapsible=icon]:mx-auto"
        >
          <BrandLogo
            size={iconRail ? "sm" : "md"}
            alt=""
            showWordmark={!iconRail}
            wordmarkClassName="text-xl"
          />
        </Link>
      </SidebarHeader>

      <SidebarContent className="gap-0 py-2">
        {menuGroups.map((group) =>
          renderGroup(
            group.labelKey,
            group.items.map((item) => ({ ...item }))
          )
        )}
      </SidebarContent>

      <SidebarFooter className="gap-2 border-t border-line p-3 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:py-2">
        {user && (
          <div className="rounded-plate border border-line bg-surface-0 p-3 group-data-[collapsible=icon]:hidden">
            <div className="flex items-center justify-between gap-2">
              <span className="text-app-eyebrow uppercase text-ink-3">{t("plan")}</span>
              <Badge variant={user.isPremium ? "default" : "outline"}>{planLabel}</Badge>
            </div>
            {!user.isPremium ? (
              <Button asChild variant="primary" size="app-sm" className="mt-3 w-full">
                <Link href="/dashboard/upgrade" onClick={closeOnMobile}>
                  <CrownIcon weight="fill" className="size-4" aria-hidden />
                  {t("upgrade")}
                </Link>
              </Button>
            ) : (
              <p className="mt-2 text-app-caption text-ink-2">{t("proPlan")}</p>
            )}
          </div>
        )}

        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center gap-2.5 rounded-control p-1.5 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dash-accent/40 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-1"
              >
                {/* Google sign-ins carry a profile photo. Initials only show
                    when there is none or it fails to load. */}
                <Avatar className="size-8 rounded-control">
                  {user.image && (
                    <AvatarImage src={user.image} alt="" referrerPolicy="no-referrer" />
                  )}
                  <AvatarFallback className="rounded-control border border-line bg-surface-3 text-xs font-semibold text-ink-0">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
                  <span className="block truncate text-app-label text-ink-0">
                    {user.name?.split(" ")[0] || t("account")}
                  </span>
                  <span className="block truncate text-app-caption text-ink-3">{user.email}</span>
                </span>
                <CaretUpDownIcon className="size-4 shrink-0 text-ink-3 group-data-[collapsible=icon]:hidden" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="top"
              align="start"
              className="w-(--radix-popper-anchor-width) min-w-56"
            >
              <DropdownMenuLabel>{t("myAccount")}</DropdownMenuLabel>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/profile" onClick={closeOnMobile}>
                  <UserIcon className="size-4" aria-hidden />
                  {t("profile")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={handleLogout} disabled={loggingOut}>
                <SignOutIcon className="size-4" aria-hidden />
                {loggingOut ? t("signingOut") : t("logout")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <LanguagePicker
          align="start"
          className="h-8 w-full justify-start rounded-control px-2 text-app-caption text-ink-2 hover:bg-surface-2 hover:text-ink-0 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:[&>span]:hidden"
        />
      </SidebarFooter>
    </Sidebar>
  );
}