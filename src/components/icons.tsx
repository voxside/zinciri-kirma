// Her simgenin iki çizimi vardır: piksel (src/pixel/icon-art.ts) ve ince çizgi (Cam görünümü). Görünüm temadan seçilir.

import type { ComponentType } from 'react';
import { PixelRatio, View } from 'react-native';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';

import { ICON_PX, type IconName, iconPath } from '@/pixel/icon-art';
import { useTheme } from '@/theme/theme-context';

type P = { size?: number; color?: string; filled?: boolean; strokeWidth?: number };

const base = (size: number) => ({ width: size, height: size, viewBox: '0 0 24 24' });

const CheckIconLine = ({ size = 16, color = '#fff', strokeWidth = 3 }: P) => (
  <Svg {...base(size)}>
    <Path d="M5 12.5l4.2 4.2L19 7" stroke={color} strokeWidth={strokeWidth} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const PlusIconLine = ({ size = 24, color = '#fff', strokeWidth = 2.6 }: P) => (
  <Svg {...base(size)}>
    <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

const StarIconLine = ({ size = 18, color = '#fff', filled }: P) => (
  <Svg {...base(size)}>
    <Polygon
      points="12,3 14.8,9 21.3,9.6 16.4,14 17.8,20.4 12,17.1 6.2,20.4 7.6,14 2.7,9.6 9.2,9"
      fill={filled ? color : 'none'}
      stroke={color}
      strokeWidth={1.8}
      strokeLinejoin="round"
    />
  </Svg>
);

const BoltIconLine = ({ size = 12, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" fill={color} />
  </Svg>
);

const FlameIconLine = ({ size = 18, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path
      d="M12 2.5c.6 3.2 4.8 5.4 4.8 10.6A4.8 4.8 0 0 1 12 18a4.8 4.8 0 0 1-4.8-4.9c0-2.6 1.6-3.9 2.1-6.4 1.3 1 2 2.4 2.1 3.9 1-1.9 1.2-5.3.6-8.1z"
      fill={color}
    />
    <Path d="M12 21.5a3 3 0 0 1-3-3c0-1.6 1.5-2.4 1.7-3.8.9.7 1.3 1.6 1.3 2.4.6-.6.9-1.6.8-2.6 1.3 1 2.2 2.4 2.2 4a3 3 0 0 1-3 3z" fill={color} opacity={0.55} />
  </Svg>
);

const PhoneIconLine = ({ size = 18, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path
      d="M5 4h3.5l1.8 4.6-2.2 1.4a11 11 0 0 0 5.9 5.9l1.4-2.2 4.6 1.8V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"
      fill="none"
      stroke={color}
      strokeWidth={1.9}
      strokeLinejoin="round"
    />
  </Svg>
);

const CartIconLine = ({ size = 18, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M3 4h2.2l2.3 10.5h10.2L20 7.5H6.4" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    <Circle cx={9} cy={19.2} r={1.6} fill={color} />
    <Circle cx={16.8} cy={19.2} r={1.6} fill={color} />
  </Svg>
);

const ListIconLine = ({ size = 18, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M9 6.5h11M9 12h11M9 17.5h11" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
    <Circle cx={4.6} cy={6.5} r={1.4} fill={color} />
    <Circle cx={4.6} cy={12} r={1.4} fill={color} />
    <Circle cx={4.6} cy={17.5} r={1.4} fill={color} />
  </Svg>
);

const LinkIconLine = ({ size = 22, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" />
    <Path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

const GrowthIconLine = ({ size = 22, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M12 21v-9" stroke={color} strokeWidth={2} strokeLinecap="round" />
    <Path d="M12 13c0-4 2.6-6.8 7.5-7 .2 5-2.6 7.6-7.5 7z" fill="none" stroke={color} strokeWidth={1.9} strokeLinejoin="round" />
    <Path d="M12 16c0-3.2-2.2-5.4-6.5-5.5C5.4 14.600 7.800 16.600 12 16z" fill="none" stroke={color} strokeWidth={1.9} strokeLinejoin="round" />
  </Svg>
);

const ReadIconLine = ({ size = 16, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M4 6h16M4 12h16M4 18h9" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
  </Svg>
);

const CalendarIconLine = ({ size = 22, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M4.500 6.500h15v13h-15z" fill="none" stroke={color} strokeWidth={1.9} strokeLinejoin="round" />
    <Path d="M4.500 10.500h15M8.500 4v4M15.500 4v4" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
  </Svg>
);

const SparkleIconLine = ({ size = 22, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" fill="none" stroke={color} strokeWidth={1.9} strokeLinejoin="round" />
    <Path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill={color} />
  </Svg>
);

const BookIconLine = ({ size = 22, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5z" fill="none" stroke={color} strokeWidth={1.9} strokeLinejoin="round" />
    <Path d="M5 20.5A2.5 2.5 0 0 1 7.5 18H19v3H7.5" fill="none" stroke={color} strokeWidth={1.9} strokeLinejoin="round" />
  </Svg>
);

const BriefcaseIconLine = ({ size = 18, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M3.5 8.5h17v10a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z" fill="none" stroke={color} strokeWidth={1.9} strokeLinejoin="round" />
    <Path d="M9 8.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2.5M3.5 13h17" fill="none" stroke={color} strokeWidth={1.9} />
  </Svg>
);

const CapIconLine = ({ size = 18, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M2.5 9.5L12 5l9.5 4.5L12 14z" fill="none" stroke={color} strokeWidth={1.9} strokeLinejoin="round" />
    <Path d="M6.5 11.8V16c1.6 1.5 3.5 2.2 5.5 2.2s3.9-.7 5.5-2.2v-4.2M21.5 9.5V15" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const FlipIconLine = ({ size = 18, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const PinIconLine = ({ size = 14, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M9 3h6l-1 6 3 3v2H7v-2l3-3-1-6z" fill={color} />
    <Path d="M12 14v7" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

const CloseIconLine = ({ size = 16, color = '#fff', strokeWidth = 2.4 }: P) => (
  <Svg {...base(size)}>
    <Path d="M6 6l12 12M18 6L6 18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

const PencilIconLine = ({ size = 18, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M4 20h4L19 9l-4-4L4 16v4z" fill="none" stroke={color} strokeWidth={1.9} strokeLinejoin="round" />
    <Path d="M13.5 6.5l4 4" stroke={color} strokeWidth={1.9} />
  </Svg>
);

const TrashIconLine = ({ size = 18, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const ChevronIconLine = ({ size = 18, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Path d="M9 5l7 7-7 7" stroke={color} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const GearIconLine = ({ size = 22, color = '#fff' }: P) => (
  <Svg {...base(size)}>
    <Circle cx={12} cy={12} r={3.2} fill="none" stroke={color} strokeWidth={1.9} />
    <Path
      d="M10.3 2.8h3.4l.5 2.4 1.7.7 2-1.4 2.4 2.4-1.4 2 .7 1.7 2.4.5v3.4l-2.4.5-.7 1.7 1.4 2-2.4 2.4-2-1.4-1.7.7-.5 2.4h-3.4l-.5-2.4-1.7-.7-2 1.4-2.4-2.4 1.4-2-.7-1.7-2.4-.5v-3.4l2.4-.5.7-1.7-1.4-2 2.4-2.4 2 1.4 1.7-.7z"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinejoin="round"
    />
  </Svg>
);

// ── Piksel çizim ────────────────────────────────────────────────────────────
const PATHS = new Map<IconName, string>();
function pathOf(name: IconName): string {
  let d = PATHS.get(name);
  if (!d) PATHS.set(name, (d = iconPath(name)));
  return d;
}

/** Kutu `size` kalır; çizim cihazın tam pikseline oturur ki kenarlar keskin olsun. */
function PixelIcon({ name, size, color }: { name: IconName; size: number; color: string }) {
  const dpr = PixelRatio.get();
  const side = (Math.max(1, Math.round((size * dpr) / ICON_PX)) / dpr) * ICON_PX;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={side} height={side} viewBox={`0 0 ${ICON_PX} ${ICON_PX}`}>
        <Path d={pathOf(name)} fill={color} />
      </Svg>
    </View>
  );
}

const dual = (name: IconName, Line: ComponentType<P>, defaultSize: number) =>
  function Icon(props: P) {
    const t = useTheme();
    if (t.look !== 'pixel') return <Line {...props} />;
    const art = name === 'star' && props.filled ? 'starFull' : name;
    return <PixelIcon name={art} size={props.size ?? defaultSize} color={props.color ?? '#fff'} />;
  };

export const CheckIcon = dual('check', CheckIconLine, 16);
export const PlusIcon = dual('plus', PlusIconLine, 24);
export const StarIcon = dual('star', StarIconLine, 18);
export const BoltIcon = dual('bolt', BoltIconLine, 12);
export const FlameIcon = dual('flame', FlameIconLine, 18);
export const PhoneIcon = dual('phone', PhoneIconLine, 18);
export const CartIcon = dual('cart', CartIconLine, 18);
export const ListIcon = dual('list', ListIconLine, 18);
export const LinkIcon = dual('link', LinkIconLine, 22);
export const GrowthIcon = dual('growth', GrowthIconLine, 22);
export const ReadIcon = dual('read', ReadIconLine, 16);
export const CalendarIcon = dual('calendar', CalendarIconLine, 22);
export const SparkleIcon = dual('sparkle', SparkleIconLine, 22);
export const BookIcon = dual('book', BookIconLine, 22);
export const BriefcaseIcon = dual('briefcase', BriefcaseIconLine, 18);
export const CapIcon = dual('cap', CapIconLine, 18);
export const FlipIcon = dual('flip', FlipIconLine, 18);
export const PinIcon = dual('pin', PinIconLine, 14);
export const CloseIcon = dual('close', CloseIconLine, 16);
export const PencilIcon = dual('pencil', PencilIconLine, 18);
export const TrashIcon = dual('trash', TrashIconLine, 18);
export const GearIcon = dual('gear', GearIconLine, 22);

const Chevron = dual('chevron', ChevronIconLine, 18);
/** Geri oku (sola bakan). */
export function BackIcon({ size = 18, color }: { size?: number; color: string }) {
  return (
    <View style={{ transform: [{ rotate: '180deg' }] }}>
      <Chevron size={size} color={color} />
    </View>
  );
}

/** Satır sonu oku; rengi temadan. */
export function ChevronIcon({ size = 18 }: { size?: number }) {
  const t = useTheme();
  return <Chevron size={size} color={t.textDim} />;
}
