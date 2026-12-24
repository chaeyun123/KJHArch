// 야구 장식용 그림 (이 사이트용으로 직접 그린 SVG)

type IconProps = { size?: number; className?: string; style?: React.CSSProperties };

export function Baseball({ size = 24, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} style={style} aria-hidden="true">
      <circle cx="32" cy="32" r="29" fill="#fffdf8" stroke="#d9d4cc" strokeWidth="2" />
      <g fill="none" stroke="#d6283b" strokeLinecap="round">
        <path d="M17 7 C27 20 27 44 17 57" strokeWidth="1.6" />
        <path d="M47 7 C37 20 37 44 47 57" strokeWidth="1.6" />
        {/* 실밥 */}
        <path d="M17 7 C27 20 27 44 17 57" strokeWidth="4.5" strokeDasharray="1.2 4.2" transform="translate(2 0)" />
        <path d="M47 7 C37 20 37 44 47 57" strokeWidth="4.5" strokeDasharray="1.2 4.2" transform="translate(-2 0)" />
      </g>
    </svg>
  );
}

export function Bat({ size = 24, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} style={style} aria-hidden="true">
      <g transform="rotate(-45 32 32)">
        <path
          d="M7 29.5 L27 29.5 C35 29.5 40 26 50 26 L56 26 C59.5 26 61 29 61 32 C61 35 59.5 38 56 38 L50 38 C40 38 35 34.5 27 34.5 L7 34.5 Z"
          fill="#deaa6e"
          stroke="#8b5a2b"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* 그립 테이프 */}
        <path d="M9 29.5 L21 29.5 L21 34.5 L9 34.5 Z" fill="#2b2b2b" />
        <ellipse cx="6" cy="32" rx="2.6" ry="4.2" fill="#8b5a2b" />
        <path d="M44 28 C49 27.3 53 27.3 57 27.6" stroke="#fff3df" strokeWidth="1.4" fill="none" strokeLinecap="round" opacity="0.8" />
      </g>
    </svg>
  );
}

export function Glove({ size = 24, className, style, withBall = false }: IconProps & { withBall?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} style={style} aria-hidden="true">
      {/* 손목 밴드 */}
      <rect x="22" y="50" width="22" height="10" rx="3.5" fill="#7a3e1d" />
      {/* 글러브 몸통 + 손가락 + 엄지 */}
      <path
        d="M15 41 C8 35 7 25 13 22.5 C17.5 21 20 24.5 21 29 L22 17 C22 11 30 11 30 17 L30.5 25 L31.5 12 C31.5 6 39.5 6 39.5 12 L39.5 25 L40.5 14.5 C40.5 8.5 48.5 8.5 48.5 14.5 L48 28 L49.5 21 C50 16 57 16.5 56.5 21.5 L55 40 C54 49 46.5 54 37 54 L27 54 C21 54 18 50 15 41 Z"
        fill="#b5652c"
        stroke="#5c2e12"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* 손가락 사이 끈 */}
      <g stroke="#e9c79f" strokeWidth="1.6" strokeLinecap="round">
        <path d="M30 20 L31.5 20" />
        <path d="M39.5 20 L40.5 20" />
        <path d="M48.3 22 L49.6 22" />
        <path d="M19 33 L23 31" />
      </g>
      {/* 손바닥 */}
      <path d="M24 34 C28 31 42 31 47 35 C46 44 40 48 34 48 C28 48 24 43 24 34 Z" fill="#c97a3d" opacity="0.7" />
      {withBall && (
        <g transform="translate(23 26) scale(0.4)">
          <circle cx="32" cy="32" r="29" fill="#fffdf8" stroke="#d9d4cc" strokeWidth="3" />
          <path d="M17 7 C27 20 27 44 17 57" stroke="#d6283b" strokeWidth="4" fill="none" />
          <path d="M47 7 C37 20 37 44 47 57" stroke="#d6283b" strokeWidth="4" fill="none" />
        </g>
      )}
    </svg>
  );
}

/** 빙글빙글 도는 야구공 */
export function BallSpinner({ size = 36 }: { size?: number }) {
  return <Baseball size={size} className="spin" />;
}

/** 비어 있을 때 보여주는 그림 + 문구 */
export function EmptyState({ text }: { text: string }) {
  return (
    <div className="empty">
      <Glove size={72} withBall />
      <p>{text}</p>
    </div>
  );
}

export function Loading({ text = "불러오는 중…" }: { text?: string }) {
  return (
    <div className="empty">
      <BallSpinner />
      <p>{text}</p>
    </div>
  );
}

/** 로그인 화면 배경에 흩뿌린 야구용품 */
export function LoginDecor() {
  return (
    <div className="login-decor" aria-hidden="true">
      <Baseball size={70} style={{ top: "9%", left: "8%", transform: "rotate(-20deg)" }} />
      <Bat size={130} style={{ top: "62%", left: "5%", transform: "rotate(10deg)" }} />
      <Glove size={110} style={{ top: "12%", right: "7%", transform: "rotate(14deg)" }} />
      <Baseball size={44} style={{ bottom: "10%", right: "14%", transform: "rotate(35deg)" }} />
      <Bat size={90} style={{ top: "38%", right: "3%", transform: "rotate(-70deg)" }} className="hide-mobile" />
      <Baseball size={36} style={{ top: "44%", left: "18%" }} className="hide-mobile" />
    </div>
  );
}
