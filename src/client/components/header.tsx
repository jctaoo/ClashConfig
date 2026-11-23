import { useState } from "react";
import { useTheme } from "next-themes";
import { Github, KeyRound, Monitor, Moon, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { TokenManagementDialog } from "@/client/components/TokenManagementDialog";
import wordmarkText from "./wordmark-text.json";
import "./header.css";

const themeOptions = [
  { value: "system", label: "跟随系统", icon: Monitor },
  { value: "light", label: "浅色", icon: Sun },
  { value: "dark", label: "深色", icon: Moon },
];

export function AppHeader() {
  const { theme, setTheme } = useTheme();
  const [tokenDialogOpen, setTokenDialogOpen] = useState(false);

  const currentTheme = themeOptions.find(({ value }) => value === theme) ?? themeOptions[0];
  const ThemeIcon = currentTheme.icon;

  return (
    <header className="sticky top-0 z-10">
      <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-1 px-3 sm:gap-4 sm:px-8">
        <Link
          to="/"
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg focus-visible:outline-2 focus-visible:outline-ring sm:gap-2"
        >
          <img src="/favicon-32x32.png" alt="" width={18} height={18} className="rounded-md" />
          <span className="header-wordmark text-xl leading-none font-medium sm:text-2xl">{wordmarkText}</span>
        </Link>
        <div role="group" aria-label="站点工具" className="flex items-center gap-0.5 text-muted-foreground sm:gap-1">
          <Button
            variant="ghost"
            size="lg"
            onClick={() => setTokenDialogOpen(true)}
            className="gap-1.5 has-[>svg]:px-1.5 motion-reduce:transition-none sm:has-[>svg]:px-3"
          >
            <KeyRound className="size-[18px]" aria-hidden="true" />
            管理 Token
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
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="切换主题"
                className="motion-reduce:transition-none sm:size-10"
              >
                <ThemeIcon className="size-[18px]" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="motion-reduce:animate-none">
              <DropdownMenuRadioGroup aria-label="主题" value={currentTheme.value} onValueChange={setTheme}>
                {themeOptions.map(({ value, label, icon: Icon }) => (
                  <DropdownMenuRadioItem key={value} value={value}>
                    <Icon aria-hidden="true" />
                    {label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <TokenManagementDialog open={tokenDialogOpen} onOpenChange={setTokenDialogOpen} />
    </header>
  );
}
