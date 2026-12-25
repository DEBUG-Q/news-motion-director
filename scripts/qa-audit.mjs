#!/usr/bin/env node
/** Local video QA: Node built-ins only; requires ffmpeg and ffprobe on PATH.
 * node scripts/qa-audit.mjs --video output.mp4 --out audit --scene src/scenes/Scene.tsx
 * Optional: --transcript words.json --config qa-config.json
 * Exit 0: no detected risks (manual review still required); 1: risks; 2: error/incomplete source scan.
 * Pixel analysis is a light editorial-background heuristic, not semantic or collision detection.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const defaults = {
  backgroundTop: [245, 248, 250], backgroundBottom: [235, 238, 242],
  paperDistance: 28, whiteThreshold: 248, inkThreshold: 0.015,
  whiteRatio: 0.35, intrusionThreshold: 0.01,
  // Normalized [left, top, right, bottom] coordinates; adapt to the target overlay layout.
  regions: {
    top: [0.056, 0, 0.944, 225 / 1920],
    subtitle: [0.056, 1445 / 1920, 0.944, 1545 / 1920],
    footer: [0.056, 1770 / 1920, 0.944, 1],
    stage: [0.083, 390 / 1920, 0.917, 1415 / 1920],
    lower: [0.083, 720 / 1920, 0.917, 1380 / 1920],
    midCore: [0.083, 660 / 1920, 0.917, 1080 / 1920],
  },
};
let config = defaults;
function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const key = argv[i];
    if (key === "--help") { args.help = true; continue; }
    if (!["--video", "--out", "--transcript", "--scene", "--config"].includes(key) ||
        !argv[i + 1] || argv[i + 1].startsWith("--")) throw new Error(`Invalid argument: ${key}`);
    args[key.slice(2)] = argv[++i];
  }
  return args;
}
function loadConfig(file) {
  const custom = file ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  for (const k of Object.keys(custom)) if (!(k in defaults)) throw new Error(`Unknown configuration: ${k}`);
  const cfg = {...defaults, ...custom, regions: {...defaults.regions, ...custom.regions}};
  for (const k of ["backgroundTop", "backgroundBottom"]) {
    if (!Array.isArray(cfg[k]) || cfg[k].length !== 3 || cfg[k].some(v => !Number.isFinite(v) || v < 0 || v > 255))
      throw new Error(`Invalid RGB configuration: ${k}`);
  }
  for (const [k, r] of Object.entries(cfg.regions)) {
    if (!(k in defaults.regions) || !Array.isArray(r) || r.length !== 4 || r.some(v => !Number.isFinite(v) || v < 0 || v > 1) || r[0] >= r[2] || r[1] >= r[3])
      throw new Error(`Invalid normalized region: ${k}`);
  }
  for (const k of ["paperDistance", "whiteThreshold", "inkThreshold", "whiteRatio", "intrusionThreshold"]) {
    const max = k === "paperDistance" ? 765 : k === "whiteThreshold" ? 255 : 1;
    if (!Number.isFinite(cfg[k]) || cfg[k] < 0 || cfg[k] > max) throw new Error(`Invalid threshold: ${k}`);
  }
  return cfg;
}

function fmtSec(sec) {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, "0");
  return `${String(m).padStart(2, "0")}:${s}`;
}

function loadWords(transcriptPath) {
  if (!transcriptPath) return [];
  const rawJson = fs
    .readFileSync(transcriptPath, "utf8")
    .replace(/\bNaN\b/g, "null")
    .replace(/\b-?Infinity\b/g, "null");
  const data = JSON.parse(rawJson);
  const words = [];
  for (const seg of data.segments || []) {
    for (const w of seg.words || []) {
      words.push({
        word: String(w.word || "").trim(),
        start: Number(w.start || 0),
        end: Number(w.end || 0),
      });
    }
  }
  return words;
}

function speechInRange(words, startSec, endSec) {
  const hit = words
    .filter((w) => w.end >= startSec - 0.1 && w.start <= endSec + 0.1)
    .map((w) => w.word)
    .join("");
  return hit || "(静音/气口)";
}

function getDuration(videoPath) {
  const out = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      videoPath,
    ],
    { encoding: "utf8" }
  ).trim();
  const duration = Number(out);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("Invalid video duration");
  return duration;
}

function analyzeFrames(videoPath, words, durationSec) {
  const W = 108;
  const H = 192;
  const FPS = 2; // 每 0.5s 一帧
  const raw = execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-i",
      videoPath,
      "-vf",
      `fps=${FPS},scale=${W}:${H}`,
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "-",
    ],
    { maxBuffer: Math.max(64 * 1024 * 1024, Math.ceil(durationSec * 2 + 2) * W * H * 3) }
  );

  const frameSize = W * H * 3;
  const numFrames = Math.floor(raw.length / frameSize);
  const samples = [];

  // 冷纸渐变背景参考色：顶部 #F5F8FA (245,248,250) -> 底部 #EBEEF2 (235,238,242)
  function isNonPaper(r, g, b, y) {
    const t = y / (H - 1);
    const [br, bg, bb] = config.backgroundTop.map((v, i) => v + (config.backgroundBottom[i] - v) * t);
    const dist = Math.abs(r - br) + Math.abs(g - bg) + Math.abs(b - bb);
    return dist > config.paperDistance;
  }

  // 忽略纯白卡片外壳底色，检测真正有“字/图/线/色块”的信息像素
  function isInkOrMedia(r, g, b, y) {
    if (!isNonPaper(r, g, b, y)) return false;
    // 纯白卡片底色约 (255,255,255)
    if (r > 246 && g > 246 && b > 246) return false;
    return true;
  }

  for (let f = 0; f < numFrames; f++) {
    const base = f * frameSize;
    const sec = f / FPS;

    const regionRatio = (y0, y1, x0, x1, fn) => {
      let hit = 0;
      let total = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const idx = base + (y * W + x) * 3;
          if (fn(raw[idx], raw[idx + 1], raw[idx + 2], y)) hit++;
          total++;
        }
      }
      return total ? hit / total : 0;
    };

    const ratio = (name, fn = isInkOrMedia) => {
      const [x0, y0, x1, y1] = config.regions[name];
      return regionRatio(Math.floor(y0 * H), Math.ceil(y1 * H), Math.floor(x0 * W), Math.ceil(x1 * W), fn);
    };
    const topForbidden = ratio("top");
    const subForbidden = ratio("subtitle");
    const footerForbidden = ratio("footer");
    const stageInk = ratio("stage");
    const lowerStageInk = ratio("lower");
    const midCoreInk = ratio("midCore");
    const lowerStageWhite = ratio("lower", (r, g, b) => Math.min(r, g, b) > config.whiteThreshold);

    // 计算正文舞台有效墨水像素的横向质心（0..1），检测整体明显偏左/偏右失衡
    const [sx0, sy0, sx1, sy1] = config.regions.stage;
    let sumX = 0;
    let countInk = 0;
    for (let y = Math.floor(sy0 * H); y < Math.ceil(sy1 * H); y++) {
      for (let x = Math.floor(sx0 * W); x < Math.ceil(sx1 * W); x++) {
        const idx = base + (y * W + x) * 3;
        if (isInkOrMedia(raw[idx], raw[idx + 1], raw[idx + 2], y)) {
          sumX += (x + 0.5) / W;
          countInk++;
        }
      }
    }
    const centerXNorm = countInk > 0 ? sumX / countInk : 0.5;

    samples.push({
      sec,
      topForbidden,
      subForbidden,
      footerForbidden,
      stageInk,
      lowerStageInk,
      midCoreInk,
      lowerStageWhite,
      centerXNorm,
    });
  }

  // 聚合连续区间
  function findRuns(predicate, minFrames) {
    const runs = [];
    let startIdx = -1;
    for (let i = 0; i <= samples.length; i++) {
      const ok = i < samples.length && predicate(samples[i]);
      if (ok && startIdx === -1) startIdx = i;
      if (!ok && startIdx !== -1) {
        const len = i - startIdx;
        if (len >= minFrames && Math.min(durationSec, samples[i - 1].sec + 0.5) - samples[startIdx].sec >= minFrames / FPS) {
          const s0 = samples[startIdx].sec;
          const s1 = Math.min(durationSec, samples[i - 1].sec + 0.5);
          runs.push({
            startSec: s0,
            endSec: s1,
            durationSec: Number((s1 - s0).toFixed(1)),
            speech: speechInRange(words, s0, s1),
          });
        }
        startIdx = -1;
      }
    }
    return runs;
  }

  // 1. 下半舞台大留白（同时监测 midCore 中段核心视觉带，防止一根底部装饰细线骗过留白检测）
  const maxSec = durationSec;
  const blankLowerRuns = findRuns(
    (s) => (s.lowerStageInk < config.inkThreshold && s.stageInk < 0.055) || (s.midCoreInk < 0.01 && s.stageInk < 0.04),
    4 // >= 2.0s
  );

  // 1b. 水平视觉重心严重偏离（内容全挤在左侧或右侧，偏离画布中轴 > 8.5% 且持续 >= 2.0s）
  const horizontalBiasRuns = findRuns(
    (s) => s.stageInk >= 0.025 && Math.abs(s.centerXNorm - 0.5) > 0.085,
    4 // >= 2.0s
  );

  // 2. 空心白框（下半舞台大量纯白卡片底色，但几乎没有文字/图形）
  const emptyCardRuns = findRuns(
    (s) => s.lowerStageWhite > config.whiteRatio && s.lowerStageInk < config.inkThreshold,
    3 // >= 1.5s
  );

  // 3. 顶部后期叠加标题禁区 (y=0..220) 闯入
  const topIntrusionRuns = findRuns((s) => s.topForbidden > config.intrusionThreshold, 1);

  // 4. 底部后期叠加字幕禁区 (y=1450..1550) 闯入
  const subIntrusionRuns = findRuns((s) => s.subForbidden > config.intrusionThreshold, 1);

  const footerIntrusionRuns = findRuns(s => s.footerForbidden > config.intrusionThreshold, 1);
  if (!numFrames) throw new Error("No video frames decoded");
  return {
    footerIntrusionRuns,
    numFrames,
    durationSec: maxSec,
    blankLowerRuns,
    horizontalBiasRuns,
    emptyCardRuns,
    topIntrusionRuns,
    subIntrusionRuns,
  };
}

function auditSceneCode(scenePath, durationSec = 0) {
  if (!scenePath) return {shortReveals: [], sceneOverlaps: [], finalFadeIssue: null, staticSplitRisks: [], rushedRevealRisks: [], coverage: "not-scanned", scenes: 0, reveals: 0};
  const code = fs.readFileSync(scenePath, "utf8").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const literal = (tag, name) => {
    const hit = tag.match(new RegExp(`\\b${name}\\s*=\\s*\\{\\s*([0-9]+(?:\\.[0-9]+)?)\\s*\\}`));
    return hit ? Number(hit[1]) : undefined;
  };
  const shortReveals = [];
  const parsedScenes = [];
  const blocks = [...code.matchAll(/<SmoothScene\b([^>]*?)>([\s\S]*?)<\/SmoothScene>/g)];
  let scenes = 0, reveals = 0, unsupported = 0;
  for (const [index, m] of blocks.entries()) {
    const fromSec = literal(m[1], "fromSec"), toSec = literal(m[1], "toSec");
    if (fromSec === undefined || toSec === undefined || toSec <= fromSec) { unsupported++; continue; }
    // exitSec is the duration prop for this component convention. Other implementations need manual review.
    const hasFade = /\bexitSec\s*=/.test(m[1]);
    const fade = hasFade ? literal(m[1], "exitSec") : 0.35;
    if (fade === undefined) { unsupported++; continue; }
    scenes++;
    parsedScenes.push({sceneIndex: index + 1, fromSec, toSec, exitSec: fade});
    for (const r of m[2].matchAll(/<WordSyncReveal\b([^>]*?)>/g)) {
      const atSec = literal(r[1], "atSec");
      if (atSec === undefined) { unsupported++; continue; }
      reveals++;
      const dwell = toSec - fade - Math.max(atSec, fromSec);
      if (dwell < 1.2 - 1e-9) shortReveals.push({sceneIndex: index + 1, fromSec, toSec, atSec, effectiveDwellSec: Number(dwell.toFixed(3))});
    }
  }
  parsedScenes.sort((a, b) => a.fromSec - b.fromSec);
  const sceneOverlaps = [];
  for (let i = 1; i < parsedScenes.length; i++) {
    const prev = parsedScenes[i - 1], curr = parsedScenes[i];
    const overlap = prev.toSec - curr.fromSec;
    if (overlap > 0.02) {
      sceneOverlaps.push({
        prevIndex: prev.sceneIndex,
        currIndex: curr.sceneIndex,
        prevToSec: prev.toSec,
        currFromSec: curr.fromSec,
        overlapSec: Number(overlap.toFixed(2)),
      });
    }
  }
  let finalFadeIssue = null;
  if (parsedScenes.length > 0 && durationSec > 0) {
    const last = parsedScenes[parsedScenes.length - 1];
    const fadeStart = last.toSec - last.exitSec;
    if (fadeStart < durationSec - 0.15) {
      finalFadeIssue = {
        sceneIndex: last.sceneIndex,
        toSec: last.toSec,
        exitSec: last.exitSec,
        fadeStartSec: Number(fadeStart.toFixed(2)),
        durationSec: Number(durationSec.toFixed(2)),
      };
    }
  }
  // 检查静态双栏容器内嵌延迟 WordSyncReveal（易导致单侧预留白洞，应改用 SoloToSplit）
  const staticSplitRisks = [];
  const splitRe = /gridTemplateColumns\s*:\s*["']1fr\s+1fr["']|display\s*:\s*["']flex["'][\s\S]{0,120}gap\s*:/g;
  for (const sm of code.matchAll(splitRe)) {
    const windowCode = code.slice(sm.index, sm.index + 900);
    const revMatches = [...windowCode.matchAll(/<WordSyncReveal\b[^>]*>/g)];
    if (revMatches.length >= 2) {
      const lineNo = code.slice(0, sm.index).split("\n").length;
      staticSplitRisks.push({line: lineNo, revealCount: revMatches.length});
    }
  }
  // 检查过急生硬动效（SmoothScene enterSec < 0.30 或 WordSyncReveal durationSec < 0.45）
  const rushedRevealRisks = [];
  for (const sm of code.matchAll(/<SmoothScene\b([^>]*?)>/g)) {
    const enterSec = literal(sm[1], "enterSec");
    if (enterSec !== undefined && enterSec < 0.3) {
      const lineNo = code.slice(0, sm.index).split("\n").length;
      rushedRevealRisks.push({line: lineNo, kind: "SmoothScene.enterSec", value: enterSec});
    }
  }
  for (const rm of code.matchAll(/<WordSyncReveal\b([^>]*?)>/g)) {
    const dur = literal(rm[1], "durationSec");
    if (dur !== undefined && dur < 0.45) {
      const lineNo = code.slice(0, rm.index).split("\n").length;
      rushedRevealRisks.push({line: lineNo, kind: "WordSyncReveal.durationSec", value: dur});
    }
  }
  // 2026-12-22 新增四项高频复发顽疾静态拦截：
  // 1) 卡片预设固定 minHeight>=260 易造成下方大片空白等语音拉齐（应改用 SoftGrow 动态长高）
  // 2) sec < X ? 三元硬切无平滑过渡
  // 3) JSX 文案中数字带千位逗号（如 28,205 应写 28205）
  // 4) SafeAvatar 漏传 returnAtSec 导致片尾头像未回中放大
  const polishRisks = [];
  for (const mh of code.matchAll(/\bminHeight\s*:\s*(\d+)/g)) {
    if (Number(mh[1]) >= 260) {
      polishRisks.push({line: code.slice(0, mh.index).split("\n").length, kind: "fixed-minHeight", detail: `minHeight:${mh[1]}（易撑出空心大白框，改用随口播逐行长高 SoftGrow）`});
    }
  }
  for (const hc of code.matchAll(/\b(?:sec|frame)\s*<\s*\d+(?:\.\d+)?\s*\?/g)) {
    polishRisks.push({line: code.slice(0, hc.index).split("\n").length, kind: "hard-cut-ternary", detail: `${hc[0]}（硬切无过渡，改用 opacity/translateY 平滑退场）`});
  }
  for (const cm of code.matchAll(/>[^<{]*\b(\d{1,3},\d{3}(?:,\d{3})*)\b[^<}]*</g)) {
    polishRisks.push({line: code.slice(0, cm.index).split("\n").length, kind: "thousands-comma", detail: `数字 "${cm[1]}" 带千位逗号（中文短视频请去掉逗号直接写数字）`});
  }
  const avatarTag = code.match(/<SafeAvatar\b([^>]*?)>/);
  if (avatarTag && !/\breturnAtSec\s*=/.test(avatarTag[1])) {
    polishRisks.push({line: code.slice(0, avatarTag.index).split("\n").length, kind: "missing-returnAtSec", detail: `SafeAvatar 未传 returnAtSec（片尾头像应平滑回中放大）`});
  }
  if (avatarTag && !/\benvelope\s*=/.test(avatarTag[1])) {
    polishRisks.push({line: code.slice(0, avatarTag.index).split("\n").length, kind: "missing-avatar-envelope", detail: `SafeAvatar 未传真实音频包络 envelope（会导致全片头像光环与片尾声波柱静止无呼吸感）`});
  }
  for (const ye of code.matchAll(/\b(20\d{2}E)\b/g)) {
    polishRisks.push({line: code.slice(0, ye.index).split("\n").length, kind: "year-estimate-suffix", detail: `年份带金融缩写 "${ye[1]}"（普通观众易困惑，请直接写纯年份数字如 2027/2028）`});
  }
  for (const st of code.matchAll(/>([^<>{}\n]*[\u4e00-\u9fa5][^<>{}\n]*)<\//g)) {
    const rawText = st[1].trim();
    const zhCount = (rawText.match(/[\u4e00-\u9fa5]/g) || []).length;
    if (zhCount >= 18 && !/^来源[:：]/.test(rawText) && !/研究中心|测算|统计|截至/.test(rawText)) {
      polishRisks.push({line: code.slice(0, st.index).split("\n").length, kind: "subtitle-duplication-text", detail: `单条画面文案长达 ${zhCount} 字（"${rawText.slice(0, 18)}…"），疑似“动效变动态字幕”，请改用 SVG/手绘图形 + 4–12 字核心数据锚点`});
    }
  }
  for (const db of code.matchAll(/\bborder(?:Top|Bottom)?\s*:\s*[^,\n}]*\bdouble\b/g)) {
    polishRisks.push({line: code.slice(0, db.index).split("\n").length, kind: "double-border-style", detail: `使用了廉价 double 双横线修饰（请改用柔和微投影悬浮轻卡片 + 细竖线）`});
  }
  for (const ij of code.matchAll(/>[^<\n{}]{1,24}<WordSyncReveal\b/g)) {
    polishRisks.push({line: code.slice(0, ij.index).split("\n").length, kind: "inline-reveal-jump", detail: `同行内联 <WordSyncReveal> 会在触发帧突增 DOM 引发居中文字水平硬跳（请改用 absolute + translateX 连续缓动展开）`});
  }
  // 2026-12-24 新增：幕内子层同位交叉淡出/淡入拖影检测 + 收集全片转场时间点（供四连拍密集核查）
  const sublayerGhostRisks = [];
  const transitionSet = new Set();
  for (const sc of parsedScenes) {
    if (sc.fromSec > 0.2) transitionSet.add(Number(sc.fromSec.toFixed(2)));
    if (sc.toSec < (durationSec || 9999) - 0.5) transitionSet.add(Number(sc.toSec.toFixed(2)));
  }
  const enterTimes = [];
  for (const em of code.matchAll(/\b(?:atSec|leftAtSec|rightAtSec|at)\s*=\s*\{\s*([0-9]+(?:\.[0-9]+)?)\s*\}/g)) {
    const t = Number(em[1]);
    enterTimes.push({t, line: code.slice(0, em.index).split("\n").length});
    if (/leftAtSec|rightAtSec/.test(em[0])) transitionSet.add(Number(t.toFixed(2)));
  }
  for (const fm of code.matchAll(/opacity\s*:\s*1\s*-\s*(?:p|easeProgress)\(\s*(?:frame\s*,\s*)?([0-9]+(?:\.[0-9]+)?)(?:\s*,\s*([0-9]+(?:\.[0-9]+)?))?/g)) {
    const fadeAt = Number(fm[1]);
    const fadeDur = fm[2] ? Number(fm[2]) : 0.58;
    const lineNo = code.slice(0, fm.index).split("\n").length;
    transitionSet.add(Number(fadeAt.toFixed(2)));
    const colliding = enterTimes.find((e) => Math.abs(e.t - fadeAt) < 0.15 && fadeDur >= 0.45 && e.line !== lineNo);
    if (colliding) {
      sublayerGhostRisks.push({
        line: lineNo,
        fadeAtSec: fadeAt,
        fadeDurSec: fadeDur,
        enterAtSec: colliding.t,
        enterLine: colliding.line,
      });
    }
  }
  const transitionPoints = [...transitionSet].filter((t) => t >= 0.2 && (!durationSec || t <= durationSec - 0.2)).sort((a, b) => a - b);
  const totalScenes = (code.match(/<SmoothScene\b/g) || []).length;
  const totalReveals = (code.match(/<WordSyncReveal\b/g) || []).length;
  return {shortReveals, sceneOverlaps, finalFadeIssue, staticSplitRisks, rushedRevealRisks, polishRisks, sublayerGhostRisks, transitionPoints, scenes, reveals, unsupported,
    coverage: scenes && reveals && !unsupported && totalScenes === scenes && totalReveals === reveals ? "literal-only" : "incomplete"};
}

function generateTransitionSheets(videoPath, outDir, durationSec, transitionPoints) {
  if (!transitionPoints || transitionPoints.length === 0) return [];
  const trDir = path.join(outDir, "transitions");
  fs.mkdirSync(trDir, { recursive: true });
  const offsets = [-0.15, 0, 0.15, 0.35];
  const sheets = [];
  // 每张转场体检图最多放 5 个切换点（每行 4 连拍，共 4x5）
  const perSheet = 5;
  for (let s = 0; s < transitionPoints.length; s += perSheet) {
    const group = transitionPoints.slice(s, s + perSheet);
    const frameFiles = [];
    for (let gi = 0; gi < group.length; gi++) {
      const center = group[gi];
      for (let oi = 0; oi < offsets.length; oi++) {
        const ts = Math.max(0, Math.min(durationSec - 0.05, center + offsets[oi]));
        const fPath = path.join(trDir, `tmp_${s}_${gi}_${oi}.png`);
        execFileSync("ffmpeg", [
          "-v", "error", "-y", "-ss", ts.toFixed(3), "-i", videoPath,
          "-vf", "scale=270:480", "-frames:v", "1", fPath,
        ]);
        frameFiles.push(fPath);
      }
    }
    const outFile = path.join(trDir, `transition_sheet_${Math.floor(s / perSheet) + 1}.png`);
    const rows = group.length;
    const inputs = frameFiles.flatMap((f) => ["-i", f]);
    const filter = frameFiles.map((_, idx) => `[${idx}:v]`).join("") + `concat=n=${frameFiles.length}:v=1:a=0,tile=4x${rows}:margin=6:padding=6:color=0xC81E3A`;
    execFileSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", filter, "-frames:v", "1", outFile]);
    for (const f of frameFiles) fs.unlinkSync(f);
    sheets.push({ file: outFile, points: group });
  }
  return sheets;
}

function generateStoryboards(videoPath, outDir, durationSec) {
  const sbDir = path.join(outDir, "storyboards");
  fs.mkdirSync(sbDir, { recursive: true });
  const chunkSec = 20; // 每张故事板 20 秒 (4x5 网格, 1fps)
  const sheets = [];
  const totalChunks = Math.ceil(durationSec / chunkSec);

  for (let c = 0; c < totalChunks; c++) {
    const ss = c * chunkSec;
    const t = Math.min(chunkSec, Math.max(1, durationSec - ss));
    const outFile = path.join(sbDir, `storyboard_${c + 1}_${String(ss).padStart(2, "0")}s.png`);
    // 使用 tile 网格拼接 1fps 故事板（每格 270x480，4x5 = 20 秒）
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-y",
      "-ss",
      String(ss),
      "-t",
      String(t),
      "-i",
      videoPath,
      "-vf",
      "fps=1,scale=270:480,tile=4x5:margin=6:padding=6:color=0xDCE2E8",
      "-frames:v",
      "1",
      outFile,
    ]);
    sheets.push(outFile);
  }
  return sheets;
}

function main() {
  const args = parseArgs(process.argv);
  if (args.help || !args.video || !args.out) {
    console.error("Usage: node scripts/qa-audit.mjs --video <mp4> --out <dir> [--transcript <json>] [--scene <tsx>] [--config <json>]");
    process.exit(args.help ? 0 : 2);
  }
  config = loadConfig(args.config);
  fs.mkdirSync(args.out, { recursive: true });

  const words = loadWords(args.transcript);
  const durationSec = getDuration(args.video);
  const visual = analyzeFrames(args.video, words, durationSec);
  const codeAudit = auditSceneCode(args.scene, durationSec);
  const sheets = generateStoryboards(args.video, args.out, durationSec);
  const transitionSheets = generateTransitionSheets(args.video, args.out, durationSec, codeAudit.transitionPoints || []);

  const lines = [
    `# 视频节奏与留白自动体检报告`,
    ``,
    `- **视频文件**：\`${args.video}\``,
    `- **视频时长**：\`${durationSec.toFixed(2)}s\`（每 0.5s 采样，共分析 \`${visual.numFrames}\` 帧）`,
    ``,
    `- 像素扫描为启发式候选，非语义判定；安全区采用归一化配置，采样间隙碰撞需人工查中点帧。`,
    `- 源码覆盖：${codeAudit.coverage}；场景 ${codeAudit.scenes}；入场 ${codeAudit.reveals}。仅支持字面量时间与上述组件约定，其他组件、嵌套退场和动态表达式须人工核算。`,
    `- 最短可读停留标准 ≥1.2s；这里只扣场景淡出，入场耗时、子层退场还需人工扣除。`,
    `- 自动结果不代表交付通过：仍须审阅所有 1fps 故事板与移位中点帧；未解决告警不得交付。`,
    ``,
    `## 一、核心体检结论`,
    `- **落款预留区闯入**：${visual.footerIntrusionRuns.length} 处`,
    `- **下半舞台/中段核心大留白（连续 ≥ 2.0s 无实质图形/文字）**：${visual.blankLowerRuns.length === 0 ? "✅ 未发现候选" : `⚠️ 发现 ${visual.blankLowerRuns.length} 处`}`,
    `- **水平视觉重心严重偏离（整体偏左/偏右 > 8.5% 持续 ≥ 2.0s）**：${(visual.horizontalBiasRuns || []).length === 0 ? "✅ 未发现候选" : `⚠️ 发现 ${visual.horizontalBiasRuns.length} 处`}`,
    `- **空心大白框傻等（连续 ≥ 1.5s 仅白框无内容）**：${visual.emptyCardRuns.length === 0 ? "✅ 未发现候选" : `⚠️ 发现 ${visual.emptyCardRuns.length} 处`}`,
    `- **顶部预留区（配置 regions.top） 闯入**：${visual.topIntrusionRuns.length === 0 ? "✅ 未发现候选" : `❌ 发现 ${visual.topIntrusionRuns.length} 处`}`,
    `- **字幕预留区（配置 regions.subtitle） 闯入**：${visual.subIntrusionRuns.length === 0 ? "✅ 未发现候选" : `❌ 发现 ${visual.subIntrusionRuns.length} 处`}`,
    `- **源码短停留风险（有效停留 < 1.2s）**：${codeAudit.shortReveals.length === 0 ? (codeAudit.coverage === "literal-only" ? "✅ 已支持字面量扫描未发现候选" : "⚠️ 未完整扫描，须人工核算") : `⚠️ 发现 ${codeAudit.shortReveals.length} 处`}`,
    `- **相邻场景时间重叠残影（prev.toSec > next.fromSec）**：${codeAudit.sceneOverlaps.length === 0 ? "✅ 未发现候选" : `❌ 发现 ${codeAudit.sceneOverlaps.length} 处`}`,
    `- **终帧提前渐隐风险（最后一幕未覆盖至片尾）**：${!codeAudit.finalFadeIssue ? "✅ 未发现候选" : `❌ 发现 1 处（${codeAudit.finalFadeIssue.fadeStartSec}s 起开始淡出）`}`,
    `- **静态双栏预留白洞风险（建议改用 SoloToSplit）**：${(codeAudit.staticSplitRisks || []).length === 0 ? "✅ 未发现候选" : `⚠️ 发现 ${codeAudit.staticSplitRisks.length} 处`}`,
    `- **过急生硬入场风险（enterSec<0.30s 或 durationSec<0.45s）**：${(codeAudit.rushedRevealRisks || []).length === 0 ? "✅ 未发现候选" : `⚠️ 发现 ${codeAudit.rushedRevealRisks.length} 处`}`,
    `- **高频细节顽疾（固定minHeight空框 / 硬切 / 千位逗号 / 漏片尾回中）**：${(codeAudit.polishRisks || []).length === 0 ? "✅ 未发现候选" : `⚠️ 发现 ${codeAudit.polishRisks.length} 处`}`,
    `- **幕内子层同位交叉拖影风险（旧层淡出与新层同秒入场重叠）**：${(codeAudit.sublayerGhostRisks || []).length === 0 ? "✅ 未发现候选" : `⚠️ 发现 ${codeAudit.sublayerGhostRisks.length} 处`}`,
    ``,
  ];

  if (visual.blankLowerRuns.length > 0) {
    lines.push(`## 二、下半舞台大留白明细`);
    for (const r of visual.blankLowerRuns) {
      lines.push(`- \`${fmtSec(r.startSec)} – ${fmtSec(r.endSec)}\`（持续 **${r.durationSec}s**）｜口播：${r.speech}`);
    }
    lines.push(``);
  }

  if ((visual.horizontalBiasRuns || []).length > 0) {
    lines.push(`## 二之二、水平视觉重心偏离明细`);
    for (const r of visual.horizontalBiasRuns) {
      lines.push(`- \`${fmtSec(r.startSec)} – ${fmtSec(r.endSec)}\`（持续 **${r.durationSec}s**）｜口播：${r.speech}（请检查是否因 flex-start 靠左堆砌导致右侧出血位过宽）`);
    }
    lines.push(``);
  }

  if (visual.emptyCardRuns.length > 0) {
    lines.push(`## 三、空心白框傻等明细`);
    for (const r of visual.emptyCardRuns) {
      lines.push(`- \`${fmtSec(r.startSec)} – ${fmtSec(r.endSec)}\`（持续 **${r.durationSec}s**）｜口播：${r.speech}`);
    }
    lines.push(``);
  }

  if (visual.topIntrusionRuns.length > 0 || visual.subIntrusionRuns.length > 0 || visual.footerIntrusionRuns.length > 0) {
    lines.push(`## 四、安全区闯入明细`);
    for (const r of visual.topIntrusionRuns) {
      lines.push(`- [顶部禁区] \`${fmtSec(r.startSec)} – ${fmtSec(r.endSec)}\`｜口播：${r.speech}`);
    }
    for (const r of visual.subIntrusionRuns) {
      lines.push(`- [底部字幕区] \`${fmtSec(r.startSec)} – ${fmtSec(r.endSec)}\`｜口播：${r.speech}`);
    }
    for (const r of visual.footerIntrusionRuns) lines.push(`- [落款预留区] ${fmtSec(r.startSec)} – ${fmtSec(r.endSec)}`);
    lines.push(``);
  }

  if (codeAudit.shortReveals.length > 0) {
    lines.push(`## 五、源码短停留风险明细`);
    for (const r of codeAudit.shortReveals) {
      lines.push(`- Scene #${r.sceneIndex} (\`${r.fromSec}s–${r.toSec}s\`): \`atSec=${r.atSec}s\`，扣除淡出仅停留 **${r.effectiveDwellSec}s**`);
    }
    lines.push(``);
  }

  if (codeAudit.sceneOverlaps.length > 0 || codeAudit.finalFadeIssue) {
    lines.push(`## 五之二、切镜残影与终帧渐隐明细`);
    for (const o of codeAudit.sceneOverlaps) {
      lines.push(`- [切镜重叠残影] Scene #${o.prevIndex} (\`toSec=${o.prevToSec}s\`) 与 Scene #${o.currIndex} (\`fromSec=${o.currFromSec}s\`) 重叠 **${o.overlapSec}s**`);
    }
    if (codeAudit.finalFadeIssue) {
      const f = codeAudit.finalFadeIssue;
      lines.push(`- [终帧渐隐] 最后一幕 Scene #${f.sceneIndex} (\`toSec=${f.toSec}s, exitSec=${f.exitSec}s\`) 于 \`${f.fadeStartSec}s\` 提前淡出（片长 \`${f.durationSec}s\`）`);
    }
    lines.push(``);
  }

  if ((codeAudit.staticSplitRisks || []).length > 0) {
    lines.push(`## 五之三、静态双栏预留白洞风险明细`);
    for (const s of codeAudit.staticSplitRisks) {
      lines.push(`- 源码第 \`L${s.line}\` 行附近静态双栏容器内嵌套了 ${s.revealCount} 个 \`WordSyncReveal\`，易造成右栏空等，建议改用 \`<SoloToSplit>\``);
    }
    lines.push(``);
  }

  if ((codeAudit.polishRisks || []).length > 0) {
    lines.push(`## 五之四、高频细节顽疾明细`);
    for (const p of codeAudit.polishRisks) {
      lines.push(`- 源码第 \`L${p.line}\` 行 [${p.kind}]：${p.detail}`);
    }
    lines.push(``);
  }

  if ((codeAudit.sublayerGhostRisks || []).length > 0) {
    lines.push(`## 五之五、幕内子层同位交叉拖影风险明细`);
    for (const g of codeAudit.sublayerGhostRisks) {
      lines.push(`- 源码第 \`L${g.line}\` 行：旧层于 \`${g.fadeAtSec}s\` 开始淡出（耗时 \`${g.fadeDurSec}s\`），与第 \`L${g.enterLine}\` 行 \`${g.enterAtSec}s\` 新层入场同位交叠，建议旧层提前 \`0.25s\` 退完后再进新层`);
    }
    lines.push(``);
  }

  lines.push(`## 六、1fps 故事板长图`);
  for (const s of sheets) {
    lines.push(`- \`${s}\``);
  }
  if (transitionSheets.length > 0) {
    lines.push(``);
    lines.push(`## 六之二、转场四连拍密集体检图（每切换点 -0.15s / 0s / +0.15s / +0.35s）`);
    for (const ts of transitionSheets) {
      lines.push(`- \`${ts.file}\`（覆盖切换点：${ts.points.map((p) => `${p}s`).join(", ")}）`);
    }
  }

  const reportPath = path.join(args.out, "audit_report.md");
  fs.writeFileSync(reportPath, lines.join("\n") + "\n", "utf8");
  fs.writeFileSync(path.join(args.out, "audit_report.json"), JSON.stringify({durationSec, config, visual, codeAudit, sheets, transitionSheets}, null, 2) + "\n");
  console.log(lines.join("\n"));
  const risks = [visual.blankLowerRuns, visual.emptyCardRuns, visual.topIntrusionRuns, visual.subIntrusionRuns, visual.footerIntrusionRuns, codeAudit.shortReveals, codeAudit.sceneOverlaps].reduce((n, r) => n + r.length, 0) + (codeAudit.finalFadeIssue ? 1 : 0);
  process.exitCode = risks ? 1 : codeAudit.coverage !== "literal-only" ? 2 : 0;
}

try { main(); } catch (error) { console.error(`QA audit failed: ${error.message}`); process.exitCode = 2; }
