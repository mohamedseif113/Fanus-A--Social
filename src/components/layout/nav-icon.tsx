import {
  AccountsIcon,
  AssistantIcon,
  CalendarIcon,
  ChartIcon,
  ImageIcon,
  InboxIcon,
  LayoutIcon,
  PenIcon,
  SendIcon,
  SettingsIcon,
  SparkIcon,
} from "@/components/icons";
import type { NavIconName } from "./navigation";

const icons = {
  layout: LayoutIcon,
  assistant: AssistantIcon,
  pen: PenIcon,
  image: ImageIcon,
  calendar: CalendarIcon,
  accounts: AccountsIcon,
  send: SendIcon,
  chart: ChartIcon,
  inbox: InboxIcon,
  spark: SparkIcon,
  settings: SettingsIcon,
} as const;

export function NavIcon({ name }: { name: NavIconName }) {
  const Icon = icons[name];
  return <Icon />;
}
