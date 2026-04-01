import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  useExcelJob,
  parseTsv,
  findHeaderRowIndex,
  classifyRow,
  escapeHtml,
} from "./use-excel-job";

vi.mock("@/shared/lib/chrome/send-runtime-message", () => ({
  sendRuntimeMessage: vi.fn(),
}));

// ── parseTsv ───────────────────────────────────────────────

describe("parseTsv", () => {
  it("빈 문자열 → 빈 배열", () => {
    expect(parseTsv("")).toEqual([]);
  });

  it("탭으로 구분된 5열 파싱", () => {
    expect(parseTsv("a\tb\tc\td\te")).toEqual([["a", "b", "c", "d", "e"]]);
  });

  it("5열 미만이면 빈 문자열로 패딩", () => {
    expect(parseTsv("a\tb")).toEqual([["a", "b", "", "", ""]]);
  });

  it("5열 초과면 잘라냄", () => {
    expect(parseTsv("a\tb\tc\td\te\tf")).toEqual([["a", "b", "c", "d", "e"]]);
  });

  it("멀티라인 TSV 파싱", () => {
    expect(parseTsv("a\tb\tc\td\te\nf\tg\th\ti\tj")).toEqual([
      ["a", "b", "c", "d", "e"],
      ["f", "g", "h", "i", "j"],
    ]);
  });
});

// ── findHeaderRowIndex ─────────────────────────────────────

describe("findHeaderRowIndex", () => {
  it("첫 날짜 행이 index 5이면 헤더는 4", () => {
    const rows = [
      ["title", "", "", "", ""],
      ["이름", "123456", "", "", ""],
      ["", "", "", "", ""],
      ["", "", "", "", ""],
      ["일자", "출근", "퇴근", "근로", "휴가"],
      ["2026-01-01", "09:00", "18:00", "8:00", ""],
    ];
    expect(findHeaderRowIndex(rows)).toBe(4);
  });

  it("첫 날짜 행이 index 1이면 헤더는 0", () => {
    const rows = [
      ["헤더", "", "", "", ""],
      ["2026-01-01", "09:00", "18:00", "8:00", ""],
    ];
    expect(findHeaderRowIndex(rows)).toBe(0);
  });

  it("날짜 행 없으면 기본값 4 반환", () => {
    const rows = [
      ["title", "", "", "", ""],
      ["이름", "123456", "", "", ""],
    ];
    expect(findHeaderRowIndex(rows)).toBe(4);
  });
});

// ── classifyRow ────────────────────────────────────────────

describe("classifyRow", () => {
  it("rowIndex === 0 → title", () => {
    expect(classifyRow(["2026년 01월 근태현황", "", "", "", ""], 0, 4)).toBe("title");
  });

  it("rowIndex === headerRowIndex → header", () => {
    expect(classifyRow(["일자", "출근시간", "퇴근시간", "총 근로시간", "휴가시간"], 4, 4)).toBe("header");
  });

  it("모든 셀이 빈 문자열 → blank", () => {
    expect(classifyRow(["", "", "", "", ""], 2, 4)).toBe("blank");
  });

  it("두 번째 열이 6자리 숫자 → meta", () => {
    expect(classifyRow(["홍길동", "202601", "", "", ""], 1, 4)).toBe("meta");
  });

  it("날짜가 아닌 첫 열 + 4~5번째 열에 값 있음 → summary", () => {
    expect(classifyRow(["근로시간 합계", "", "", "160:00", "8:00"], 10, 4)).toBe("summary");
  });

  it("첫 열이 날짜 형식 → data", () => {
    expect(classifyRow(["2026-01-15", "09:00", "18:00", "8:00", ""], 5, 4)).toBe("data");
  });

  it("첫 열에 값이 있어도 3·4번째 열이 비어있으면 data", () => {
    expect(classifyRow(["메모", "", "", "", ""], 5, 4)).toBe("data");
  });
});

// ── escapeHtml ─────────────────────────────────────────────

describe("escapeHtml", () => {
  it("& 이스케이프", () => {
    expect(escapeHtml("Tom & Jerry")).toBe("Tom &amp; Jerry");
  });

  it("< > 이스케이프", () => {
    expect(escapeHtml("<script>alert(1)</script>")).toBe(
      "&lt;script&gt;alert(1)&lt;/script&gt;"
    );
  });

  it('" 이스케이프', () => {
    expect(escapeHtml('"hello"')).toBe("&quot;hello&quot;");
  });

  it("' 이스케이프", () => {
    expect(escapeHtml("it's")).toBe("it&#39;s");
  });

  it("특수문자 없는 일반 텍스트는 그대로", () => {
    expect(escapeHtml("hello world 123")).toBe("hello world 123");
  });

  it("복합 이스케이프", () => {
    expect(escapeHtml('<a href="url">it\'s & done</a>')).toBe(
      "&lt;a href=&quot;url&quot;&gt;it&#39;s &amp; done&lt;/a&gt;"
    );
  });
});

// ── useExcelJob — 월 유효성 검사 ──────────────────────────────

describe("useExcelJob 월 유효성 검사", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // KST: 2026-04-01T09:00:00+09:00 → maxMonth = "2026-04"
    vi.setSystemTime(new Date("2026-04-01T00:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("유효한 월 → validationError null, canSubmit true", () => {
    const { result } = renderHook(() => useExcelJob());
    act(() => result.current.setMonth("2026-03"));
    expect(result.current.validationError).toBeNull();
    expect(result.current.canSubmit).toBe(true);
  });

  it("현재 KST 월(maxMonth)도 유효", () => {
    const { result } = renderHook(() => useExcelJob());
    act(() => result.current.setMonth("2026-04"));
    expect(result.current.validationError).toBeNull();
  });

  it("MIN_MONTH(2000-04)도 유효", () => {
    const { result } = renderHook(() => useExcelJob());
    act(() => result.current.setMonth("2000-04"));
    expect(result.current.validationError).toBeNull();
  });

  it("잘못된 형식 → 포맷 오류 메시지", () => {
    const { result } = renderHook(() => useExcelJob());
    act(() => result.current.setMonth("2026/03"));
    expect(result.current.validationError).toMatch(/YYYY년 MM월/);
    expect(result.current.canSubmit).toBe(false);
  });

  it("빈 문자열 → 포맷 오류 메시지", () => {
    const { result } = renderHook(() => useExcelJob());
    act(() => result.current.setMonth(""));
    expect(result.current.validationError).toMatch(/YYYY년 MM월/);
  });

  it("MIN_MONTH 이전 → 범위 오류 메시지에 2000-04 포함", () => {
    const { result } = renderHook(() => useExcelJob());
    act(() => result.current.setMonth("2000-03"));
    expect(result.current.validationError).toMatch(/2000-04/);
    expect(result.current.canSubmit).toBe(false);
  });

  it("maxMonth 초과 → 범위 오류 메시지에 2026-04 포함", () => {
    const { result } = renderHook(() => useExcelJob());
    act(() => result.current.setMonth("2026-05"));
    expect(result.current.validationError).toMatch(/2026-04/);
    expect(result.current.canSubmit).toBe(false);
  });

  it("minMonth와 maxMonth 노출", () => {
    const { result } = renderHook(() => useExcelJob());
    expect(result.current.minMonth).toBe("2000-04");
    expect(result.current.maxMonth).toBe("2026-04");
  });

  it("validationError가 있을 때 run() 호출 → result에 오류 설정", async () => {
    const { result } = renderHook(() => useExcelJob());
    act(() => result.current.setMonth("bad-input"));
    await act(async () => {
      await result.current.run("DOWNLOAD_MONTHLY_EXCEL");
    });
    expect(result.current.result).toMatchObject({ ok: false, error: expect.any(String) });
  });
});
