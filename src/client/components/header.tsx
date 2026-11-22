import { useState } from "react";
import { useTheme } from "next-themes";
import { Link } from "react-router-dom";
import { Github, KeyRound, Layers3, Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { TokenManagementDialog } from "@/client/components/TokenManagementDialog";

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
    <header className="sticky top-0 z-10 w-full border-b bg-card/90 backdrop-blur-md">
      <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-2 px-4 sm:px-8">
        <Link
          to="/"
          className="flex min-h-11 items-center gap-2.5 rounded-lg text-base font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Layers3 className="size-[18px]" aria-hidden="true" />
          </span>
          ClashConfig
        </Link>
        <div role="group" aria-label="站点工具" className="flex items-center gap-0.5 text-muted-foreground sm:gap-1.5">
          <Button variant="ghost" size="icon-lg" asChild>
            <a
              href="https://github.com/jctaoo/ClashConfig"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="ClashConfig GitHub 仓库"
            >
              <Github className="size-[18px]" aria-hidden="true" />
            </a>
          </Button>
          <Button
            variant="ghost"
            onClick={() => setTokenDialogOpen(true)}
            className="h-10 gap-1.5"
            aria-label="管理 Token"
          >
            <KeyRound aria-hidden="true" />
            <span className="hidden min-[360px]:inline">
              <span className="hidden sm:inline">管理 </span>Token
            </span>
          </Button>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-lg" aria-label="切换主题">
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
