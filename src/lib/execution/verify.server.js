import { runProjectChecks } from "@/lib/preview";

/**
 * Result verification.
 *
 * A run is not complete because the model answered: the files it wrote are read
 * back and checked. Only an error-free structure lets a run finish; warnings are
 * reported but do not block. Runtime behaviour inside a real browser is checked
 * by the external computer when it is connected, never assumed here.
 */
export function verifyProject(files) {
  const checks = runProjectChecks(files ?? []).map((check) => ({ ...check, kind: "structure" }));
  const errors = checks.filter((check) => check.severity === "error");
  const warnings = checks.filter((check) => check.severity === "warning");

  return {
    ok: errors.length === 0,
    checked_at: new Date().toISOString(),
    checks,
    error_count: errors.length,
    warning_count: warnings.length,
    summary: errors.length
      ? `${errors.length} blocking check${errors.length === 1 ? "" : "s"} failed`
      : `Structure verified with ${warnings.length} warning${warnings.length === 1 ? "" : "s"}`,
  };
}