"use client";

import { useEffect, useMemo, useState } from "react";
import { formatUtc, toKstLocal } from "@/lib/format";
import { EmptyState, Loading } from "./BaseballIcons";

interface Visit {
  t: string;
  name: string | null;
  device: string;
  place: string | null;
}

const PAGE = 100;

// 관리자 전용: 누가 언제 들어왔는지
export default function VisitsView() {
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [nameFilter, setNameFilter] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/visits")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "방문 기록을 불러오지 못했습니다.");
        setVisits(d.visits);
      })
      .catch((e) => setError(e.message));
  }, []);

  const stats = useMemo(() => {
    if (!visits) return null;
    const today = toKstLocal(new Date().toISOString()).slice(0, 10);
    const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
    const byName = new Map<string, { count: number; last: string }>();
    for (const v of visits) {
      const k = v.name ?? "(이름 없음)";
      const cur = byName.get(k);
      if (cur) cur.count++;
      else byName.set(k, { count: 1, last: v.t });
    }
    return {
      today: visits.filter((v) => toKstLocal(v.t).startsWith(today)).length,
      week: visits.filter((v) => v.t >= weekAgo).length,
      total: visits.length,
      people: [...byName.entries()].sort((a, b) => b[1].count - a[1].count),
    };
  }, [visits]);

  if (error) return <div className="error-box"><b>{error}</b></div>;
  if (!visits || !stats) return <Loading />;
  if (visits.length === 0) return <EmptyState text="아직 방문 기록이 없습니다. 사이트 비밀번호로 들어온 방문만 기록돼요." />;

  const list = nameFilter ? visits.filter((v) => (v.name ?? "(이름 없음)") === nameFilter) : visits;

  return (
    <div className="visits">
      <div className="stat-row">
        <div className="stat"><span>오늘</span><b>{stats.today}</b></div>
        <div className="stat"><span>최근 7일</span><b>{stats.week}</b></div>
        <div className="stat"><span>전체</span><b>{stats.total}</b></div>
      </div>

      <h3>방문한 사람</h3>
      <div className="people">
        {stats.people.map(([name, s]) => (
          <button
            key={name}
            className={`chip ${nameFilter === name ? "on" : ""}`}
            onClick={() => {
              setNameFilter(nameFilter === name ? null : name);
              setShown(PAGE);
            }}
            title={`마지막 방문: ${formatUtc(s.last)}`}
          >
            {name} <span>{s.count}</span>
          </button>
        ))}
      </div>

      <h3>{nameFilter ? `${nameFilter}의 방문` : "최근 방문"}</h3>
      <table className="visit-table">
        <thead>
          <tr><th>시각</th><th>이름</th><th>기기</th><th>지역</th></tr>
        </thead>
        <tbody>
          {list.slice(0, shown).map((v, i) => (
            <tr key={`${v.t}-${i}`}>
              <td>{formatUtc(v.t)}</td>
              <td>{v.name ?? <span className="muted">-</span>}</td>
              <td>{v.device}</td>
              <td>{v.place ?? <span className="muted">-</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {list.length > shown && (
        <div className="row end">
          <button className="ghost" onClick={() => setShown(shown + PAGE)}>더 보기 ({list.length - shown})</button>
        </div>
      )}
      <p className="hint">
        사이트 비밀번호로 들어온 방문만 기록하며, 같은 창에서는 한 번만 셉니다. 관리자 방문은 기록하지 않아요.
        지역은 접속 위치로 추정한 대략적인 도시이고, 기록은 드라이브 KJWPhoto 폴더의 _HWILOG_방문기록.json 에 저장됩니다.
      </p>
    </div>
  );
}
