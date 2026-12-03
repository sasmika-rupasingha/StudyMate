import { useEffect, useState, type ComponentType } from "react";
import type { Me, PageId } from "./api/types";
import { ApiError, api } from "./api/client";
import { Avatar, ConfirmHost, MobileNav, Sidebar, Skeleton, Toasts, useHashRoute, useNow, type NavItem } from "./ui";
import { AppProvider, useApp } from "./state";
import { Mark } from "./components/art";
import { FocusTimer } from "./components/FocusTimer";
import { SignIn } from "./pages/SignIn";
import { Today } from "./pages/Today";
import { Library } from "./pages/Library";
import { Review } from "./pages/Review";
import { Quiz } from "./pages/Quiz";
import { Planner } from "./pages/Planner";
import { Insights } from "./pages/Insights";
import { Settings } from "./pages/Settings";

const NAV: NavItem<PageId>[] = [
  { id: "today", label: "Today", short: "Today", icon: "home" },
  { id: "library", label: "Library", short: "Library", icon: "book" },
  { id: "review", label: "Review cards", short: "Review", icon: "cards" },
  { id: "quiz", label: "Quiz", short: "Quiz", icon: "target" },
  { id: "planner", label: "Exam planner", short: "Plan", icon: "calendar" },
  { id: "insights", label: "Weak topics", short: "Topics", icon: "chart", desktopOnly: true },
  { id: "settings", label: "Settings", short: "Settings", icon: "sliders", desktopOnly: true },
];

const PAGES: Record<PageId, ComponentType> = { today: Today, library: Library, review: Review, quiz: Quiz, planner: Planner, insights: Insights, settings: Settings };

function Shell() {
  const [page] = useHashRoute(NAV.map((n) => n.id));
  const { me, toasts, dismissToast, confirm, askConfirm } = useApp();
  const now = useNow(60_000);
  const Page = PAGES[page];
  return (
    <div className="app">
      <button type="button" className="skip" onClick={() => document.getElementById("main-content")?.focus()}>
        Skip to content
      </button>
      <Sidebar
        items={NAV}
        page={page}
        brand={
          <>
            <Mark className="brand__mark" />
            <span className="brand__name">StudyMate</span>
          </>
        }
        tagline={
          <>
            Little and often
            <br />
            beats cramming.
          </>
        }
      />
      <div className="app__col">
        <header className="topbar">
          <div className="topbar__date">
            <span className="topbar__wd">{now.toLocaleDateString("en-GB", { weekday: "long" })}</span>
            <span className="topbar__d">{now.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}</span>
          </div>
          <a href="#today" className="topbar__brand">
            <Mark className="brand__mark" />
            StudyMate
          </a>
          <div className="topbar__right">
            <FocusTimer />
            <a href="#settings" className="me" aria-label="Your settings">
              <Avatar person={{ name: me.name }} size="sm" />
              <span className="me__name">{me.first}</span>
            </a>
          </div>
        </header>
        <main id="main-content" className="main" tabIndex={-1}>
          <div key={page} className="enter">
            <Page />
          </div>
        </main>
      </div>
      <MobileNav items={NAV} page={page} />
      <ConfirmHost request={confirm} onClose={() => askConfirm(null)} />
      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

type Boot = { stage: "checking" } | { stage: "signin"; offline: boolean } | { stage: "ready"; me: Me };

export function App() {
  const [boot, setBoot] = useState<Boot>({ stage: "checking" });

  useEffect(() => {
    api<Me>("GET", "/auth/me")
      .then((me) => setBoot({ stage: "ready", me }))
      .catch((err: ApiError) => setBoot({ stage: "signin", offline: err.status === 0 || err.status >= 500 }));
  }, []);

  if (boot.stage === "checking") return <Skeleton label="Opening StudyMate" />;
  if (boot.stage === "signin") return <SignIn offline={boot.offline} onSignedIn={(me) => setBoot({ stage: "ready", me })} />;
  return (
    <AppProvider
      key={boot.me.id}
      me={boot.me}
      onSignOut={() => {
        api("POST", "/auth/logout").finally(() => setBoot({ stage: "signin", offline: false }));
      }}
    >
      <Shell />
    </AppProvider>
  );
}
