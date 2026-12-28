import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ExternalLink, Maximize2, MessageSquare } from 'lucide-react';
import { KEY_LOCATIONS } from '../../data/tripData';
import { useTripStore, type GroupCheckInItem } from '../../lib/store';
import type { KanjiLocationKey } from './KanjiAddressModal';
import { formatRemainingTime } from './GroupCheckInBar';

interface MapNode {
  id: string;
  label: string;
  subLabel?: string;
  jp: string;
  x: number;
  y: number;
  labelPos: 'top' | 'bottom' | 'left' | 'right';
  isHub?: boolean;
  travelTime: string;
  fareJpy: number | null;
  fareLabel?: string;
  routeLine: string;
  mapsUrl: string;
  kanjiKey?: KanjiLocationKey;
  scheduledLabel?: string;
  pathToNoe: string;
}

const MAP_NODES: MapNode[] = [
  {
    id: 'noe',
    label: 'Noe (Dorm)',
    subLabel: 'You stay here',
    jp: '野江駅・国際学生宿舎',
    x: 420,
    y: 230,
    labelPos: 'right',
    isHub: true,
    travelTime: '5 min walk',
    fareJpy: 0,
    fareLabel: 'Home base',
    routeLine: 'Keihan Local Station · Exit 1 past Lawson along tracks (400m)',
    mapsUrl: KEY_LOCATIONS.dorm.mapsUrl,
    kanjiKey: 'dorm',
    pathToNoe: 'M 420 230 L 420 230',
  },
  {
    id: 'kyobashi',
    label: 'Kyobashi',
    subLabel: 'Transfer hub',
    jp: '京橋駅',
    x: 420,
    y: 295,
    labelPos: 'right',
    travelTime: '3 min',
    fareJpy: 180,
    routeLine: 'Keihan Local (1 stop south from Noe) · Connect to JR Loop Line',
    mapsUrl:
      'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Kyobashi+Station+Osaka&travelmode=transit',
    pathToNoe: 'M 420 230 L 420 295',
  },
  {
    id: 'tennoji',
    label: 'Tennoji',
    jp: '天王寺駅',
    x: 420,
    y: 358,
    labelPos: 'right',
    travelTime: '22 min',
    fareJpy: 350,
    routeLine: 'Keihan Local → Kyobashi → JR Osaka Loop Line (via Tsuruhashi)',
    mapsUrl:
      'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Tennoji+Station+Osaka&travelmode=transit',
    pathToNoe: 'M 420 230 L 420 358',
  },
  {
    id: 'kix',
    label: 'KIX Airport',
    subLabel: 'Arrival & Dep',
    jp: '関西国際空港',
    x: 245,
    y: 392,
    labelPos: 'bottom',
    travelTime: '75–85 min',
    fareJpy: 1400,
    routeLine: 'JR Kansai Airport Rapid (Cars 1–4 only) → Tennoji → Kyobashi → Keihan Local',
    mapsUrl: KEY_LOCATIONS.kix.mapsUrl,
    kanjiKey: 'kix',
    scheduledLabel: 'Sun, Jan 17 & Fri, Jan 29',
    pathToNoe: 'M 420 230 L 420 358 L 365 392 L 245 392',
  },
  {
    id: 'neyagawashi',
    label: 'Neyagawashi',
    subLabel: 'Bus Stop #3',
    jp: '寝屋川市駅 西口',
    x: 495,
    y: 162,
    labelPos: 'right',
    travelTime: '20 min',
    fareJpy: 280,
    routeLine: 'Keihan Local northbound toward Kyoto · Take West Exit to Bus Stop #3',
    mapsUrl: KEY_LOCATIONS.neyagawashi.mapsUrl,
    kanjiKey: 'neyagawashi',
    pathToNoe: 'M 420 230 L 495 162',
  },
  {
    id: 'setsunan',
    label: 'Setsunan Univ.',
    subLabel: 'School',
    jp: '摂南大学 寝屋川キャンパス',
    x: 562,
    y: 112,
    labelPos: 'top',
    travelTime: '43–60 min',
    fareJpy: 530,
    fareLabel: '¥510–¥550 one-way',
    routeLine: 'Keihan Train → Neyagawashi West Exit → Bus Stop #3 (Routes 3, 5, 10, 11, 12 or Direct)',
    mapsUrl: KEY_LOCATIONS.campus.mapsUrl,
    kanjiKey: 'campus',
    pathToNoe: 'M 420 230 L 495 162 L 562 112',
  },
  {
    id: 'uji',
    label: 'Uji',
    subLabel: 'Trip · Jan 21',
    jp: '宇治・平等院',
    x: 655,
    y: 112,
    labelPos: 'bottom',
    travelTime: '60 min',
    fareJpy: 0,
    fareLabel: 'Included in fee',
    routeLine: 'Official Setsunan Field Trip (Thu Jan 21) · Byodoin Temple & Uji River',
    mapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Byodoin+Temple+Uji+Kyoto',
    scheduledLabel: 'Scheduled Thu, Jan 21',
    pathToNoe: 'M 420 230 L 495 162 L 562 112 L 655 112',
  },
  {
    id: 'fushimi',
    label: 'Fushimi Inari',
    jp: '伏見稲荷大社',
    x: 725,
    y: 66,
    labelPos: 'left',
    travelTime: '48 min',
    fareJpy: 420,
    routeLine: 'Direct Keihan Main Line northbound (transfer Express at Kyobashi/Moriguchishi)',
    mapsUrl:
      'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Fushimi+Inari+Taisha+Kyoto&travelmode=transit',
    pathToNoe: 'M 420 230 L 495 162 L 562 112 L 655 112 L 725 66',
  },
  {
    id: 'kyoto',
    label: 'Gion / Kyoto',
    subLabel: 'Sat Jan 23',
    jp: '祇園四条・清水寺',
    x: 805,
    y: 44,
    labelPos: 'top',
    travelTime: '55 min',
    fareJpy: 420,
    routeLine: 'Direct Keihan Main Line to Gion-Shijo · Easy ride straight after Saturday Wadaiko',
    mapsUrl:
      'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Gion+Shijo+Station+Kyoto&travelmode=transit',
    scheduledLabel: 'Suggested Sat, Jan 23',
    pathToNoe: 'M 420 230 L 495 162 L 562 112 L 655 112 L 725 66 L 805 44',
  },
  {
    id: 'castle',
    label: 'Osaka Castle',
    jp: '大阪城公園',
    x: 340,
    y: 266,
    labelPos: 'top',
    travelTime: '18–22 min',
    fareJpy: 180,
    routeLine: 'Keihan Local 1–2 stops to Kyobashi or Temmabashi + 12 min walk',
    mapsUrl:
      'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Osaka+Castle&travelmode=transit',
    pathToNoe: 'M 420 230 L 420 295 L 340 266',
  },
  {
    id: 'umeda',
    label: 'Umeda',
    subLabel: 'Yodobashi',
    jp: '梅田・大阪駅',
    x: 265,
    y: 196,
    labelPos: 'top',
    travelTime: '18–22 min',
    fareJpy: 340,
    routeLine: 'Keihan Local → Kyobashi → JR Osaka Loop Line to Osaka Station',
    mapsUrl:
      'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Yodobashi+Camera+Multimedia+Umeda&travelmode=transit',
    pathToNoe: 'M 420 230 L 420 295 L 340 266 L 265 196',
  },
  {
    id: 'dotonbori',
    label: 'Dotonbori / Namba',
    jp: '道頓堀・難波',
    x: 295,
    y: 328,
    labelPos: 'bottom',
    travelTime: '24–28 min',
    fareJpy: 370,
    routeLine: 'Keihan Local → Yodoyabashi → Osaka Metro Midosuji Line to Namba',
    mapsUrl:
      'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Dotonbori+Osaka&travelmode=transit',
    pathToNoe: 'M 420 230 L 420 295 L 295 328',
  },
  {
    id: 'usj',
    label: 'USJ',
    subLabel: 'Sun option',
    jp: 'ユニバーサル・スタジオ',
    x: 168,
    y: 280,
    labelPos: 'bottom',
    travelTime: '35–40 min',
    fareJpy: 370,
    routeLine: 'Keihan Local → Kyobashi → JR Loop → Nishikujo → JR Yumesaki Line',
    mapsUrl:
      'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Universal+Studios+Japan&travelmode=transit',
    scheduledLabel: 'Free Day Option · Sun, Jan 24',
    pathToNoe: 'M 420 230 L 420 295 L 265 280 L 168 280',
  },
  {
    id: 'nara',
    label: 'Nara Park',
    subLabel: 'Sun option',
    jp: '奈良公園・東大寺',
    x: 735,
    y: 318,
    labelPos: 'bottom',
    travelTime: '55–65 min',
    fareJpy: 760,
    routeLine: 'Keihan Local → Kyobashi → JR Loop → Tsuruhashi → Kintetsu-Nara Rapid',
    mapsUrl:
      'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Nara+Park&travelmode=transit',
    scheduledLabel: 'Free Day Option · Sun, Jan 24',
    pathToNoe: 'M 420 230 L 420 328 L 575 328 L 735 318',
  },
  {
    id: 'kobe',
    label: 'Kobe',
    subLabel: 'Harborland',
    jp: '神戸・元町',
    x: 130,
    y: 196,
    labelPos: 'top',
    travelTime: '50–60 min',
    fareJpy: 640,
    routeLine: 'Keihan Local → Kyobashi → Osaka → JR Kobe Line Rapid to Motomachi',
    mapsUrl:
      'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Kobe+Harborland&travelmode=transit',
    pathToNoe: 'M 420 230 L 420 295 L 340 266 L 265 196 L 130 196',
  },
  {
    id: 'awaji',
    label: 'Awaji Island',
    subLabel: 'Trip · Jan 26',
    jp: '淡路島',
    x: 68,
    y: 264,
    labelPos: 'bottom',
    travelTime: 'Full day',
    fareJpy: 0,
    fareLabel: 'Included in fee',
    routeLine: 'Official Setsunan Field Trip (Tue Jan 26) across Akashi Kaikyo Bridge',
    mapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Awaji+Island+Hyogo+Japan',
    scheduledLabel: 'Scheduled Tue, Jan 26',
    pathToNoe: 'M 420 230 L 420 295 L 340 266 L 265 196 L 130 196 L 68 264',
  },
];

interface KansaiRailMapProps {
  onOpenKanjiCard: (key: KanjiLocationKey) => void;
  focusNodeId?: string | null;
}

function getBadgeText(checkins: GroupCheckInItem[]): string {
  if (checkins.length > 1) return String(checkins.length);
  const name = checkins[0]?.displayName.trim() || 'S';
  return name.slice(0, 1).toUpperCase();
}

export function KansaiRailMap({
  onOpenKanjiCard,
  focusNodeId,
}: KansaiRailMapProps) {
  const prefersReducedMotion = useReducedMotion();
  const { fxRate, openAssistant, groupCheckins } = useTripStore();
  const [selectedId, setSelectedId] = useState<string>('setsunan');

  useEffect(() => {
    if (focusNodeId && MAP_NODES.some((n) => n.id === focusNodeId)) {
      setSelectedId(focusNodeId);
    }
  }, [focusNodeId]);

  const checkinsByNode = useMemo(() => {
    const map: Record<string, GroupCheckInItem[]> = {};
    const now = Date.now();
    for (const item of groupCheckins) {
      if (new Date(item.expiresAt).getTime() <= now) continue;
      if (!map[item.nodeId]) map[item.nodeId] = [];
      map[item.nodeId].push(item);
    }
    return map;
  }, [groupCheckins]);

  const selectedNode = useMemo(
    () => MAP_NODES.find((n) => n.id === selectedId) ?? MAP_NODES[0],
    [selectedId]
  );

  const selectedNodeCheckins = checkinsByNode[selectedNode.id] ?? [];

  const selectedPhp =
    selectedNode.fareJpy && selectedNode.fareJpy > 0
      ? Math.round(selectedNode.fareJpy * fxRate)
      : null;

  const handleAskAiRoute = () => {
    const fareText = selectedNode.fareLabel
      ? selectedNode.fareLabel
      : selectedNode.fareJpy && selectedNode.fareJpy > 0
        ? `¥${selectedNode.fareJpy.toLocaleString()}${selectedPhp !== null ? ` (about ₱${selectedPhp.toLocaleString()})` : ''}`
        : 'free / walking';
    const prompt = `Give me clear step-by-step directions from Noe Station (Dorm) to ${selectedNode.label} (${selectedNode.jp}). Planned route: ${selectedNode.routeLine}. Estimated time: ${selectedNode.travelTime}, fare: ${fareText}. Include which platform/exit or train type to watch out for, and the easiest way back to Noe.`;
    openAssistant(prompt);
  };

  return (
    <section
      aria-labelledby="kansai-rail-map-heading"
      className="surface-card p-4 sm:p-6 space-y-4 min-w-0"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            id="kansai-rail-map-heading"
            className="text-base font-semibold text-[var(--text-primary)]"
          >
            Kansai Rail Map from Noe Dorm
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Tap any station or trip stop to see travel time, estimated fare, and lines from Noe Station.
          </p>
        </div>
        <span className="text-xs text-[var(--text-muted)]">
          Centered on Noe Station
        </span>
      </div>

      {/* Responsive Schematic SVG Diagram */}
      <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2 sm:p-4 overflow-hidden">
        <svg
          viewBox="0 0 880 432"
          role="img"
          aria-label="Schematic map of Kansai rail lines centered on Noe Station Dormitory"
          className="w-full h-auto block select-none"
        >
          {/* Quiet Geographic Region Labels */}
          <text
            x="64"
            y="34"
            fill="var(--text-muted)"
            fontSize="11"
            fontWeight="500"
            letterSpacing="0.06em"
            opacity="0.7"
          >
            HYOGO / WEST
          </text>
          <text
            x="760"
            y="148"
            fill="var(--text-muted)"
            fontSize="11"
            fontWeight="500"
            letterSpacing="0.06em"
            opacity="0.7"
          >
            KYOTO NORTH
          </text>
          <text
            x="680"
            y="286"
            fill="var(--text-muted)"
            fontSize="11"
            fontWeight="500"
            letterSpacing="0.06em"
            opacity="0.7"
          >
            NARA EAST
          </text>
          <text
            x="38"
            y="412"
            fill="var(--text-muted)"
            fontSize="11"
            fontWeight="500"
            letterSpacing="0.06em"
            opacity="0.7"
          >
            OSAKA BAY / SOUTH
          </text>

          {/* Base Schematic Track Lines (Calm Monochrome) */}
          <g
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {/* South Airport Line: Noe -> Kyobashi -> Tennoji -> KIX */}
            <path d="M 420 230 L 420 358 L 365 392 L 245 392" />
            {/* North Campus & Kyoto Keihan Line: Noe -> Neyagawashi -> Setsunan -> Uji -> Fushimi -> Kyoto */}
            <path d="M 420 230 L 495 162 L 562 112 L 655 112 L 725 66 L 805 44" />
            {/* Central Osaka & Kobe / Awaji Branch */}
            <path d="M 420 295 L 340 266 L 265 196 L 130 196 L 68 264" />
            {/* Dotonbori Branch */}
            <path d="M 420 295 L 295 328" />
            {/* USJ Branch */}
            <path d="M 420 295 L 265 280 L 168 280" />
            {/* Nara East Branch */}
            <path d="M 420 328 L 575 328 L 735 318" />
          </g>

          {/* Animated Highlighted Route Path + Gliding Commuter Train Dot from Noe Dorm */}
          {selectedNode.id !== 'noe' && (
            <>
              <motion.path
                key={selectedNode.id}
                d={selectedNode.pathToNoe}
                fill="none"
                stroke="var(--text-primary)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={prefersReducedMotion ? false : { pathLength: 0, opacity: 0.4 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              />
              {!prefersReducedMotion && (
                <g
                  key={`train-dot-${selectedNode.id}`}
                  aria-hidden="true"
                  data-testid="rail-map-train-dot"
                  data-motion-loop
                >
                  <circle
                    r="5.5"
                    fill="var(--bg-surface)"
                    stroke="var(--text-primary)"
                    strokeWidth="2"
                  >
                    <animateMotion
                      dur="2.8s"
                      repeatCount="indefinite"
                      path={selectedNode.pathToNoe}
                      keyPoints="0;1"
                      keyTimes="0;1"
                      calcMode="spline"
                      keySplines="0.4 0 0.2 1"
                    />
                  </circle>
                  <circle r="2.2" fill="var(--text-primary)">
                    <animateMotion
                      dur="2.8s"
                      repeatCount="indefinite"
                      path={selectedNode.pathToNoe}
                      keyPoints="0;1"
                      keyTimes="0;1"
                      calcMode="spline"
                      keySplines="0.4 0 0.2 1"
                    />
                  </circle>
                </g>
              )}
            </>
          )}

          {/* Interactive Station Nodes */}
          {MAP_NODES.map((node) => {
            const isSelected = node.id === selectedNode.id;
            const isHub = Boolean(node.isHub);
            const nodeCheckins = checkinsByNode[node.id] ?? [];
            const badgePos =
              node.labelPos === 'top'
                ? { x: node.x + 14, y: node.y + 11 }
                : node.labelPos === 'bottom'
                  ? { x: node.x + 14, y: node.y - 12 }
                  : node.labelPos === 'left'
                    ? { x: node.x + 14, y: node.y - 11 }
                    : { x: node.x - 15, y: node.y - 11 };

            const textOffset =
              node.labelPos === 'top'
                ? { x: node.x, y: node.y - 16, anchor: 'middle' as const }
                : node.labelPos === 'bottom'
                  ? { x: node.x, y: node.y + 22, anchor: 'middle' as const }
                  : node.labelPos === 'left'
                    ? { x: node.x - 16, y: node.y + 4, anchor: 'end' as const }
                    : { x: node.x + 16, y: node.y + 4, anchor: 'start' as const };

            const subOffsetY =
              node.labelPos === 'top'
                ? textOffset.y - 13
                : textOffset.y + 13;

            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                aria-label={`${node.label}: ${node.travelTime} from Noe Dorm`}
                aria-pressed={isSelected}
                onClick={() => setSelectedId(node.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedId(node.id);
                  }
                }}
                className="cursor-pointer outline-none group"
              >
                {/* Generous invisible hit circle for easy touch selection */}
                <circle cx={node.x} cy={node.y} r="22" fill="transparent" />

                {/* Calm monochrome pulse ring around selected station */}
                {isSelected && !prefersReducedMotion && (
                  <motion.circle
                    key={`pulse-${node.id}`}
                    cx={node.x}
                    cy={node.y}
                    fill="none"
                    stroke="var(--text-primary)"
                    strokeWidth="1.5"
                    initial={{ r: 8, opacity: 0.45 }}
                    animate={{ r: 19, opacity: 0 }}
                    transition={{
                      duration: 1.8,
                      repeat: Infinity,
                      ease: 'easeOut',
                    }}
                  />
                )}

                {/* Selection / Hub ring */}
                {(isSelected || isHub) && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isSelected ? 11.5 : 9.5}
                    fill="none"
                    stroke="var(--text-primary)"
                    strokeWidth={isSelected ? 2 : 1.25}
                    opacity={isSelected ? 1 : 0.45}
                  />
                )}

                {/* Station circle */}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={isHub ? 6.5 : isSelected ? 6 : 4.8}
                  fill={
                    isSelected || isHub
                      ? 'var(--ink-solid-bg)'
                      : 'var(--bg-surface)'
                  }
                  stroke="var(--text-primary)"
                  strokeWidth="2"
                />

                {/* Crisp inner center dot on Noe (Dorm) hub */}
                {isHub && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r="2.2"
                    fill="var(--ink-solid-fg)"
                  />
                )}

                {/* Live Classmate Check-In Monochrome Beacon */}
                {nodeCheckins.length > 0 && (
                  <g
                    data-testid={`map-checkin-beacon-${node.id}`}
                    aria-label={`${nodeCheckins.length} checked in at ${node.label}`}
                  >
                    <circle
                      cx={badgePos.x}
                      cy={badgePos.y}
                      r="9.5"
                      fill="var(--ink-solid-bg)"
                      stroke="var(--bg-surface)"
                      strokeWidth="2"
                    />
                    <text
                      x={badgePos.x}
                      y={badgePos.y + 3.5}
                      textAnchor="middle"
                      fill="var(--ink-solid-fg)"
                      fontSize="9.5"
                      fontWeight="700"
                    >
                      {getBadgeText(nodeCheckins)}
                    </text>
                  </g>
                )}

                {/* Label */}
                <text
                  x={textOffset.x}
                  y={textOffset.y}
                  textAnchor={textOffset.anchor}
                  fill={isSelected || isHub ? 'var(--text-primary)' : 'var(--text-secondary)'}
                  fontSize={isSelected || isHub ? '13' : '12'}
                  fontWeight={isSelected || isHub ? '700' : '500'}
                >
                  {node.label}
                </text>

                {node.subLabel && (
                  <text
                    x={textOffset.x}
                    y={subOffsetY}
                    textAnchor={textOffset.anchor}
                    fill="var(--text-muted)"
                    fontSize="10.5"
                    fontWeight="500"
                  >
                    {node.subLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Mobile-Friendly Station Quick Selector Chips (ensures >= 44px touch targets on narrow phones) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:hidden">
        {MAP_NODES.map((node) => {
          const active = node.id === selectedNode.id;
          return (
            <button
              key={`pill-${node.id}`}
              type="button"
              onClick={() => setSelectedId(node.id)}
              className={`min-h-[44px] min-w-[44px] px-3 rounded-[8px] text-xs font-medium shrink-0 border transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent font-semibold'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)]'
              }`}
            >
              {node.label}
            </button>
          );
        })}
      </div>

      {/* Selected Station Detail Strip */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={selectedNode.id}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -2 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="surface-subtle p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                {selectedNode.label}
              </span>
              <span className="font-jp text-xs text-[var(--text-muted)]">
                {selectedNode.jp}
              </span>
              {selectedNode.scheduledLabel && (
                <span className="chip-neutral">
                  {selectedNode.scheduledLabel}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="font-mono-data font-semibold text-[var(--text-primary)] tabular-nums">
                {selectedNode.travelTime}
              </span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="font-mono-data font-semibold text-[var(--text-primary)] tabular-nums">
                {selectedNode.fareLabel
                  ? selectedNode.fareLabel
                  : selectedNode.fareJpy && selectedNode.fareJpy > 0
                    ? `¥${selectedNode.fareJpy.toLocaleString()}`
                    : 'Free'}
                {selectedPhp !== null && (
                  <span className="font-normal text-[var(--text-muted)] ml-1">
                    (≈₱{selectedPhp.toLocaleString()})
                  </span>
                )}
              </span>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed pt-0.5">
              {selectedNode.routeLine}
            </p>

            {selectedNodeCheckins.length > 0 && (
              <div className="pt-2.5 mt-2 border-t border-[var(--border-subtle)] space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Checked in here now
                </div>
                <ul className="space-y-1">
                  {selectedNodeCheckins.map((c) => (
                    <li
                      key={c.userId}
                      className="text-xs text-[var(--text-primary)] flex flex-wrap items-center gap-x-2 gap-y-0.5"
                    >
                      <span className="font-semibold">{c.displayName}</span>
                      {c.note && (
                        <span className="text-[var(--text-secondary)]">
                          — {c.note}
                        </span>
                      )}
                      {c.openToJoin && (
                        <span className="chip-neutral">Open to join</span>
                      )}
                      <span className="font-mono-data text-[11px] text-[var(--text-muted)] tabular-nums">
                        {formatRemainingTime(c.expiresAt, Date.now())}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAskAiRoute}
              className="btn-ghost"
            >
              <MessageSquare className="w-4 h-4" strokeWidth={1.9} />
              <span>Ask AI about this route</span>
            </button>
            {selectedNode.kanjiKey && (
              <button
                type="button"
                onClick={() => onOpenKanjiCard(selectedNode.kanjiKey!)}
                className="btn-secondary"
              >
                <Maximize2 className="w-4 h-4" strokeWidth={1.9} />
                Show Japanese Address
              </button>
            )}
            <a
              href={selectedNode.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
            >
              <span>Open in Google Maps</span>
              <ExternalLink className="w-4 h-4" strokeWidth={1.9} />
            </a>
          </div>
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
