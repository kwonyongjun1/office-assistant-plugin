import { describe, it, expect } from "vitest";
import {
  normalizeMonthToApiDate,
  sanitizeDownloadFileName,
  parseContentDispositionFileName,
} from "./register-excel-job-listener";

// ── normalizeMonthToApiDate ────────────────────────────────

describe("normalizeMonthToApiDate", () => {
  it("YYYY-MM → YYYY-MM-01 변환", () => {
    expect(normalizeMonthToApiDate("2026-03")).toBe("2026-03-01");
    expect(normalizeMonthToApiDate("2000-12")).toBe("2000-12-01");
    expect(normalizeMonthToApiDate("2026-01")).toBe("2026-01-01");
  });

  it("잘못된 형식 → Error 발생", () => {
    expect(() => normalizeMonthToApiDate("invalid")).toThrow("Invalid month format");
    expect(() => normalizeMonthToApiDate("2026/03")).toThrow("Invalid month format");
    expect(() => normalizeMonthToApiDate("2026-13")).toThrow("Invalid month format");
    expect(() => normalizeMonthToApiDate("2026-00")).toThrow("Invalid month format");
    expect(() => normalizeMonthToApiDate("26-03")).toThrow("Invalid month format");
  });
});

// ── sanitizeDownloadFileName ───────────────────────────────

describe("sanitizeDownloadFileName", () => {
  const month = "2026-03";

  it("정상 파일명은 그대로 유지", () => {
    expect(sanitizeDownloadFileName("report.xlsx", month)).toBe("report.xlsx");
    expect(sanitizeDownloadFileName("월간근태현황_2026-03.xlsx", month)).toBe(
      "월간근태현황_2026-03.xlsx"
    );
  });

  it("확장자 없으면 .xlsx 추가", () => {
    expect(sanitizeDownloadFileName("report", month)).toBe("report.xlsx");
    expect(sanitizeDownloadFileName("월간근태현황", month)).toBe("월간근태현황.xlsx");
  });

  it("경로 구분자(/ \\)를 _로 치환", () => {
    expect(sanitizeDownloadFileName("path/to/file.xlsx", month)).toBe("path_to_file.xlsx");
    expect(sanitizeDownloadFileName("path\\to\\file.xlsx", month)).toBe("path_to_file.xlsx");
  });

  it("금지 특수문자(<>:\"|?*)를 _로 치환", () => {
    const result = sanitizeDownloadFileName("file<name>.xlsx", month);
    expect(result).not.toContain("<");
    expect(result).not.toContain(">");
    expect(result).toMatch(/\.xlsx$/);
  });

  it("연속 공백을 단일 공백으로 정리", () => {
    expect(sanitizeDownloadFileName("file   name.xlsx", month)).toBe("file name.xlsx");
  });

  it("후행 점·공백 제거", () => {
    expect(sanitizeDownloadFileName("file...", month)).toBe("file.xlsx");
    expect(sanitizeDownloadFileName("file   ", month)).toBe("file.xlsx");
  });

  it("정리 후 빈 문자열 → 폴백 반환", () => {
    expect(sanitizeDownloadFileName("   ", month)).toBe(`monthly-report-${month}.xlsx`);
    expect(sanitizeDownloadFileName("", month)).toBe(`monthly-report-${month}.xlsx`);
  });

  it("이미 확장자가 있으면 .xlsx 미추가", () => {
    expect(sanitizeDownloadFileName("report.csv", month)).toBe("report.csv");
  });
});

// ── parseContentDispositionFileName ───────────────────────

describe("parseContentDispositionFileName", () => {
  it("UTF-8 인코딩 파일명 디코딩", () => {
    // "월간근태" URI-encoded
    const header =
      "attachment; filename*=UTF-8''%EC%9B%94%EA%B0%84%EA%B7%BC%ED%83%9C.xlsx";
    expect(parseContentDispositionFileName(header)).toBe("월간근태.xlsx");
  });

  it("큰따옴표 포함 기본 파일명 파싱", () => {
    expect(
      parseContentDispositionFileName('attachment; filename="report.xlsx"')
    ).toBe("report.xlsx");
  });

  it("따옴표 없는 기본 파일명 파싱", () => {
    expect(
      parseContentDispositionFileName("attachment; filename=report.xlsx")
    ).toBe("report.xlsx");
  });

  it("파일명 없으면 null 반환", () => {
    expect(parseContentDispositionFileName("attachment")).toBeNull();
    expect(parseContentDispositionFileName("inline")).toBeNull();
  });

  it("UTF-8이 있으면 기본 filename보다 우선 적용", () => {
    const header =
      "attachment; filename*=UTF-8''%ED%85%8C%EC%8A%A4%ED%8A%B8.xlsx; filename=fallback.xlsx";
    expect(parseContentDispositionFileName(header)).toBe("테스트.xlsx");
  });

  it("UTF-8 파일명의 큰따옴표 제거", () => {
    const header = 'attachment; filename*=UTF-8\'\'%22quoted%22.xlsx';
    expect(parseContentDispositionFileName(header)).toBe("quoted.xlsx");
  });
});
