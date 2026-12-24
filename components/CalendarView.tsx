"use client";

import { useMemo, useState } from "react";
import type { Photo } from "@/lib/types";
import { dayKey, formatLocal, sortPhotos } from "@/lib/format";
import PhotoGrid, { Thumb } from "./PhotoGrid";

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
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const [y, m] = month.split("-").map(Number);
  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);

  const monthCount = cells.reduce((n, d) => n + (d ? byDay.get(d)?.length ?? 0 : 0), 0);
  const prevWithPhotos = [...months].reverse().find((x) => x < month);
  const nextWithPhotos = months.find((x) => x > month);
  const today = todayKst();
  const dayPhotos = selectedDay ? byDay.get(selectedDay) ?? [] : [];

  const go = (next: string) => {
    setMonth(next);
    setSelectedDay(null);
  };

  return (
    <div className="calendar">
      <div className="cal-header">
        <button className="ghost" onClick={() => go(shiftMonth(month, -1))} aria-label="이전 달">‹</button>
        <h2>
          {y}년 {m}월 <small>{monthCount ? `사진 ${monthCount}장` : ""}</small>
        </h2>
        <button className="ghost" onClick={() => go(shiftMonth(month, 1))} aria-label="다음 달">›</button>
      </div>
      <div className="cal-jump">
        <button className="link" disabled={!prevWithPhotos} onClick={() => prevWithPhotos && go(prevWithPhotos)}>
          ‹ 이전 사진 있는 달
        </button>
        <select value={month} onChange={(e) => go(e.target.value)}>
          {!months.includes(month) && <option value={month}>{y}년 {m}월</option>}
          {[...months].reverse().map((mo) => (
            <option key={mo} value={mo}>
              {mo.replace("-", "년 ").replace(/^(\d+)년 0?(\d+)$/, "$1년 $2월")}
            </option>
          ))}
        </select>
        <button className="link" disabled={!nextWithPhotos} onClick={() => nextWithPhotos && go(nextWithPhotos)}>
          다음 사진 있는 달 ›
        </button>
      </div>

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
              className={`cal-cell ${list ? "has" : ""} ${selectedDay === d ? "selected" : ""} ${d === today ? "today" : ""}`}
              disabled={!list}
              onClick={() => setSelectedDay(selectedDay === d ? null : d)}
            >
              {cover && <Thumb photo={cover} size={300} />}
              <span className={`cal-num ${weekday === 0 ? "sun" : weekday === 6 ? "sat" : ""}`}>{Number(d.slice(8))}</span>
              {list && list.length > 1 && <span className="cal-count">{list.length}</span>}
            </button>
          );
        })}
      </div>

      {selectedDay && (
        <div className="cal-day">
          <h3>
            {formatLocal(selectedDay, false)} · {dayPhotos.length}장
          </h3>
          <PhotoGrid photos={dayPhotos} sort="taken-asc" onOpen={onOpen} />
        </div>
      )}
      <p className="hint">촬영일 기준이며, 촬영일 정보가 없는 사진은 업로드한 날에 표시됩니다.</p>
    </div>
  );
}
