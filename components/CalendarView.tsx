"use client";

import { useMemo, useState } from "react";
import type { Photo } from "@/lib/types";
import { dayKey, formatLocal, sortPhotos } from "@/lib/format";
import { Thumb } from "./PhotoGrid";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function ym(key: string) {
  return key.slice(0, 7);
}

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

function todayKst() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

// 아이폰 캘린더처럼 한 달을 격자로 보여주고, 날짜 칸에 그날의 대표 사진을 띄운다
export default function CalendarView({ photos, onOpen }: { photos: Photo[]; onOpen: (p: Photo) => void }) {
  const byDay = useMemo(() => {
    const map = new Map<string, Photo[]>();
    for (const p of sortPhotos(photos, "taken-asc")) {
      const k = dayKey(p);
      const arr = map.get(k);
      if (arr) arr.push(p);
      else map.set(k, [p]);
    }
    return map;
  }, [photos]);

  const months = useMemo(() => [...new Set([...byDay.keys()].map(ym))].sort(), [byDay]);
  const [month, setMonth] = useState(() => months[months.length - 1] ?? todayKst().slice(0, 7));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => Number(month.slice(0, 4)));

  const [y, m] = month.split("-").map(Number);
  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);

  const monthCount = cells.reduce((n, d) => n + (d ? byDay.get(d)?.length ?? 0 : 0), 0);
  const today = todayKst();

  const monthsWithPhotos = new Set(months);
  const yearsWithPhotos = new Set(months.map((mo) => Number(mo.slice(0, 4))));

  return (
    <div className="calendar">
      <div className="cal-header">
        <button className="ghost" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="이전 달">‹</button>
        {/* 제목을 누르면 연·월을 고르는 창이 열리고 닫힌다 */}
        <button
          className={`cal-title ${pickerOpen ? "open" : ""}`}
          onClick={() => {
            setPickerYear(y);
            setPickerOpen(!pickerOpen);
          }}
          aria-expanded={pickerOpen}
        >
          {y}년 {m}월
          {monthCount > 0 && <span className="cal-count-inline">사진 {monthCount}장</span>}
          <span className="caret">▾</span>
        </button>
        <button className="ghost" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="다음 달">›</button>
      </div>

      {pickerOpen && (
        <div className="month-picker">
          <div className="picker-year">
            <button className="ghost" onClick={() => setPickerYear(pickerYear - 1)} aria-label="이전 해">‹</button>
            <b className={yearsWithPhotos.has(pickerYear) ? "has" : ""}>{pickerYear}년</b>
            <button className="ghost" onClick={() => setPickerYear(pickerYear + 1)} aria-label="다음 해">›</button>
          </div>
          <div className="picker-months">
            {Array.from({ length: 12 }, (_, i) => {
              const key = `${pickerYear}-${String(i + 1).padStart(2, "0")}`;
              return (
                <button
                  key={key}
                  className={`${key === month ? "on" : ""} ${monthsWithPhotos.has(key) ? "has" : ""}`}
                  onClick={() => {
                    setMonth(key);
                    setPickerOpen(false);
                  }}
                >
                  {i + 1}월
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="cal-grid">
        {WEEKDAYS.map((w, i) => (
          <div key={w} className={`cal-weekday ${i === 0 ? "sun" : i === 6 ? "sat" : ""}`}>{w}</div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={`e${i}`} className="cal-cell empty-cell" />;
          const list = byDay.get(d);
          const cover = list?.[list.length - 1];
          const weekday = i % 7;
          return (
            <button
              key={d}
              className={`cal-cell ${list ? "has" : ""} ${d === today ? "today" : ""}`}
              disabled={!list}
              // 누르면 그 날의 첫 사진을 바로 크게 연다
              onClick={() => list && onOpen(list[0])}
              title={list ? `${formatLocal(d, false)} · ${list.length}장` : undefined}
            >
              {cover && <Thumb photo={cover} size={300} />}
              <span className={`cal-num ${weekday === 0 ? "sun" : weekday === 6 ? "sat" : ""}`}>{Number(d.slice(8))}</span>
              {list && list.length > 1 && <span className="cal-count">{list.length}</span>}
            </button>
          );
        })}
      </div>

      <p className="hint">촬영일 기준이며, 촬영일 정보가 없는 사진은 업로드한 날에 표시됩니다. 달 고르기에서 빨간 점은 사진이 있는 달이에요.</p>
    </div>
  );
}
