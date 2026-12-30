"use client";

import { useState } from "react";
import { siteConfig } from "@/config/site";
import { useAdminMessages, useI18n } from "@/i18n/client";

type Point = { day: string; totalMinor: number; count: number };
const HEIGHT = 200;

/** A round axis maximum: 1, 2 or 5 times a power of ten. */
function niceMax(value: number) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 5, 10].find((step) => step * power >= value) ?? 10) * power;
}

export function SalesChart({ data }: { data: Point[] }) {
  const m = useAdminMessages();
  const { locale, money } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.map((point) => point.totalMinor)));
  const intl = siteConfig.locales[locale];
  const day = (value: string) =>
    new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", timeZone: "UTC" }).format(
      new Date(`${value}T12:00:00Z`),
    );
  const compact = (minor: number) =>
    new Intl.NumberFormat(intl, { notation: "compact", maximumFractionDigits: 1 }).format(
      minor / 100,
    );
  const point = active === null ? null : data[active];

  if (data.every((item) => item.count === 0)) {
    return <p className="border-y py-10 text-muted-foreground">{m.noSales}</p>;
  }
  return (
    <figure>
      <div className="grid grid-cols-[3.5rem_1fr] gap-x-2">
        <div
          className="relative text-right text-sm text-muted-foreground"
          style={{ height: HEIGHT }}
          aria-hidden
        >
          {[1, 0.5, 0].map((step) => (
            <span
              key={step}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: HEIGHT * (1 - step) }}
            >
              {compact(max * step)}
            </span>
          ))}
        </div>
        <div className="relative" onPointerLeave={() => setActive(null)}>
          {[0, 0.5, 1].map((step) => (
            <div
              key={step}
              className="absolute inset-x-0 border-t border-border"
              style={{ top: HEIGHT * step }}
            />
          ))}
          <ol className="relative flex gap-0.5" style={{ height: HEIGHT }}>
            {data.map((item, index) => (
              <li key={item.day} className="flex-1">
                {/* The whole column is the target, not just the bar. */}
                <button
                  type="button"
                  className="flex h-full w-full items-end justify-center outline-offset-0"
                  aria-label={`${day(item.day)}: ${money(item.totalMinor)}`}
                  onPointerEnter={() => setActive(index)}
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive(null)}
                >
                  <span
                    className="block w-full max-w-6 rounded-t-sm bg-chart"
                    style={{
                      height: `${(Math.max(0, item.totalMinor) / max) * 100}%`,
                      opacity: active === null || active === index ? 1 : 0.45,
                    }}
                  />
                </button>
              </li>
            ))}
          </ol>
          {point && active !== null && (
            <div
              role="status"
              className="pointer-events-none absolute -top-3 z-10 -translate-x-1/2 -translate-y-full rounded-sm border bg-popover px-3 py-2 text-sm whitespace-nowrap shadow-md"
              style={{
                left: `clamp(4rem, ${((active + 0.5) / data.length) * 100}%, calc(100% - 4rem))`,
              }}
            >
              <strong className="block">{money(point.totalMinor)}</strong>
              {day(point.day)}, {m.salesCount.toLocaleLowerCase(intl)}: {point.count}
            </div>
          )}
          <div className="mt-2 flex justify-between text-sm text-muted-foreground" aria-hidden>
            {[0, Math.floor(data.length / 2), data.length - 1].map((index) => (
              <span key={index}>{day(data[index]?.day ?? "")}</span>
            ))}
          </div>
        </div>
      </div>
      <details className="mt-4">
        <summary className="underline underline-offset-4">{m.salesTable}</summary>
        <table className="mt-3 w-full max-w-md text-left">
          <thead>
            <tr>
              <th className="border-b py-2 font-medium">{m.salesDay}</th>
              <th className="border-b py-2 text-right font-medium">{m.salesCount}</th>
              <th className="border-b py-2 text-right font-medium">{m.salesTotal}</th>
            </tr>
          </thead>
          <tbody>
            {data
              .filter((item) => item.count > 0)
              .map((item) => (
                <tr key={item.day}>
                  <td className="border-b py-2">{day(item.day)}</td>
                  <td className="border-b py-2 text-right">{item.count}</td>
                  <td className="border-b py-2 text-right">{money(item.totalMinor)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
