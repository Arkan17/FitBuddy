import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { AppText, fonts, space, useColors } from '@/design';
import type { Range } from '@/domain/energy';
import type { DatedValue, DayIntake } from '@/domain/progress';

/**
 * Small charts for the Habits tab. Touch-and-drag picks a point and the readout above the plot
 * shows its values (the phone's version of a hover tooltip). Thin marks, recessive grid.
 */

const PAD = { left: 36, right: 8, top: 10, bottom: 22 };
const AXIS_FONT = { fontFamily: fonts.bodyMedium, fontSize: 11 };

const dayNum = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
export const shortDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const weekdayLetter = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'narrow' });

function useWidth() {
  const [width, setWidth] = useState(0);
  return [width, (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)] as const;
}

/** Three round y ticks covering every value, at least `minSpan` apart top to bottom. */
function yTicks(values: number[], minSpan: number): number[] {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2;
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
  }
  const step = Math.ceil(((hi - lo) / 2) * 2) / 2 || 0.5;
  const start = Math.floor(lo / step) * step;
  return [start, start + step, start + 2 * step];
}

function scrubHandlers(onPick: (x: number | null) => void) {
  const pick = (e: GestureResponderEvent) => onPick(e.nativeEvent.locationX);
  return {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    // Let a vertical swipe scroll the page instead of being swallowed by the chart.
    onResponderTerminationRequest: () => true,
    onResponderGrant: pick,
    onResponderMove: pick,
    onResponderRelease: () => onPick(null),
    onResponderTerminate: () => onPick(null),
  };
}

interface LineChartProps {
  points: DatedValue[];
  trend: DatedValue[];
  height?: number;
  /** Shown after values: "kg", "cm". */
  unit?: string;
  /** What a point is, for the legend and screen readers. */
  pointLabel?: string;
  trendLabel?: string;
  /** Smallest top-to-bottom range, so tiny wobbles don't look dramatic. */
  minSpan?: number;
}

/** Dated values with a smoothed trend line. Used for weight, measurements and workout volume. */
export function WeightChart({
  points,
  trend,
  height = 160,
  unit = 'kg',
  pointLabel = 'Weigh-in',
  trendLabel = '14-day trend',
  minSpan = 2,
}: LineChartProps) {
  const c = useColors();
  const [width, onLayout] = useWidth();
  const [picked, setPicked] = useState<number | null>(null);

  const ticks = yTicks([...points, ...trend].map((p) => p.value), minSpan);
  const [x0, x1] = [dayNum(points[0].date), dayNum(points[points.length - 1].date)];
  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const plotH = height - PAD.top - PAD.bottom;
  const x = (date: string) => PAD.left + (x1 === x0 ? plotW / 2 : ((dayNum(date) - x0) / (x1 - x0)) * plotW);
  const y = (v: number) => PAD.top + (1 - (v - ticks[0]) / (ticks[2] - ticks[0])) * plotH;

  const nearest = (px: number) =>
    points.reduce((best, p, i) => (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px) ? i : best), 0);
  const shown = picked ?? points.length - 1;
  const trendPath = trend.map((p, i) => `${i ? 'L' : 'M'}${x(p.date)},${y(p.value)}`).join(' ');

  return (
    <View style={styles.gap}>
      <AppText variant="small" accessibilityLiveRegion="polite">
        <AppText variant="small" color="textMuted">
          {shortDate(points[shown].date)} ·{' '}
        </AppText>
        {points[shown].value} {unit}
        {trend[shown] ? (
          <AppText variant="small" color="textMuted">
            {' '}· trend {trend[shown].value} {unit}
          </AppText>
        ) : null}
      </AppText>
      <View
        onLayout={onLayout}
        style={{ height }}
        accessible
        accessibilityLabel={`${pointLabel} chart, ${points.length} entries from ${shortDate(points[0].date)} to ${shortDate(points[points.length - 1].date)}. Latest ${points[points.length - 1].value} ${unit}.`}
        {...scrubHandlers((px) => setPicked(px === null ? null : nearest(px)))}>
        {width > 0 ? (
          <Svg width={width} height={height}>
            {ticks.map((t) => (
              <Line key={t} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={c.border} strokeWidth={1} />
            ))}
            {ticks.map((t) => (
              <SvgText key={`l${t}`} x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fill={c.textMuted} {...AXIS_FONT}>
                {t}
              </SvgText>
            ))}
            <SvgText x={PAD.left} y={height - 6} fill={c.textMuted} {...AXIS_FONT}>
              {shortDate(points[0].date)}
            </SvgText>
            {points.length > 1 ? (
              <SvgText x={width - PAD.right} y={height - 6} textAnchor="end" fill={c.textMuted} {...AXIS_FONT}>
                {shortDate(points[points.length - 1].date)}
              </SvgText>
            ) : null}
            {picked !== null ? (
              <Line x1={x(points[picked].date)} x2={x(points[picked].date)} y1={PAD.top} y2={PAD.top + plotH} stroke={c.textMuted} strokeWidth={1} />
            ) : null}
            {trend.length > 1 ? <Path d={trendPath} stroke={c.accent} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
            {points.map((p, i) => (
              <Circle key={p.date} cx={x(p.date)} cy={y(p.value)} r={i === shown ? 5.5 : 4} fill={c.primary} stroke={c.surface} strokeWidth={2} />
            ))}
          </Svg>
        ) : null}
      </View>
      <View style={styles.legend}>
        <LegendItem label={pointLabel} swatch={<View style={[styles.dot, { backgroundColor: c.primary }]} />} />
        <LegendItem label={trendLabel} swatch={<View style={[styles.line, { backgroundColor: c.accent }]} />} />
      </View>
    </View>
  );
}

function LegendItem({ label, swatch }: { label: string; swatch: React.ReactNode }) {
  return (
    <View style={styles.legendItem}>
      {swatch}
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
    </View>
  );
}

/** Rounded at the value end, square on the baseline. */
function barPath(x: number, w: number, top: number, bottom: number, r = 4) {
  const rr = Math.min(r, w / 2, bottom - top);
  return `M${x},${bottom} V${top + rr} Q${x},${top} ${x + rr},${top} H${x + w - rr} Q${x + w},${top} ${x + w},${top + rr} V${bottom} Z`;
}

/**
 * One bar per day against a target: protein (met when at or above the low end) or calories
 * (met when inside the range, drawn as a band). A tick under the bar marks a day that met it,
 * so "met" never relies on colour.
 */
export function IntakeBars({ days, metric, target, height = 150 }: { days: DayIntake[]; metric: 'protein' | 'kcal'; target: Range; height?: number }) {
  const c = useColors();
  const [width, onLayout] = useWidth();
  const [picked, setPicked] = useState<number | null>(null);

  const valueOf = (d: DayIntake) => (metric === 'protein' ? d.proteinG : d.kcal);
  const metOf = (d: DayIntake) => (metric === 'protein' ? d.proteinHit : d.kcalInRange);
  const unit = metric === 'protein' ? 'g' : 'kcal';
  const color = metric === 'protein' ? c.protein : c.accent;

  const max = Math.max(target.high, ...days.map((d) => valueOf(d) ?? 0)) * 1.1;
  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const plotH = height - PAD.top - PAD.bottom;
  const slot = plotW / days.length;
  const barW = Math.min(28, slot - 6);
  const y = (v: number) => PAD.top + (1 - v / max) * plotH;
  const base = PAD.top + plotH;

  const shown = picked ?? days.length - 1;
  const sd = days[shown];
  const sv = valueOf(sd);
  const metCount = days.filter(metOf).length;

  return (
    <View style={styles.gap}>
      <AppText variant="small" accessibilityLiveRegion="polite">
        <AppText variant="small" color="textMuted">
          {shortDate(sd.date)} ·{' '}
        </AppText>
        {sv === null ? 'Nothing ticked as eaten' : `${sv} ${unit}`}
        <AppText variant="small" color="textMuted">
          {' '}· target {metric === 'protein' ? `${target.low}+ g` : `${target.low}–${target.high} kcal`}
        </AppText>
      </AppText>
      <View
        onLayout={onLayout}
        style={{ height }}
        accessible
        accessibilityLabel={`${metric === 'protein' ? 'Protein' : 'Calories'} for the last ${days.length} days: target met on ${metCount}.`}
        {...scrubHandlers((px) => setPicked(px === null ? null : Math.min(days.length - 1, Math.max(0, Math.floor((px - PAD.left) / slot)))))}>
        {width > 0 ? (
          <Svg width={width} height={height}>
            {metric === 'kcal' ? (
              <Rect x={PAD.left} width={plotW} y={y(target.high)} height={y(target.low) - y(target.high)} fill={c.surfaceAlt} />
            ) : null}
            <Line x1={PAD.left} x2={width - PAD.right} y1={base} y2={base} stroke={c.border} strokeWidth={1} />
            {(metric === 'protein' ? [target.low] : [target.low, target.high]).map((t) => (
              <Line key={t} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={c.textMuted} strokeWidth={1} strokeDasharray="4 4" />
            ))}
            {(metric === 'protein' ? [target.low] : [target.low, target.high]).map((t) => (
              <SvgText key={`l${t}`} x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fill={c.textMuted} {...AXIS_FONT}>
                {t}
              </SvgText>
            ))}
            {days.map((d, i) => {
              const v = valueOf(d);
              const bx = PAD.left + i * slot + (slot - barW) / 2;
              return (
                <G key={d.date}>
                  {i === shown && picked !== null ? <Rect x={PAD.left + i * slot} width={slot} y={PAD.top} height={plotH} fill={c.surfaceAlt} opacity={0.6} /> : null}
                  {v ? <Path d={barPath(bx, barW, y(v), base)} fill={color} opacity={metOf(d) ? 1 : 0.45} /> : null}
                  <SvgText x={bx + barW / 2} y={height - 6} textAnchor="middle" fill={i === shown ? c.text : c.textMuted} {...AXIS_FONT}>
                    {weekdayLetter(d.date)}
                  </SvgText>
                </G>
              );
            })}
          </Svg>
        ) : null}
      </View>
      <View style={[styles.ticks, { paddingLeft: PAD.left, paddingRight: PAD.right }]}>
        {days.map((d) => (
          <View key={d.date} style={styles.tickCell}>
            {metOf(d) ? <Ionicons name="checkmark-circle" size={14} color={c.primary} /> : valueOf(d) === null ? <AppText variant="caption" color="textMuted">–</AppText> : null}
          </View>
        ))}
      </View>
      <AppText variant="caption" color="textMuted">
        Target met on {metCount} of {days.length} days. Faded bars missed it; “–” means nothing was logged.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.xs },
  legend: { flexDirection: 'row', gap: space.lg },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  line: { width: 14, height: 2, borderRadius: 1 },
  ticks: { flexDirection: 'row' },
  tickCell: { flex: 1, alignItems: 'center', minHeight: 16 },
});
