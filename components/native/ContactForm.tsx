"use client";

import { useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";

type SendState = "idle" | "sending" | "sent" | "error" | "rate";

/**
 * The contact page's working message form. Posts JSON to the site's own
 * Worker (/api/_site/contact), which stores the message in D1 and answers
 * { ok, stored }; the status line says whether the message was stored. On
 * failure the text stays in the fields so a retry needs no retyping.
 */
export default function ContactForm({ strings }: { strings: UiStrings }) {
  const [state, setState] = useState<SendState>("idle");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setState("sending");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") ?? ""),
          email: String(data.get("email") ?? ""),
          message: String(data.get("message") ?? ""),
          page: "contact",
        }),
      });
      if (response.ok) {
        setState("sent");
        form.reset();
      } else {
        setState(response.status === 429 ? "rate" : "error");
      }
    } catch {
      setState("error");
    }
  }

  const status =
    state === "sent"
      ? strings.sentLabel
      : state === "rate"
        ? strings.sendRateLimited
        : state === "error"
          ? strings.sendError
          : "";

  return (
    <form data-shipsite-contact className="bsc-contact-form" onSubmit={onSubmit}>
      <div className="bsc-field">
        <label htmlFor="cf-name">{strings.nameLabel}</label>
        <input id="cf-name" name="name" type="text" autoComplete="name" required />
      </div>
      <div className="bsc-field">
        <label htmlFor="cf-email">{strings.emailLabel}</label>
        <input id="cf-email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="bsc-field">
        <label htmlFor="cf-message">{strings.messageLabel}</label>
        <textarea id="cf-message" name="message" rows={7} required placeholder={strings.messagePlaceholder} />
      </div>
      <div className="bsc-contact-send">
        <button type="submit" className="ss-primary" aria-busy={state === "sending" || undefined} disabled={state === "sending"}>
          {state === "sending" ? strings.sendingLabel : strings.sendLabel}
        </button>
        <p data-shipsite-status role="status" aria-live="polite" className={`bsc-status bsc-status-${state}`}>
          {status}
        </p>
        <p className="ss-smallprint">{strings.replyNote}</p>
      </div>
    </form>
  );
}
