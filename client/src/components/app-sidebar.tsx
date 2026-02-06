import { useLocation, Link } from "wouter";
import {
  LayoutDashboard,
  Search,
  Send,
  ClipboardList,
  TrendingUp,
  Zap,
  ListOrdered,
  Eye,
  Sunrise,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";

const coreItems = [
  {
    title: "Dashboard",
    url: "/",
    icon: LayoutDashboard,
  },
  {
    title: "Watchlist",
    url: "/watchlist",
    icon: Eye,
  },
  {
    title: "Trading Intelligence",
    url: "/intelligence",
    icon: Zap,
  },
  {
    title: "Stock Screener",
    url: "/screener",
    icon: Search,
  },
  {
    title: "Day Trading",
    url: "/day-trading",
    icon: Sunrise,
  },
  {
    title: "Analysis",
    url: "/analysis",
    icon: Send,
  },
  {
    title: "Orders & Signals",
    url: "/orders",
    icon: ClipboardList,
  },
];

export function AppSidebar() {
  const [location] = useLocation();

  const isActive = (url: string) => {
    if (url === "/") return location === "/";
    return location.startsWith(url);
  };

  return (
    <Sidebar>
      <SidebarHeader className="border-b border-sidebar-border px-4 py-4">
        <Link href="/">
          <div className="flex items-center gap-3 cursor-pointer" data-testid="link-home">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary">
              <TrendingUp className="h-5 w-5 text-primary-foreground" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-sidebar-foreground">
                Intelligence Platform
              </span>
              <span className="text-xs text-muted-foreground">
                Consulting & Trading AI
              </span>
            </div>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Core</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {coreItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive(item.url)}
                  >
                    <Link href={item.url} data-testid={`link-nav-${item.title.toLowerCase().replace(/\s+/g, '-')}`}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <TrendingUp className="h-3 w-3" />
          <span>Multi-Agent Trading AI</span>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
