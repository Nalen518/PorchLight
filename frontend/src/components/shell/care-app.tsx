"use client";

import { FromHistory } from "../care/care-settings";
import "./shell.css";

import { ThemeProvider } from "@openuidev/intelligent-ui-library";
import {
  ChatProvider,
  fetchLLM,
  useOpenuiCloudStorage,
  useThread,
  useThreadList,
  vercelAIAdapter,
  vercelAIMessageFormat,
  type Message,
} from "@openuidev/react-headless";
import { BuiltinActionType, buildMessage, parseMessage, Renderer } from "@openuidev/react-lang";
import { useThemeModePreference } from "@openuidev/react-ui";
import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";

import { getPersistedModel } from "@/hooks/use-persisted-model";
import { buildCareContext } from "@/lib/care/context";
import { addDays } from "@/lib/care/dates";
import { homeView } from "@/lib/care/home";
import { isoDate, useCareStore } from "@/lib/care/store";
import { library } from "@/lib/library";

import { Home } from "./home";
import { Icon, LabelPill } from "./ui";

// The store lives in localStorage and "today" is the browser's date, so nothing store-driven renders on the server.
const useMounted = () => useSyncExternalStore(() => () => {}, () => true, () => false);

export default function CareApp() {
  const { setPreference, mode } = useThemeModePreference();
  useEffect(() => {
    document.documentElement.dataset.theme = mode;
  }, [mode]);

  const storage = useOpenuiCloudStorage({
    token: "/api/frontend-token",
    apiBaseUrl: "https://api.thesys.dev",
    features: { artifact: false },
  });

  // fetchLLM copies `body` once, so model and care data are added per request here instead.
  const llm = useMemo(
    () =>
      fetchLLM({
        url: "/api/chat",
        streamAdapter: vercelAIAdapter(),
        messageFormat: vercelAIMessageFormat,
        fetch: (url, init) => {
          const body = JSON.parse(String(init?.body ?? "{}"));
          body.model = getPersistedModel();
          body.careContext = buildCareContext(useCareStore.getState(), isoDate());
          return fetch(url, { ...init, body: JSON.stringify(body) });
        },
      }),
    [],
  );

  if (!useMounted()) return <div className="cl-app" />;
  return (
    <ThemeProvider mode={mode}>
      <ChatProvider storage={storage} llm={llm}>
        <Shell mode={mode} onToggleTheme={() => setPreference(mode === "dark" ? "light" : "dark")} />
      </ChatProvider>
    </ThemeProvider>
  );
}

function Shell({ mode, onToggleTheme }: { mode: string; onToggleTheme: () => void }) {
  const [view, setView] = useState<"home" | "answer">("home");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [fromHistory, setFromHistory] = useState(false);
  const menuRef = useRef<HTMLElement>(null);
  const isRunning = useThread((s) => s.isRunning);
  const processMessage = useThread((s) => s.processMessage);
  const switchToNewThread = useThreadList((s) => s.switchToNewThread);
  const care = useCareStore();
  const today = isoDate();
  const v = useMemo(() => homeView(care, today), [care, today]);

  const ask = (text: string) => {
    const content = text.trim();
    if (!content || isRunning) return;
    if (view === "home") switchToNewThread(); // every question from Home starts its own thread
    setFromHistory(false);
    setView("answer");
    void processMessage({ role: "user", content });
  };

  const askBar = (placeholder: string) => <AskBar placeholder={placeholder} busy={isRunning} onAsk={ask} />;

  return (
    <div className="cl-app">
      <header className="cl-topbar">
        <button type="button" className="cl-brand" onClick={() => setView("home")} aria-label="CareLoop home">
          {/* eslint-disable-next-line @next/next/no-img-element -- Figma logo */}
          <img src="/figma/logo.svg" alt="" width={28} height={28} />
          <span>CareLoop</span>
        </button>
        <button type="button" className="cl-iconbtn cl-desktop-only" onClick={onToggleTheme} aria-label={mode === "dark" ? "Use light theme" : "Use dark theme"}>
          <Icon name="icon-sun" />
        </button>
        <button type="button" className="cl-btn cl-btn--glass cl-desktop-only" onClick={() => setHistoryOpen(true)}>
          History
        </button>
        <button type="button" className="cl-iconbtn cl-mobile-only" onClick={() => setHistoryOpen(true)} aria-label="History">
          <Icon name="icon-history" />
        </button>
        <button type="button" className="cl-btn cl-btn--mint cl-desktop-only" onClick={() => setView("home")} aria-current={view === "home" ? "page" : undefined}>
          Today
        </button>
        <button type="button" className="cl-iconbtn" popoverTarget="cl-menu" aria-label="Menu">
          <Icon name="icon-menu" />
        </button>
        {/* Native popover: Escape and outside clicks close it. Gives mobile the Today and theme actions the bar hides. */}
        <nav id="cl-menu" ref={menuRef} popover="auto" className="cl-menu" aria-label="Menu">
          {[
            { label: "Today", run: () => setView("home") },
            { label: "History", run: () => setHistoryOpen(true) },
            { label: mode === "dark" ? "Light theme" : "Dark theme", run: onToggleTheme },
            {
              label: "Reset demo data",
              // FR-42: wipes every change on this device, so it asks first.
              run: () => {
                if (!window.confirm(`Reset ${care.patient.name}’s data to the demo sample? Every change on this device is lost.`)) return;
                care.resetDemo();
                setView("home");
              },
            },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              className="cl-menu__item t-body-m"
              onClick={() => {
                menuRef.current?.hidePopover();
                item.run();
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="cl-main">
        {view === "home" ? (
          <Home v={v} patient={care.patient.name} askBar={askBar(`Ask CareLoop about ${care.patient.name}’s care…`)} onAsk={ask} />
        ) : (
          <FromHistory.Provider value={fromHistory}>
            <Answer onHome={() => setView("home")} onAsk={ask} />
          </FromHistory.Provider>
        )}
        <footer className="cl-footer t-body-s cl-muted">CareLoop organises information. It is not medical advice.</footer>
      </main>

      <div className={view === "home" ? "cl-dock cl-mobile-only" : "cl-dock"}>{askBar("Ask CareLoop…")}</div>

      {historyOpen && (
        <HistorySheet
          onClose={() => setHistoryOpen(false)}
          onHome={() => {
            setHistoryOpen(false);
            setView("home");
          }}
          onOpen={() => {
            setHistoryOpen(false);
            setFromHistory(true);
            setView("answer");
          }}
        />
      )}
    </div>
  );
}

function AskBar({ placeholder, busy, onAsk }: { placeholder: string; busy: boolean; onAsk: (text: string) => void }) {
  const [text, setText] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy || !text.trim()) return;
    onAsk(text);
    setText("");
  };
  return (
    <form className="cl-askbar" onSubmit={submit}>
      <input
        className="t-body-l"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label="Ask CareLoop"
        maxLength={2000}
      />
      <button type="submit" className="cl-btn cl-btn--mint" disabled={busy || !text.trim()}>
        {busy ? "Thinking…" : "Ask"} <Icon name="arrow-mint" size={16} />
      </button>
    </form>
  );
}

/** Human text of a stored message (actions and form state are wrapped in protocol markers). */
const textOf = (m: Message | undefined) => (m && typeof m.content === "string" ? parseMessage(m.content).content : "");

function Answer({ onHome, onAsk }: { onHome: () => void; onAsk: (text: string) => void }) {
  const messages = useThread((s) => s.messages);
  const isRunning = useThread((s) => s.isRunning);
  const isLoading = useThread((s) => s.isLoadingMessages);
  const error = useThread((s) => s.threadError);
  const processMessage = useThread((s) => s.processMessage);
  const deleteMessage = useThread((s) => s.deleteMessage);

  const lastUserIdx = messages.findLastIndex((m) => m.role === "user");
  const question = textOf(messages[lastUserIdx]);
  // With tools on, one turn holds several assistant and tool messages; show the last one with content.
  const answer = messages.slice(lastUserIdx + 1).findLast((m) => m.role === "assistant" && typeof m.content === "string" && m.content);

  const selectedThreadId = useThreadList((s) => s.selectedThreadId);
  const selectThread = useThreadList((s) => s.selectThread);

  const retry = () => {
    const failed = messages[lastUserIdx];
    // No question loaded means the stored thread failed to load: reload it, never re-ask.
    if (!failed) return selectedThreadId && selectThread(selectedThreadId);
    deleteMessage(failed.id);
    void processMessage({ role: "user", content: String(failed.content) });
  };

  return (
    <section className="cl-answer" aria-live="polite" aria-busy={isRunning || isLoading}>
      <div className="cl-asked">
        <LabelPill>You asked</LabelPill>
        <p className="t-body-m cl-asked__q">{question ? `“${question}”` : ""}</p>
        <button type="button" className="cl-btn cl-btn--glass" onClick={onHome}>
          Home
        </button>
      </div>

      {error ? (
        <div className="cl-state" role="alert">
          <h2 className="cl-statement">Couldn’t get an answer.</h2>
          <p className="t-body-s cl-muted">{error.message || "Something went wrong."} Your data is safe. Nothing was changed.</p>
          <button type="button" className="cl-btn cl-btn--mint" onClick={retry}>
            Try again
          </button>
        </div>
      ) : answer ? (
        <div className="cl-render">
          <Renderer
            response={answer.content as string}
            library={library}
            isStreaming={isRunning}
            onAction={(e) => {
              if (e.type === BuiltinActionType.ContinueConversation) {
                const ctx: unknown[] = [`User clicked: ${e.humanFriendlyMessage}`];
                if (e.formState) ctx.push(e.formState);
                onAsk(buildMessage({ content: e.humanFriendlyMessage, context: ctx }));
              } else if (e.type === BuiltinActionType.OpenUrl) {
                const url = e.params?.["url"];
                if (typeof url === "string" && /^https?:\/\//.test(url)) window.open(url, "_blank", "noopener");
              }
            }}
          />
        </div>
      ) : isRunning || isLoading ? (
        <div className="cl-state">
          <h2 className="cl-statement">{isRunning ? "Thinking…" : "Loading…"}</h2>
          <span className="cl-skel" />
          <span className="cl-skel cl-skel--short" />
        </div>
      ) : (
        <div className="cl-state">
          <h2 className="cl-statement">No answer yet.</h2>
          <p className="t-body-s cl-muted">Ask a question below, or go back Home.</p>
        </div>
      )}
    </section>
  );
}

function HistorySheet({ onClose, onHome, onOpen }: { onClose: () => void; onHome: () => void; onOpen: () => void }) {
  const { threads, isLoadingThreads, threadListError, loadThreads, selectThread } = useThreadList();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const onEscape = useEffectEvent((e: KeyboardEvent) => e.key === "Escape" && onClose());
  const load = useEffectEvent(() => loadThreads());

  // Mount-only: re-running would steal focus back from the sheet and lose the opener.
  useEffect(() => {
    load(); // lazy: history is only fetched when the sheet opens
    const opener = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    dialog?.showModal(); // native modal: focus trap, inert page, backdrop
    closeRef.current?.focus();
    // Capture on window: the dev-only OpenUI Inspect overlay swallows Escape at document level.
    window.addEventListener("keydown", onEscape, true);
    return () => {
      window.removeEventListener("keydown", onEscape, true);
      dialog?.close(); // un-inert the page first (also covers StrictMode's mount-unmount-mount)
      opener?.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="cl-sheet"
      aria-labelledby="cl-history-title"
      onCancel={(e) => {
        e.preventDefault(); // React unmounts the sheet; don't let the browser close it first
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()} // click on the backdrop
    >
      <div className="cl-sheet__body">
        <span className="cl-sheet__grab" aria-hidden />
        <div className="cl-sheet__head">
          <h2 id="cl-history-title" className="t-heading-m">
            History
          </h2>
          <button ref={closeRef} type="button" className="cl-btn cl-btn--glass" onClick={onClose}>
            Close
          </button>
        </div>
        <button type="button" className="cl-btn cl-btn--mint" onClick={onHome}>
          Home
        </button>
        {threadListError ? (
          <p className="cl-sheet__note t-body-s" role="alert">
            Couldn’t load history. Check your connection and try again.{" "}
            <button type="button" className="cl-link t-number-mono" onClick={loadThreads}>
              Retry
            </button>
          </p>
        ) : isLoadingThreads && threads.length === 0 ? (
          <p className="cl-sheet__note t-body-s cl-muted">Loading…</p>
        ) : threads.length === 0 ? (
          <p className="cl-sheet__note t-body-s cl-muted">No questions yet. Ask CareLoop anything about today.</p>
        ) : (
          <ul className="cl-history">
            {threads.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => {
                    selectThread(t.id);
                    onOpen();
                  }}
                >
                  <Icon name="icon-doc" />
                  <span>
                    <span className="cl-history__title">{t.title || "Untitled question"}</span>
                    <span className="t-label-mono cl-muted">{ago(t.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </dialog>
  );
}

function ago(created: string | number) {
  const t = new Date(created).getTime();
  if (Number.isNaN(t)) return "";
  const min = Math.round((Date.now() - t) / 60_000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const d = new Date(t);
  if (isoDate(d) === isoDate()) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return isoDate(d) === addDays(isoDate(), -1) ? "Yesterday" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
