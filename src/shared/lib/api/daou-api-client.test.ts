import { describe, it, expect, vi, beforeEach } from "vitest";
import { requestBinaryApi, requestJsonApi } from "./daou-api-client";

const INVALID_TOKEN_BODY = {
  code: "ROUTE-0004",
  message: "Invalid token",
};

/** 테스트용 Response 객체 생성 헬퍼 */
function makeResponse(opts: {
  ok?: boolean;
  status?: number;
  contentType?: string;
  contentDisposition?: string;
  body?: unknown;
  arrayBuffer?: ArrayBuffer;
}): Response {
  const {
    ok = true,
    status = 200,
    contentType = "",
    contentDisposition = null,
    body = null,
    arrayBuffer = new ArrayBuffer(0),
  } = opts;

  const headers = new Headers();
  if (contentType) headers.set("content-type", contentType);
  if (contentDisposition) headers.set("content-disposition", contentDisposition);

  const base = {
    ok,
    status,
    headers,
    json: () => Promise.resolve(body),
    arrayBuffer: () => Promise.resolve(arrayBuffer),
  };

  return { ...base, clone: () => ({ ...base }) } as unknown as Response;
}

// ── requestBinaryApi ───────────────────────────────────────

describe("requestBinaryApi", () => {
  beforeEach(() => {
    vi.spyOn(global, "fetch").mockReset();
  });

  it("fetch 실패 시 오류 반환", async () => {
    vi.spyOn(global, "fetch").mockRejectedValue(new Error("network error"));

    const result = await requestBinaryApi("https://example.com");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("extension background");
    }
  });

  it("HTTP 오류 응답 → status 포함 오류 반환", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      makeResponse({ ok: false, status: 403, body: { foo: "bar" } })
    );

    const result = await requestBinaryApi("https://example.com");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(403);
    }
  });

  it("HTTP 오류 응답에 invalid token body → ROUTE-0004 코드 반환", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      makeResponse({ ok: false, status: 401, body: INVALID_TOKEN_BODY })
    );

    const result = await requestBinaryApi("https://example.com");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("ROUTE-0004");
    }
  });

  it("200이지만 JSON content-type → 오류 반환", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      makeResponse({
        ok: true,
        status: 200,
        contentType: "application/json",
        body: { data: "some data" },
      })
    );

    const result = await requestBinaryApi("https://example.com");
    expect(result.ok).toBe(false);
  });

  it("200 JSON body에 invalid token → ROUTE-0004 코드 반환", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      makeResponse({
        ok: true,
        status: 200,
        contentType: "application/json",
        body: INVALID_TOKEN_BODY,
      })
    );

    const result = await requestBinaryApi("https://example.com");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("ROUTE-0004");
    }
  });

  it("정상 바이너리 응답 → ok:true, fetchMode:background", async () => {
    const buffer = new Uint8Array([1, 2, 3]).buffer;
    vi.spyOn(global, "fetch").mockResolvedValue(
      makeResponse({
        ok: true,
        status: 200,
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        contentDisposition: 'attachment; filename="test.xlsx"',
        arrayBuffer: buffer,
      })
    );

    const result = await requestBinaryApi("https://example.com");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.fetchMode).toBe("background");
      expect(result.data).toBeInstanceOf(Uint8Array);
      expect(Array.from(result.data)).toEqual([1, 2, 3]);
      expect(result.contentDisposition).toBe('attachment; filename="test.xlsx"');
    }
  });
});

// ── requestJsonApi ─────────────────────────────────────────

describe("requestJsonApi", () => {
  beforeEach(() => {
    vi.spyOn(global, "fetch").mockReset();
  });

  it("fetch 실패 시 오류 반환", async () => {
    vi.spyOn(global, "fetch").mockRejectedValue(new Error("network error"));

    const result = await requestJsonApi("https://example.com");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("extension background");
    }
  });

  it("HTTP 오류 + invalid token body → ROUTE-0004 코드 반환", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      makeResponse({ ok: false, status: 401, body: INVALID_TOKEN_BODY })
    );

    const result = await requestJsonApi("https://example.com");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("ROUTE-0004");
    }
  });

  it("HTTP 오류 + 일반 오류 body → status 포함 오류 반환", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      makeResponse({ ok: false, status: 500, body: { message: "Server Error" } })
    );

    const result = await requestJsonApi("https://example.com");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(500);
    }
  });

  it("200 응답 body에 invalid token → ROUTE-0004 코드 반환", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      makeResponse({ ok: true, status: 200, body: INVALID_TOKEN_BODY })
    );

    const result = await requestJsonApi("https://example.com");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("ROUTE-0004");
    }
  });

  it("정상 JSON 응답 → ok:true, body·status·fetchMode 포함", async () => {
    const data = { userId: 42, name: "홍길동" };
    vi.spyOn(global, "fetch").mockResolvedValue(
      makeResponse({ ok: true, status: 200, body: data })
    );

    const result = await requestJsonApi<{ userId: number; name: string }>(
      "https://example.com"
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.body).toEqual(data);
      expect(result.status).toBe(200);
      expect(result.fetchMode).toBe("background");
    }
  });

  it("JSON 파싱 실패 → 'invalid JSON' 오류 반환", async () => {
    const brokenResponse = {
      ok: true,
      status: 200,
      headers: new Headers(),
      json: () => Promise.reject(new SyntaxError("Unexpected token")),
      clone: function () {
        return this;
      },
    } as unknown as Response;

    vi.spyOn(global, "fetch").mockResolvedValue(brokenResponse);

    const result = await requestJsonApi("https://example.com");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("invalid JSON");
    }
  });

  it("POST 메서드로 요청", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      makeResponse({ ok: true, status: 200, body: {} })
    );

    await requestJsonApi("https://example.com", "POST");
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://example.com",
      expect.objectContaining({ method: "POST" })
    );
  });
});
