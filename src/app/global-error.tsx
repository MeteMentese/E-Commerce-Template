"use client";

/** Last resort when the root layout itself fails, so it relies on nothing else. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="tr">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "4rem 1.5rem" }}>
        <h1>Bir şeyler ters gitti</h1>
        <p>Sayfa yüklenemedi. / The page could not be loaded.</p>
        <button type="button" onClick={reset}>
          Yeniden deneyin / Try again
        </button>
      </body>
    </html>
  );
}
