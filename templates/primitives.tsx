import React from "react";
import {
  Easing,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { EDITORIAL_COLORS, smoothProgress } from "./design-tokens";

/** 1. 亮黄手绘 SVG 下划线（每屏最多使用 1 处） */
export const HandDrawnUnderline: React.FC<{
  width: number;
  startFrame: number;
  durationFrames?: number;
  color?: string;
  strokeWidth?: number;
}> = ({
  width,
  startFrame,
  durationFrames = 14,
  color = EDITORIAL_COLORS.highlighter,
  strokeWidth = 7,
}) => {
  const frame = useCurrentFrame();
  const progress = interpolate(
    frame,
    [startFrame, startFrame + durationFrames],
    [0, 1],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    }
  );
  const pathLen = width + 40;
  return (
    <svg
      width={width}
      height={20}
      viewBox={`0 0 ${width} 20`}
      style={{ display: "block", overflow: "visible" }}
    >
      <path
        d={`M 4 13 Q ${width * 0.35} 5, ${width * 0.65} 12 T ${width - 4} 9`}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={pathLen}
        strokeDashoffset={pathLen * (1 - progress)}
      />
    </svg>
  );
};

/** 2. 亮黄手绘 SVG 椭圆圈选 */
export const HandDrawnOval: React.FC<{
  width: number;
  height: number;
  startFrame: number;
  durationFrames?: number;
  color?: string;
  strokeWidth?: number;
}> = ({
  width,
  height,
  startFrame,
  durationFrames = 18,
  color = EDITORIAL_COLORS.highlighter,
  strokeWidth = 6,
}) => {
  const frame = useCurrentFrame();
  const progress = interpolate(
    frame,
    [startFrame, startFrame + durationFrames],
    [0, 1],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    }
  );
  const rx = width / 2 - 8;
  const ry = height / 2 - 8;
  const cx = width / 2;
  const cy = height / 2;
  const perimeter =
    Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "visible",
      }}
    >
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx}
        ry={ry}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={perimeter}
        strokeDashoffset={perimeter * (1 - progress)}
        transform={`rotate(-1.5 ${cx} ${cy})`}
      />
    </svg>
  );
};

/** 3. 价格删除斜线（用于“挂牌价 → 砍掉金额”体感翻译） */
export const HandDrawnStrike: React.FC<{
  width: number;
  height: number;
  startFrame: number;
  durationFrames?: number;
  color?: string;
}> = ({
  width,
  height,
  startFrame,
  durationFrames = 10,
  color = EDITORIAL_COLORS.crimson,
}) => {
  const frame = useCurrentFrame();
  const progress = interpolate(
    frame,
    [startFrame, startFrame + durationFrames],
    [0, 1],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    }
  );
  const len = Math.hypot(width, height) + 20;
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "visible",
      }}
    >
      <path
        d={`M 6 ${height * 0.72} L ${width - 6} ${height * 0.25}`}
        fill="none"
        stroke={color}
        strokeWidth={8}
        strokeLinecap="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - progress)}
      />
    </svg>
  );
};

/** 4. 可选左上角圆形个人 IP 头像（传 null 则隐藏） */
export const OptionalPiPAvatar: React.FC<{
  src: string | null;
  isSpeaking?: boolean;
  size?: number;
  top?: number;
  left?: number;
}> = ({ src, isSpeaking = true, size = 148, top = 102, left = 56 }) => {
  const frame = useCurrentFrame();
  if (!src) return null;

  const pulse = isSpeaking ? 1 + Math.sin(frame * 0.35) * 0.04 : 1;
  const ringOpacity = isSpeaking
    ? 0.42 + Math.sin(frame * 0.35) * 0.22
    : 0.14;

  return (
    <div
      style={{
        position: "absolute",
        top,
        left,
        width: size,
        height: size,
        zIndex: 40,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: -9,
          borderRadius: "50%",
          border: `3px solid ${EDITORIAL_COLORS.amber}`,
          opacity: ringOpacity,
          scale: `${pulse}`,
        }}
      />
      <div
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          overflow: "hidden",
          border: "4px solid #FFFFFF",
          boxShadow: "0 10px 28px rgba(21, 37, 54, 0.18)",
          backgroundColor: EDITORIAL_COLORS.bgSubtle,
        }}
      >
        <Img
          src={src}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "50% 18%",
          }}
        />
      </div>
    </div>
  );
};

/** 5. 母版 03：极简红点横轴时间线 */
export const RedDotTimeline: React.FC<{
  nodes: Array<{
    label: string;
    value: string;
    startFrame: number;
    highlight?: boolean;
  }>;
  lineStartFrame: number;
  lineEndFrame: number;
}> = ({ nodes, lineStartFrame, lineEndFrame }) => {
  const frame = useCurrentFrame();
  const linePct = interpolate(frame, [lineStartFrame, lineEndFrame], [0, 100], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  return (
    <div style={{ position: "relative", padding: "0 36px" }}>
      <div
        style={{
          position: "absolute",
          top: 14,
          left: 60,
          right: 60,
          height: 4,
          backgroundColor: EDITORIAL_COLORS.borderStrong,
          borderRadius: 2,
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 14,
          left: 60,
          width: `calc((100% - 120px) * ${linePct / 100})`,
          height: 4,
          backgroundColor: EDITORIAL_COLORS.crimson,
          borderRadius: 2,
        }}
      />
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          position: "relative",
        }}
      >
        {nodes.map((n) => {
          const active = smoothProgress(frame, n.startFrame, n.startFrame + 16);
          return (
            <div
              key={n.label}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                width: 180,
                opacity: 0.3 + active * 0.7,
              }}
            >
              <div
                style={{
                  width: n.highlight ? 32 : 24,
                  height: n.highlight ? 32 : 24,
                  marginTop: n.highlight ? 0 : 4,
                  borderRadius: "50%",
                  backgroundColor:
                    active > 0.4
                      ? EDITORIAL_COLORS.crimson
                      : EDITORIAL_COLORS.borderStrong,
                  border: "4px solid #FFFFFF",
                  boxShadow: n.highlight
                    ? "0 0 0 6px rgba(200, 30, 58, 0.2)"
                    : "none",
                }}
              />
              <div
                style={{
                  fontSize: 28,
                  fontWeight: 800,
                  color: n.highlight
                    ? EDITORIAL_COLORS.crimson
                    : EDITORIAL_COLORS.inkSecondary,
                  marginTop: 20,
                }}
              >
                {n.label}
              </div>
              <div
                style={{
                  fontSize: n.highlight ? 44 : 34,
                  fontWeight: 900,
                  color: n.highlight
                    ? EDITORIAL_COLORS.crimson
                    : EDITORIAL_COLORS.ink,
                  marginTop: 8,
                }}
              >
                {n.value}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** 6. 母版 05：无白边雷达扫光 + 点按涟漪片区地图 */
export const RadarScanMap: React.FC<{
  imageSrc: string;
  height?: number;
  sourceLabel?: string;
  hotspots: Array<{
    label: string;
    x: string;
    y: string;
    startFrame: number;
  }>;
}> = ({ imageSrc, height = 785, sourceLabel, hotspots }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const dropIn = spring({ frame, fps, config: { damping: 16, stiffness: 150 } });
  const scanPct = interpolate(frame, [14, 92], [0, 100], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const scanBeamOpacity =
    smoothProgress(frame, 10, 20) * (1 - smoothProgress(frame, 88, 100));

  return (
    <div>
      <div
        style={{
          borderRadius: 20,
          overflow: "hidden",
          backgroundColor: "#FFFFFF",
          height,
          border: `1.5px solid ${EDITORIAL_COLORS.borderStrong}`,
          boxShadow: "0 18px 44px rgba(21, 37, 54, 0.08)",
          position: "relative",
          opacity: dropIn,
          translate: `0px ${(1 - dropIn) * -22}px`,
        }}
      >
        <Img
          src={imageSrc}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            filter: "grayscale(82%) brightness(0.88) opacity(0.55)",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            clipPath: `inset(0 ${100 - scanPct}% 0 0)`,
          }}
        >
          <Img
            src={imageSrc}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </div>
        {scanBeamOpacity > 0.01 && (
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${scanPct}%`,
              width: 6,
              marginLeft: -3,
              backgroundColor: EDITORIAL_COLORS.emerald,
              boxShadow:
                "0 0 26px 8px rgba(5, 150, 105, 0.45), -32px 0 38px 10px rgba(5, 150, 105, 0.18)",
              opacity: scanBeamOpacity,
              pointerEvents: "none",
            }}
          />
        )}
        {hotspots.map((h) => {
          const localF = frame - h.startFrame;
          if (localF < 0) return null;
          const pop = spring({
            frame: localF,
            fps,
            config: { damping: 12, stiffness: 180 },
          });
          const rippleScale = interpolate(localF, [0, 34], [0.5, 2.8], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.out(Easing.cubic),
          });
          const rippleAlpha = interpolate(localF, [0, 34], [0.85, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          return (
            <div
              key={h.label}
              style={{
                position: "absolute",
                left: h.x,
                top: h.y,
                pointerEvents: "none",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: -20,
                  top: -20,
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  border: `4px solid ${EDITORIAL_COLORS.emerald}`,
                  scale: `${rippleScale}`,
                  opacity: rippleAlpha,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: -9,
                  top: -9,
                  width: 18,
                  height: 18,
                  borderRadius: "50%",
                  backgroundColor: EDITORIAL_COLORS.emerald,
                  border: "3px solid #FFFFFF",
                  scale: `${pop}`,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: 14,
                  top: -22,
                  backgroundColor: "rgba(21, 37, 54, 0.92)",
                  color: "#FFFFFF",
                  padding: "6px 14px",
                  borderRadius: 10,
                  fontSize: 20,
                  fontWeight: 800,
                  whiteSpace: "nowrap",
                  opacity: pop,
                }}
              >
                {h.label}
              </div>
            </div>
          );
        })}
      </div>
      {sourceLabel && (
        <div
          style={{
            marginTop: 14,
            textAlign: "right",
            fontSize: 22,
            fontWeight: 600,
            color: EDITORIAL_COLORS.inkMuted,
          }}
        >
          {sourceLabel}
        </div>
      )}
    </div>
  );
};

/** 7. 母版 06A：双官方公告并排红框对比（政策/旧改/土拍专用） */
export const DualNoticeComparison: React.FC<{
  leftDate: string;
  leftMetric: string;
  leftSub: string;
  rightDate: string;
  rightMetric: string;
  rightSub: string;
  leftImgSrc: string;
  rightImgSrc: string;
  leftBox?: { top: string; left: string; width: string; height: string };
  rightBox?: { top: string; left: string; width: string; height: string };
}> = ({
  leftDate,
  leftMetric,
  leftSub,
  rightDate,
  rightMetric,
  rightSub,
  leftImgSrc,
  rightImgSrc,
  leftBox,
  rightBox,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const leftIn = spring({ frame, fps, config: { damping: 16, stiffness: 140 } });
  const rightIn = spring({
    frame: frame - 35,
    fps,
    config: { damping: 16, stiffness: 140 },
  });
  const box1 = smoothProgress(frame, 18, 32);
  const box2 = smoothProgress(frame, 55, 70);

  return (
    <div>
      {/* 顶部结论演进箭头 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 34,
        }}
      >
        <div style={{ flex: 1, opacity: leftIn }}>
          <div style={{ fontSize: 28, fontWeight: 700, color: EDITORIAL_COLORS.inkSecondary }}>
            {leftDate}
          </div>
          <div style={{ fontSize: 58, fontWeight: 900, color: EDITORIAL_COLORS.ink, marginTop: 4 }}>
            {leftMetric}
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: EDITORIAL_COLORS.inkMuted, marginTop: 6 }}>
            {leftSub}
          </div>
        </div>

        <div
          style={{
            fontSize: 44,
            fontWeight: 900,
            color: EDITORIAL_COLORS.crimson,
            padding: "0 20px",
            opacity: rightIn,
          }}
        >
          ➔
        </div>

        <div style={{ flex: 1, opacity: rightIn }}>
          <div style={{ fontSize: 28, fontWeight: 700, color: EDITORIAL_COLORS.inkSecondary }}>
            {rightDate}
          </div>
          <div style={{ fontSize: 58, fontWeight: 900, color: EDITORIAL_COLORS.crimson, marginTop: 4 }}>
            {rightMetric}
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: EDITORIAL_COLORS.inkMuted, marginTop: 6 }}>
            {rightSub}
          </div>
        </div>
      </div>

      {/* 双官方公告原件并排 + 红框圈核心条款 */}
      <div style={{ display: "flex", gap: 22 }}>
        <div
          style={{
            flex: 1,
            height: 760,
            borderRadius: 18,
            overflow: "hidden",
            backgroundColor: "#FFFFFF",
            border: `1.5px solid ${EDITORIAL_COLORS.border}`,
            boxShadow: "0 14px 36px rgba(21, 37, 54, 0.08)",
            position: "relative",
            opacity: leftIn,
          }}
        >
          <Img
            src={leftImgSrc}
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
          {leftBox && (
            <div
              style={{
                position: "absolute",
                ...leftBox,
                borderRadius: 10,
                border: `4px solid ${EDITORIAL_COLORS.crimson}`,
                backgroundColor: "rgba(200, 30, 58, 0.08)",
                opacity: box1,
              }}
            />
          )}
        </div>

        <div
          style={{
            flex: 1,
            height: 760,
            borderRadius: 18,
            overflow: "hidden",
            backgroundColor: "#FFFFFF",
            border: `1.5px solid ${EDITORIAL_COLORS.border}`,
            boxShadow: "0 14px 36px rgba(21, 37, 54, 0.08)",
            position: "relative",
            opacity: rightIn,
          }}
        >
          <Img
            src={rightImgSrc}
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
          {rightBox && (
            <div
              style={{
                position: "absolute",
                ...rightBox,
                borderRadius: 10,
                border: `4px solid ${EDITORIAL_COLORS.crimson}`,
                backgroundColor: "rgba(200, 30, 58, 0.08)",
                opacity: box2,
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};

/** 8. 母版 06B：成交记录截图 + 小区实景双层证据卡 */
export const ListingPhotoStack: React.FC<{
  title: string;
  subtitle: string;
  recordImgSrc: string;
  photoImgSrc: string;
}> = ({ title, subtitle, recordImgSrc, photoImgSrc }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const topIn = spring({ frame, fps, config: { damping: 16, stiffness: 140 } });
  const photoIn = spring({
    frame: frame - 18,
    fps,
    config: { damping: 16, stiffness: 140 },
  });

  return (
    <div>
      <div style={{ marginBottom: 24, opacity: topIn }}>
        <div style={{ fontSize: 54, fontWeight: 900, color: EDITORIAL_COLORS.ink }}>
          {title}
        </div>
        <div
          style={{
            fontSize: 28,
            fontWeight: 700,
            color: EDITORIAL_COLORS.inkSecondary,
            marginTop: 8,
            paddingBottom: 16,
            borderBottom: `1.5px solid ${EDITORIAL_COLORS.border}`,
          }}
        >
          {subtitle}
        </div>
      </div>

      <div
        style={{
          height: 540,
          borderRadius: 20,
          overflow: "hidden",
          backgroundColor: "#FFFFFF",
          border: `1.5px solid ${EDITORIAL_COLORS.border}`,
          boxShadow: "0 14px 36px rgba(21, 37, 54, 0.07)",
          marginBottom: 22,
          opacity: topIn,
        }}
      >
        <Img
          src={recordImgSrc}
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      </div>

      <div
        style={{
          height: 300,
          borderRadius: 20,
          overflow: "hidden",
          border: `1.5px solid ${EDITORIAL_COLORS.border}`,
          boxShadow: "0 14px 36px rgba(21, 37, 54, 0.09)",
          opacity: photoIn,
          translate: `0px ${(1 - photoIn) * 20}px`,
        }}
      >
        <Img
          src={photoImgSrc}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </div>
    </div>
  );
};
