type Metrics = {
  spend: number; clicks: number | null; results: number | null; revenue: number | null;
  cpc: number | null; cpr: number | null; roas: number | null;
};
export type Report = {
  id: number; name: string; currency: string; resultType: string; start: string; end: string;
  rows: number; total: Metrics; channels: (Metrics & { name: string })[];
};
export type Workspace = { login: string; report: Report | null; reports: Report[] };
export const sessionStorageKey = "budget-studio:campaign-session";
const api = "http://127.0.0.1:8765";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function campaignRequest<T>(path: string, options: { token?: string; body?: object } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(api + path, {
      method: options.body ? "POST" : "GET",
      headers: {
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new Error("캠페인 데이터 서버에 연결할 수 없습니다. 로컬 서버가 실행 중인지 확인하세요.");
  }
  if (!response.ok) {
    const { error } = await response.json();
    throw new ApiError(error, response.status);
  }
  return response.status === 204 ? undefined as T : response.json();
}
