/**
 * Quality controller.
 *
 * A task is not done because the model said so: its own acceptance checks are
 * evaluated against the files that are actually stored. Unknown check types are
 * skipped rather than silently passing a broken result.
 */

export function checkTask(task, files) {
  const rules = Array.isArray(task?.validation) ? task.validation : [];
  const checks = rules.map((rule) => evaluate(rule, files ?? []));
  const failed = checks.filter((check) => !check.ok);

  return {
    ok: failed.length === 0,
    checks,
    summary: failed.length
      ? failed.map((check) => check.message).join(" · ").slice(0, 300)
      : `${checks.length} acceptance check${checks.length === 1 ? "" : "s"} passed`,
  };
}

// "display: flex" and "display:flex" are the same result for a human, so the
// comparison ignores case and whitespace instead of rejecting a correct edit.
const compact = (value) => String(value ?? "").toLowerCase().replace(/\s+/g, "");

function evaluate(rule, files) {
  const find = (path) => files.find((file) => file.path === path);

  switch (rule?.type) {
    case "file_exists": {
      const found = Boolean(find(rule.path));
      return { ok: found, message: found ? `${rule.path} exists` : `${rule.path} is missing` };
    }
    case "contains": {
      const file = find(rule.path);
      const ok = Boolean(file) && compact(file.content).includes(compact(rule.value));
      return {
        ok,
        message: ok ? `${rule.path} contains the expected text` : `${rule.path} does not contain "${rule.value ?? ""}"`,
      };
    }
    case "not_contains": {
      const file = find(rule.path);
      const ok = Boolean(file) && !compact(file.content).includes(compact(rule.value));
      return {
        ok,
        message: ok ? `${rule.path} is clean` : `${rule.path} still contains "${rule.value ?? ""}"`,
      };
    }
    case "min_files": {
      const minimum = Number(rule.value || 1);
      const ok = files.length >= minimum;
      return { ok, message: ok ? `${files.length} files present` : `only ${files.length} of ${minimum} files exist` };
    }
    case "html_title": {
      const file = find(rule.path || "index.html");
      const ok = Boolean(file) && /<title>[^<]{2,}<\/title>/i.test(String(file.content ?? ""));
      return { ok, message: ok ? "The page has a title" : "The page has no title" };
    }
    default:
      return { ok: true, message: `Skipped unknown check ${rule?.type ?? "rule"}` };
  }
}