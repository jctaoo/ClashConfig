import { IconBrandAndroid, IconBrandApple } from "@tabler/icons-react";
import { ArrowUpRight, Download, Monitor, SquareTerminal } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { cn } from "@/client/lib/utils";

const flClash = {
  name: "FlClash",
  description: "Flutter 跨平台客户端",
  href: "https://github.com/concord-net/FlClash/releases/latest",
};

const downloads = [
  {
    platform: "iOS",
    icon: IconBrandApple,
    apps: [{ name: "Stash", description: "支持 Clash Premium 配置", href: "https://apps.apple.com/app/id1596063349" }],
  },
  {
    platform: "Android",
    icon: IconBrandAndroid,
    apps: [
      flClash,
      {
        name: "Clash Meta for Android",
        description: "Kotlin 原生 Android 客户端",
        href: "https://github.com/MetaCubeX/ClashMetaForAndroid/releases/latest",
      },
    ],
  },
  { platform: "Windows、macOS、Linux", icon: Monitor, apps: [flClash] },
  {
    platform: "裸核（命令行）",
    icon: SquareTerminal,
    apps: [
      {
        name: "Mihomo",
        description: "用 Go 编写的代理内核",
        href: "https://github.com/MetaCubeX/mihomo/releases/latest",
      },
    ],
  },
];

const menuPanel = "rounded-2xl p-1.5 shadow-lg motion-reduce:animate-none";
const menuItem = "cursor-pointer rounded-lg px-3 py-2.5 motion-safe:transition-colors motion-safe:duration-100";
const platformItem = cn(menuItem, "gap-3");

function PlatformDownload({ platform, icon: Icon, apps }: (typeof downloads)[number]) {
  const subtitle =
    apps.length === 1 ? `${apps[0].name} · ${apps[0].description}` : apps.map((app) => app.name).join("、");

  const label = (
    <>
      <Icon className="size-5 text-foreground" aria-hidden="true" />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="font-medium">{platform}</span>
        <span className="text-xs text-muted-foreground">{subtitle}</span>
      </span>
    </>
  );

  if (apps.length === 1) {
    return (
      <DropdownMenuItem asChild className={platformItem}>
        <a href={apps[0].href} target="_blank" rel="noopener noreferrer">
          {label}
          <ArrowUpRight aria-hidden="true" />
        </a>
      </DropdownMenuItem>
    );
  }

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className={platformItem}>{label}</DropdownMenuSubTrigger>
      <DropdownMenuPortal>
        <DropdownMenuSubContent
          collisionPadding={8}
          className={cn(
            menuPanel,
            "w-60 max-sm:w-(--radix-dropdown-menu-trigger-width)",
            // 窄屏下将子菜单移到平台入口下方，避免遮住平台名称。
            "max-sm:data-[side=left]:translate-x-full max-sm:data-[side=right]:-translate-x-full",
            "max-sm:translate-y-(--radix-dropdown-menu-trigger-height)",
          )}
        >
          {apps.map(({ name, description, href }) => (
            <DropdownMenuItem key={href} asChild className={cn(menuItem, "min-h-11 justify-between")}>
              <a href={href} target="_blank" rel="noopener noreferrer">
                <span className="grid gap-0.5">
                  <span className="font-medium">{name}</span>
                  <span className="text-xs text-muted-foreground">{description}</span>
                </span>
                <ArrowUpRight aria-hidden="true" />
              </a>
            </DropdownMenuItem>
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuPortal>
    </DropdownMenuSub>
  );
}

export function DownloadMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-10 gap-1.5 rounded-lg text-xs text-muted-foreground motion-reduce:transition-none lg:h-8"
        >
          <Download className="size-3.5" aria-hidden="true" />
          软件下载
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={8} className={cn(menuPanel, "w-76 max-w-[calc(100vw-1rem)]")}>
        {downloads.map((download) => (
          <PlatformDownload key={download.platform} {...download} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
