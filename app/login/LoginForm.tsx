"use client";

import { useEffect, useState } from "react";
import { LoginDecor } from "@/components/BaseballIcons";

export default function LoginForm({ next }: { next: string }) {
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  // 지난번에 적은 이름을 기억해 둔다
  useEffect(() => setName(localStorage.getItem("hwilog_name") ?? ""), []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, name }),
    });
    if (res.ok) {
      localStorage.setItem("hwilog_name", name.trim());
      window.location.href = next;
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "로그인하지 못했습니다.");
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <LoginDecor />
      <form onSubmit={submit} className="login-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="login-logo" src="/logo.png" alt="" width={96} height={96} />
        <h1>HWI:LOG</h1>
        <p className="muted">비밀번호를 입력하세요</p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
          autoComplete="current-password"
          placeholder="비밀번호"
        />
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          autoComplete="nickname"
          placeholder="이름 (선택 · 방문 기록에 남아요)"
        />
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={busy || !password}>{busy ? "확인 중…" : "들어가기"}</button>
      </form>
    </div>
  );
}
