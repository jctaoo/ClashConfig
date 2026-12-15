import { useState } from "react";
import { IconBrandAndroid, IconBrandApple } from "@tabler/icons-react";
import { useTheme } from "next-themes";
import { ArrowUpRight, Download, Github, KeyRound, Monitor, Moon, SquareTerminal, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import GlideSelect from "@/client/components/GlideSelect";
import { Button } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { TokenManagementDialog } from "@/client/components/TokenManagementDialog";
import wordmarkText from "./wordmark-text.json";
import "./header.css";

const themeOptions = [
  { value: "system", label: "跟随系统", icon: <Monitor className="size-[18px] shrink-0" aria-hidden="true" /> },
  { value: "light", label: "浅色", icon: <Sun className="size-[18px] shrink-0" aria-hidden="true" /> },
  { value: "dark", label: "深色", icon: <Moon className="size-[18px] shrink-0" aria-hidden="true" /> },
];

const flClash = { name: "FlClash", href: "https://github.com/concord-net/FlClash/releases/latest" };

const downloads = [
  { platform: "iOS", icon: IconBrandApple, name: "Stash", href: "https://apps.apple.com/app/id1596063349" },
  { platform: "Android", icon: IconBrandAndroid, ...flClash },
  {
    platform: "Android",
    icon: IconBrandAndroid,
    name: "Clash Meta for Android",
    href: "https://github.com/MetaCubeX/ClashMetaForAndroid/releases/latest",
  },
  { platform: "Windows、macOS、Linux", icon: Monitor, ...flClash },
  {
    platform: "裸核（命令行）",
    icon: SquareTerminal,
    name: "Mihomo",
    href: "https://github.com/MetaCubeX/mihomo/releases/latest",
  },
];

function DownloadMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="gap-1.5 motion-reduce:transition-none sm:h-10 sm:w-auto sm:px-3">
          <Download className="size-[18px]" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">软件下载</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        collisionPadding={8}
        className="w-76 max-w-[calc(100vw-1rem)] motion-reduce:animate-none"
      >
        {downloads.map(({ name, platform, icon: Icon, href }) => (
          <DropdownMenuItem key={`${platform}-${name}`} asChild className="cursor-pointer gap-3 py-2">
            <a href={href} target="_blank" rel="noopener noreferrer">
              <Icon className="size-5 text-foreground" aria-hidden="true" />
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="font-medium">{platform}</span>
                <span className="text-xs text-muted-foreground">{name}</span>
              </span>
              <ArrowUpRight aria-hidden="true" />
            </a>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppHeader() {
  const { theme, setTheme } = useTheme();
  const [tokenDialogOpen, setTokenDialogOpen] = useState(false);

  const currentTheme = themeOptions.find(({ value }) => value === theme)?.value ?? themeOptions[0].value;

  return (
    <header className="sticky top-0 z-10 max-sm:border-b max-sm:border-border max-sm:bg-background">
      <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-1 px-3 sm:gap-4 sm:px-8">
        <Link
          to="/"
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg focus-visible:outline-2 focus-visible:outline-ring sm:gap-2"
        >
          <img src="/favicon-32x32.png" alt="" width={18} height={18} className="rounded-md" />
          <span className="header-wordmark text-xl leading-none font-medium sm:text-2xl">{wordmarkText}</span>
        </Link>
        <div role="group" aria-label="站点工具" className="flex items-center gap-0.5 text-muted-foreground sm:gap-1">
          <DownloadMenu />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTokenDialogOpen(true)}
            className="gap-1.5 motion-reduce:transition-none sm:h-10 sm:w-auto sm:px-3"
          >
            <KeyRound className="size-[18px]" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">管理 Token</span>
          </Button>
          <Button variant="ghost" size="icon" className="motion-reduce:transition-none sm:size-10" asChild>
            <a
              href="https://github.com/jctaoo/ClashConfig"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="ClashConfig GitHub 仓库"
            >
              <Github className="size-[18px]" aria-hidden="true" />
            </a>
          </Button>
          <GlideSelect
            ariaLabel="切换主题"
            options={themeOptions}
            value={currentTheme}
            onChange={setTheme}
            iconOnly
            align="right"
            menuWidth={144}
          />
        </div>
      </div>
      <TokenManagementDialog open={tokenDialogOpen} onOpenChange={setTokenDialogOpen} />
    </header>
  );
}
