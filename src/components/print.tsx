"use client";

import { Icon } from "./ui";

export function PrintButton() {
  return (
    <button className="btn text-[0.78rem]" onClick={() => window.print()}>
      <Icon name="download" className="h-4 w-4 text-mint" /> Print / PDF
    </button>
  );
}
