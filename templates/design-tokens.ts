import type React from "react";
import { Easing, interpolate } from "remotion";

/**
 * News Motion Director · 极简财经报刊视觉规范常量
 * 默认画幅：1080 × 1920（9:16 竖屏），30 fps
 */
export const VIDEO_DEFAULTS = {
  width: 1080,
  height: 1920,
  fps: 30,
  fontFamily: "AlibabaPuHuiTi, Noto Sans SC, sans-serif",
} as const;

export const EDITORIAL_COLORS = {
  bgPaperTop: "#F5F8FA",
  bgPaperMid: "#F1F4F7",
  bgPaperBottom: "#EBEEF2",
  bgCard: "#FFFFFF",
  bgSubtle: "#EAEFF3",
  border: "#DCE2E8",
  borderStrong: "#C8D2DC",
  ink: "#152536",
  inkSecondary: "#4A5C6E",
  inkMuted: "#738496",
  crimson: "#C81E3A",
  crimsonSoft: "#FDF2F4",
  crimsonBorder: "#F5C2CB",
  amber: "#D97706",
  amberSoft: "#FEF6E7",
  highlighter: "#F59E0B",
  navy: "#163A5F",
  navySoft: "#EEF4FA",
  navyBorder: "#BDD4EA",
  emerald: "#059669",
  emeraldSoft: "#ECFDF5",
  emeraldBorder: "#A7F3D0",
} as const;

/** 通栏数据展示舞台 */
export const OPEN_STAGE_STYLE: React.CSSProperties = {
  position: "absolute",
  top: 275,
  left: 56,
  right: 56,
  bottom: 130,
  display: "flex",
  flexDirection: "column",
  fontFamily: VIDEO_DEFAULTS.fontFamily,
};

/** 光学黄金重心舞台（适配 9:16 手机端与底部平台 UI 避让） */
export const OPTICAL_CENTER_STAGE_STYLE: React.CSSProperties = {
  position: "absolute",
  top: 275,
  left: 56,
  right: 56,
  bottom: 350,
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  fontFamily: VIDEO_DEFAULTS.fontFamily,
};

/** 通用平滑缓动（0 -> 1） */
export const smoothProgress = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, end], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
