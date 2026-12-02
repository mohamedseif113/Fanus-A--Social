import {
  AccountsIcon,
  CalendarIcon,
  ChartIcon,
  ImageIcon,
  LayoutIcon,
  PenIcon,
  SendIcon,
  SettingsIcon,
} from "@/components/icons";
import type { NavIconName } from "./navigation";

const icons = {
  layout: LayoutIcon,
  pen: PenIcon,
  image: ImageIcon,
  calendar: CalendarIcon,
  accounts: AccountsIcon,
  send: SendIcon,
  chart: ChartIcon,
  settings: SettingsIcon,
} as const;

export function NavIcon({ name }: { name: NavIconName }) {
  const Icon = icons[name];
  return <Icon />;
}
