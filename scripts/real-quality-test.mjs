import { chromium } from "@playwright/test";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const DEFAULT_PDF_PATH = "D:\\Colaberry\\MSD\\Day1\\2403.03507v2.pdf";
const PORT = Number(process.env.QUALITY_TEST_PORT || "3099");
const BASE_URL = `http://127.0.0.1:${PORT}`;
const SCREENSHOT_DIR = path.resolve("tests", "screenshots");
const REPORT_PATH = path.resolve("sprints", "v3", "REAL_QUALITY_REPORT.md");

function stripColabMagics(source) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  if (lines[0]?.trimStart().startsWith("%%")) {
    return lines.map((line) => `# ${line}`).join("\n");
  }
  return lines
    .map((line) => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith("!") || trimmed.startsWith("%")) {
        return `# ${trimmed}`;
      }
      return line;
    })
    .join("\n");
}

function validatePythonCells(cells) {
  const payload = cells.map((cell, idx) => ({
    id: cell.id || `code-${idx + 1}`,
    source: stripColabMagics(Array.isArray(cell.source) ? cell.source.join("") : ""),
  }));

  const pythonScript = [
    "import ast, json, sys",
    "cells = json.load(sys.stdin)",
    "errors = []",
    "for cell in cells:",
    "    try:",
    "        ast.parse(cell['source'], filename=cell['id'])",
    "    except SyntaxError as exc:",
    "        errors.append({'id': cell['id'], 'line': exc.lineno, 'msg': exc.msg})",
    "print(json.dumps({'checked': len(cells), 'errors': errors}))",
  ].join("\n");

  const proc = spawnSync("python", ["-c", pythonScript], {
    input: JSON.stringify(payload),
    encoding: "utf-8",
  });

  if (proc.status !== 0) {
    throw new Error(
      `Python syntax verification failed to run: ${proc.stderr || proc.stdout}`
    );
  }

  return JSON.parse(proc.stdout.trim());
}

async function waitForHealth(timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // Server still starting
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for Next.js server at ${BASE_URL}/api/health`);
}

async function main() {
  const pdfPath = path.resolve(process.env.QUALITY_PDF_PATH || DEFAULT_PDF_PATH);
  await fs.access(pdfPath);
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });

  console.log(`[real-quality] Starting production Next.js server on ${BASE_URL}...`);
  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"],
    {
      stdio: "inherit",
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    }
  );

  let browser;
  try {
    await waitForHealth();
    browser = await chromium.launch({
      headless: false,
      args: ["--start-maximized"],
    });
    const context = await browser.newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 960 },
    });
    const page = await context.newPage();

    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.getByTestId("pdf-file-input").setInputFiles(pdfPath);
    await page.getByTestId("pdf-file-meta").waitFor({ state: "visible", timeout: 15_000 });
    await page.getByTestId("gemini-key-input").focus();

    await page.evaluate(() => {
      const banner = document.createElement("div");
      banner.id = "real-quality-prompt-banner";
      banner.style.cssText =
        "position:fixed;bottom:16px;right:16px;z-index:9999;max-width:460px;padding:14px 16px;background:#161313;border:2px solid #F2B705;color:#F5F0EB;font-family:monospace;font-size:12px;line-height:1.5;box-shadow:0 8px 24px rgba(0,0,0,0.6);";
      banner.textContent =
        "REAL QUALITY TEST: 2403.03507v2.pdf is loaded. Type/paste your Gemini API key in box 01 and click 'Generate Colab Tutorial (.ipynb)'.";
      document.body.appendChild(banner);
    });

    const shotPrompt = path.join(SCREENSHOT_DIR, "v3-task4-01-prompt-api-key.png");
    await page.screenshot({ path: shotPrompt, fullPage: true });

    console.log("");
    console.log("====================================================================");
    console.log("ACTION REQUIRED: A visible Chromium browser window is now open.");
    console.log(`Loaded PDF: ${pdfPath}`);
    console.log("1. Enter your real Gemini API key in '01 / Gemini API Key'.");
    console.log("2. Click 'Generate Colab Tutorial (.ipynb)'.");
    console.log("Waiting up to 5 minutes for generation to start...");
    console.log("====================================================================");

    await page.getByTestId("live-progress-feed").waitFor({
      state: "visible",
      timeout: 300_000,
    });

    await page.evaluate(() => {
      document.getElementById("real-quality-prompt-banner")?.remove();
    });

    const shotGenerating = path.join(SCREENSHOT_DIR, "v3-task4-02-generating-live.png");
    await page.screenshot({ path: shotGenerating, fullPage: true });
    console.log("[real-quality] Live Gemini generation started. Waiting for completion...");

    const outcome = await Promise.race([
      page
        .getByTestId("notebook-previewer")
        .waitFor({ state: "visible", timeout: 240_000 })
        .then(() => "complete"),
      page
        .getByTestId("progress-error")
        .waitFor({ state: "visible", timeout: 240_000 })
        .then(() => "error"),
    ]);

    if (outcome === "error") {
      const errorText = await page.getByTestId("progress-error").innerText();
      const errorShot = path.join(SCREENSHOT_DIR, "v3-task4-error.png");
      await page.screenshot({ path: errorShot, fullPage: true });
      throw new Error(`Live generation returned error: ${errorText} (screenshot: ${errorShot})`);
    }

    const uiSectionTitles = await page
      .getByTestId("section-jump-link")
      .allInnerTexts();

    const shotPreview = path.join(SCREENSHOT_DIR, "v3-task4-03-preview-8-sections.png");
    await page.screenshot({ path: shotPreview, fullPage: true });

    const downloadPromise = page.waitForEvent("download");
    await page.getByTestId("download-ipynb-button").click();
    const download = await downloadPromise;
    const savedIpynbPath = path.join(SCREENSHOT_DIR, "v3-task4-generated.ipynb");
    await download.saveAs(savedIpynbPath);

    const shotDownload = path.join(SCREENSHOT_DIR, "v3-task4-04-downloaded.png");
    await page.screenshot({ path: shotDownload, fullPage: true });

    const rawIpynb = await fs.readFile(savedIpynbPath, "utf-8");
    const parsed = JSON.parse(rawIpynb);
    const cells = Array.isArray(parsed.cells) ? parsed.cells : [];
    const codeCells = cells.filter((c) => c.cell_type === "code");
    const markdownCells = cells.filter((c) => c.cell_type === "markdown");

    const hasSafetyDisclaimer = markdownCells.some((c) =>
      /safety\s+disclaimer/i.test(Array.isArray(c.source) ? c.source.join("") : "")
    );
    const pythonValidation = validatePythonCells(codeCells);

    const checks = {
      validJson: parsed && typeof parsed === "object" && parsed.nbformat === 4,
      eightSections: uiSectionTitles.length === 8,
      validPython: pythonValidation.errors.length === 0 && pythonValidation.checked > 0,
      safetyDisclaimerPresent: hasSafetyDisclaimer,
    };

    const allPassed = Object.values(checks).every(Boolean);
    const reportMarkdown = [
      "# Sprint v3 — Real Interactive Quality Test Report",
      "",
      `- **Timestamp**: ${new Date().toISOString()}`,
      `- **Input Paper**: \`${pdfPath}\``,
      `- **Downloaded Filename**: \`${download.suggestedFilename()}\``,
      `- **Saved Artifact**: \`${savedIpynbPath}\``,
      `- **Overall Verdict**: ${allPassed ? "PASS" : "FAIL"}`,
      "",
      "## Quality Checks",
      "",
      "| Check | Result | Details |",
      "| --- | --- | --- |",
      `| Valid JSON (\`nbformat: 4\`) | ${checks.validJson ? "PASS" : "FAIL"} | \`nbformat=${parsed.nbformat}.${parsed.nbformat_minor}\`, \`${cells.length}\` total cells (\`${markdownCells.length}\` markdown, \`${codeCells.length}\` code) |`,
      `| 8 Structured Sections | ${checks.eightSections ? "PASS" : "FAIL"} | \`${uiSectionTitles.length}\` sections rendered in previewer outline |`,
      `| Valid Python Syntax (AST) | ${checks.validPython ? "PASS" : "FAIL"} | Checked \`${pythonValidation.checked}\` code cells, \`${pythonValidation.errors.length}\` syntax errors |`,
      `| Safety Disclaimer Present | ${checks.safetyDisclaimerPresent ? "PASS" : "FAIL"} | Explicit Colab safety disclaimer cell verified in exported \`.ipynb\` |`,
      "",
      "## Generated Sections",
      ...uiSectionTitles.map((title, idx) => `${idx + 1}. ${title}`),
      "",
      ...(pythonValidation.errors.length > 0
        ? [
            "## Python Syntax Errors",
            "```json",
            JSON.stringify(pythonValidation.errors, null, 2),
            "```",
            "",
          ]
        : []),
      "## Proof Screenshots",
      `- Prompt for API key: \`${shotPrompt}\``,
      `- Live Gemini generation: \`${shotGenerating}\``,
      `- 8-section notebook preview: \`${shotPreview}\``,
      `- Downloaded .ipynb verified: \`${shotDownload}\``,
      "",
    ].join("\n");

    await fs.writeFile(REPORT_PATH, reportMarkdown, "utf-8");
    console.log(`\n[real-quality] Report written to ${REPORT_PATH}`);
    console.log(JSON.stringify({ checks, pythonValidation, uiSectionTitles }, null, 2));

    if (!allPassed) {
      process.exitCode = 1;
    }
  } finally {
    await browser?.close();
    server.kill();
  }
}

main().catch((err) => {
  console.error("[real-quality] FAILED:", err);
  process.exit(1);
});
