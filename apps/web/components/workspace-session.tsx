"use client";

import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { DashboardNavigation, NavIcon } from "@/components/navigation";
import { ApiError, campaignRequest, sessionStorageKey } from "@/lib/campaign-api";

type Account = { token: string; login: string };
type WorkspaceSession = Account & { clearSession: () => void };
const autoLoginDisabledKey = "budget-studio:auto-login-disabled";
const SessionContext = createContext<WorkspaceSession | null>(null);

export function useWorkspaceSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("Workspace session is required");
  return session;
}

export function WorkspaceSessionGate({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [register, setRegister] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [sessionCheck, setSessionCheck] = useState(0);

  const resetAccount = useCallback(() => {
    sessionStorage.removeItem(sessionStorageKey);
    setAccount(null);
  }, []);

  const clearSession = useCallback(() => {
    resetAccount();
    setChecking(true);
    setSessionCheck(value => value + 1);
  }, [resetAccount]);

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        if (localStorage.getItem(autoLoginDisabledKey)) {
          if (active) resetAccount();
          return;
        }
        const token = sessionStorage.getItem(sessionStorageKey);
        if (token) {
          try {
            const { login } = await campaignRequest<{ login: string }>("/session", { token });
            if (active) setAccount({ token, login });
            return;
          } catch (error) {
            if (!(error instanceof ApiError && error.status === 401)) throw error;
            if (active) resetAccount();
          }
        }
        if (!active) return;
        const session = await campaignRequest<Account | undefined>("/resume", { body: {} });
        if (active && session && !localStorage.getItem(autoLoginDisabledKey)) {
          sessionStorage.setItem(sessionStorageKey, session.token);
          setMessage("");
          setAccount(session);
        } else if (active && token) {
          setMessage("로그인 시간이 만료됐습니다. 다시 로그인하세요.");
        }
      } catch (error) {
        if (active) setMessage((error as Error).message);
      } finally {
        if (active) setChecking(false);
      }
    }
    void restore();
    return () => { active = false; };
  }, [resetAccount, sessionCheck]);

  useEffect(() => {
    function handleOtherTab(event: StorageEvent) {
      if (event.key === autoLoginDisabledKey && event.newValue) resetAccount();
    }
    window.addEventListener("storage", handleOtherTab);
    return () => window.removeEventListener("storage", handleOtherTab);
  }, [resetAccount]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const session = await campaignRequest<Account>(register ? "/register" : "/login", {
        body: { login: form.get("login"), password: form.get("password"), remember: form.get("remember") === "on" },
      });
      sessionStorage.setItem(sessionStorageKey, session.token);
      localStorage.removeItem(autoLoginDisabledKey);
      setRegister(false);
      setAccount(session);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!account) return;
    setBusy(true);
    setMessage("");
    const { token } = account;
    localStorage.setItem(autoLoginDisabledKey, "1");
    resetAccount();
    try {
      await campaignRequest("/logout", { token, body: {} });
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        setMessage("이 브라우저에서 로그아웃했습니다. 서버 연결 문제로 기존 세션은 만료 시까지 남을 수 있습니다.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (account) return <SessionContext.Provider value={{ ...account, clearSession }}>
    <a href="#main-content" className="skip-link">본문 바로가기</a>
    <DashboardNavigation login={account.login} onSignOut={() => void signOut()} />
    <main id="main-content" tabIndex={-1} className="workspace-main">{children}</main>
  </SessionContext.Provider>;

  return <main className="login-layout">
    <aside className="login-intro" aria-label="작업실에서 할 수 있는 일">
      <div className="login-brand"><span className="brand-mark"><NavIcon name="sliders" /></span>마케팅 예산 작업실</div>
      <div className="login-intro-content">
        <p className="login-pitch">채널별 예산을 설계하고<br />집행 성과를 비교하세요.</p>
        <ul className="login-capabilities">
          <li><NavIcon name="data" /><span>엑셀에서 채널과 예산 기준 불러오기</span></li>
          <li><NavIcon name="layers" /><span>배분안별 광고비와 비중 비교하기</span></li>
          <li><NavIcon name="chart" /><span>실제 CPC·CPR·ROAS 확인하기</span></li>
        </ul>
      </div>
    </aside>
    <div className="login-form-area">
      <section className="login-form-card" aria-labelledby="workspace-login">
        <p className="login-mobile-brand">마케팅 예산 작업실</p>
        <h1 id="workspace-login">{register ? "작업실 계정 만들기" : "작업실 로그인"}</h1>
        <p className="login-description">{register ? "이 컴퓨터에서 사용할 계정을 설정하세요." : "계정으로 로그인해 예산과 캠페인 보고서를 확인하세요."}</p>
        {message ? <p className="login-alert" role="alert">{message}</p> : null}
        <form className="login-form" onSubmit={signIn} aria-busy={busy || checking}>
          <label htmlFor="workspace-user">아이디</label>
          <input id="workspace-user" name="login" autoComplete="username" minLength={3} maxLength={80} required disabled={checking || busy} />
          <label htmlFor="workspace-password">비밀번호</label>
          <div className="password-field">
            <input id="workspace-password" name="password" type={showPassword ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} minLength={12} maxLength={128} required disabled={checking || busy} aria-describedby={register ? "password-hint" : undefined} />
            <button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}>{showPassword ? "숨기기" : "보기"}</button>
          </div>
          {register ? <p id="password-hint">비밀번호를 12자 이상 입력하세요.</p> : null}
          <label className="login-remember">
            <input name="remember" type="checkbox" disabled={checking || busy} aria-describedby="remember-hint" />
            이 브라우저에서 로그인 유지
          </label>
          <p id="remember-hint">30일 동안 자동 로그인됩니다. 공용 기기에서는 선택을 해제하세요.</p>
          <button className="btn btn-primary login-submit" disabled={checking || busy}>
            {checking ? "로그인 상태 확인 중…" : busy ? "처리 중…" : register ? "계정 만들고 시작하기" : "로그인"}
          </button>
        </form>
        <div className="login-switch">
          <span>{register ? "이미 계정이 있으신가요?" : "작업실이 처음이신가요?"}</span>
          <button type="button" disabled={checking || busy} onClick={() => {
            setRegister(!register);
            setShowPassword(false);
            setMessage("");
          }}>{register ? "기존 계정으로 로그인" : "새 계정 만들기"}</button>
        </div>
      </section>
    </div>
  </main>;
}
