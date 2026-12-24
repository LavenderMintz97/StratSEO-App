"use client";

import { useEffect, useState } from "react";
import { Icon } from "./ui";

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export function PwaRegistrar() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const register = () => navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);
  return null;
}

export function InstallAppButton({ compact = false }: { compact?: boolean }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [help, setHelp] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
      setHelp(false);
      setNotice("ParasiteCheck is installed. Open it from your home screen or app menu.");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    setNotice("");
    if (!prompt) {
      setHelp(true);
      return;
    }
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      setPrompt(null);
      if (choice.outcome !== "accepted") setNotice("Install was not completed. You can use the browser menu or the instructions below.");
    } catch {
      setHelp(true);
    }
  }

  return (
    <>
      <button type="button" className={`btn ${compact ? "!py-1.5 !px-2.5 text-[0.74rem]" : "text-[0.78rem]"}`} onClick={installed ? () => setHelp(true) : install} aria-label={installed ? "ParasiteCheck app installed" : "Download and install ParasiteCheck"}>
        <Icon name={installed ? "check" : "download"} className={`h-4 w-4 ${installed ? "text-mint" : "text-cyan"}`} />
        {installed ? "App installed" : "Download app"}
      </button>
      {notice && <span role="status" className="text-[0.72rem] text-mint">{notice}</span>}
      {help && (
        <div className="install-backdrop" role="presentation" onClick={() => setHelp(false)}>
          <section className="install-dialog" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="label">Free · no account</p>
                <h2 id="install-title" className="mt-2 font-[family-name:var(--font-display)] text-xl font-semibold text-fog">Install ParasiteCheck</h2>
              </div>
              <button type="button" className="btn btn-ghost !px-2" onClick={() => setHelp(false)} aria-label="Close install instructions">×</button>
            </div>
            <p className="mt-3 text-sm leading-6 text-mute">Install the app to open ParasiteCheck from your phone or desktop like a regular app. Live website scans need an internet connection.</p>
            <ol className="mt-5 space-y-4 text-sm leading-6 text-fog">
              <li><strong className="text-mint">Chrome / Edge on computer:</strong> open the browser menu (⋮) and choose <span className="text-fog">Install ParasiteCheck</span> or <span className="text-fog">Install app</span>.</li>
              <li><strong className="text-mint">Android / Chrome:</strong> open the browser menu (⋮) and choose <span className="text-fog">Install app</span> or <span className="text-fog">Add to Home screen</span>.</li>
              <li><strong className="text-mint">iPhone / iPad / Safari:</strong> tap <span className="text-fog">Share</span>, then <span className="text-fog">Add to Home Screen</span>.</li>
            </ol>
            <div className="mt-5 rounded-lg border border-[color:var(--color-line)] bg-[rgba(79,227,176,0.06)] p-3 text-xs leading-5 text-mute">If your browser shows an install prompt, the Download app button uses it directly. Otherwise use the steps above. Saved audits remain in the free guest workspace.</div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setHelp(false)}>Got it</button>
              <a className="btn btn-primary" href="/" onClick={() => setHelp(false)}><Icon name="radar" className="h-4 w-4" /> Open checker</a>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
