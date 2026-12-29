import { ArrowUpRight, BriefcaseBusiness, CalendarDays, ChartNoAxesCombined, CircleHelp, FileText, Goal, LayoutDashboard, MapPin, ReceiptText, ScrollText, Settings, ShieldCheck, Users, Wallet, type LucideIcon } from 'lucide-react';
import type { Page } from '../lib/data';

// Icon for each page in the quick-access window. Matches the sidebar icons.
export const HUB_ICONS: Record<Page, LucideIcon> = {
  dashboard: LayoutDashboard,
  employees: Users,
  leave: CalendarDays,
  attendance: MapPin,
  recruitment: BriefcaseBusiness,
  analytics: ChartNoAxesCombined,
  performance: Goal,
  compliance: ShieldCheck,
  lifecycle: ArrowUpRight,
  reports: FileText,
  templates: ScrollText,
  ai: FileText,
  payroll: Wallet,
  expenses: ReceiptText,
  invoicing: FileText,
  settings: Settings,
  help: CircleHelp,
};
