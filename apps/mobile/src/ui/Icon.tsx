import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  FileCheck2,
  Home,
  ImagePlus,
  Info,
  Layers,
  Lock,
  LogOut,
  Mail,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Navigation,
  Phone,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  User,
  Users,
  WifiOff,
  X,
} from 'lucide-react-native';

export type AppIconName =
  | 'home'
  | 'list'
  | 'map'
  | 'pin'
  | 'user'
  | 'users'
  | 'plus'
  | 'camera'
  | 'gallery'
  | 'bell'
  | 'back'
  | 'arrowRight'
  | 'chevronRight'
  | 'refresh'
  | 'crosshair'
  | 'navigation'
  | 'compass'
  | 'check'
  | 'checkCircle'
  | 'clock'
  | 'alert'
  | 'alertTriangle'
  | 'info'
  | 'truck'
  | 'sparkles'
  | 'shield'
  | 'send'
  | 'logout'
  | 'eye'
  | 'eyeOff'
  | 'fileCheck'
  | 'wifiOff'
  | 'retry'
  | 'play'
  | 'trash'
  | 'close'
  | 'mail'
  | 'lock'
  | 'phone'
  | 'layers'
  | 'maximize';

const ICONS = {
  home: Home,
  list: ClipboardList,
  map: MapIcon,
  pin: MapPin,
  user: User,
  users: Users,
  plus: Plus,
  camera: Camera,
  gallery: ImagePlus,
  bell: Bell,
  back: ArrowLeft,
  arrowRight: ArrowRight,
  chevronRight: ChevronRight,
  refresh: RefreshCw,
  crosshair: Crosshair,
  navigation: Navigation,
  compass: Compass,
  check: Check,
  checkCircle: CheckCircle2,
  clock: Clock,
  alert: AlertCircle,
  alertTriangle: AlertTriangle,
  info: Info,
  truck: Truck,
  sparkles: Sparkles,
  shield: ShieldCheck,
  send: Send,
  logout: LogOut,
  eye: Eye,
  eyeOff: EyeOff,
  fileCheck: FileCheck2,
  wifiOff: WifiOff,
  retry: RotateCcw,
  play: Play,
  trash: Trash2,
  close: X,
  mail: Mail,
  lock: Lock,
  phone: Phone,
  layers: Layers,
  maximize: Maximize2,
} as const;

export function AppIcon({
  name,
  size = 18,
  color = '#115E46',
  strokeWidth = 2,
}: {
  name: AppIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const IconComponent = ICONS[name];
  return <IconComponent size={size} color={color} strokeWidth={strokeWidth} />;
}
